import type { WhatsAppOutboxMessage } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import type { WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { isOptedOut } from './whatsappOptOut';
import { normalizeOutboxPhone, normalizeOutboxSettings, outboxExpiry, quietHoursEnd, type OutboxPriority, type OutboxSettings } from './whatsappOutbox.policy';

export const OUTBOX_SETTINGS_KEY = 'whatsapp_outbox_settings';

export type OutboxStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELLED' | 'EXPIRED';
export type OutboxRow = WhatsAppOutboxMessage;

export type EnqueueInput = {
  companyId: string;
  to: string;
  text: string;
  priority: OutboxPriority;
  kind: string;
  notBefore?: Date;
  expiresAt?: Date;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
};

export type EnqueueResult = { id: string; status: OutboxStatus; deduped: boolean; reason?: string };

/**
 * Chamado quando a mensagem chega a um estado final: SENT, FAILED, EXPIRED ou CANCELLED (manual).
 * `result` é null quando nada foi enviado (EXPIRED, CANCELLED, interrompida).
 */
export type OutboxHandler = (msg: OutboxRow, result: WhatsAppDispatchResult | null) => Promise<void>;

const handlers = new Map<string, OutboxHandler>();

export function registerOutboxHandler(kind: string, handler: OutboxHandler): void {
  handlers.set(kind, handler);
}

/** Checagem antes de enviar: false = a mensagem perdeu o sentido (ex.: agendamento cancelado enquanto esperava na fila). */
export type OutboxPrecheck = (msg: OutboxRow) => Promise<boolean>;
const prechecks = new Map<string, OutboxPrecheck>();

export function registerOutboxPrecheck(kind: string, check: OutboxPrecheck): void {
  prechecks.set(kind, check);
}

export async function runOutboxPrecheck(msg: OutboxRow): Promise<boolean> {
  const check = prechecks.get(msg.kind);
  if (!check) return true;
  try {
    return await check(msg);
  } catch (err) {
    // Na dúvida envia: perder um lembrete é pior que um lembrete a mais.
    appLogger.warn('[whatsapp-outbox] precheck failed', { id: msg.id, kind: msg.kind, error: String((err as any)?.message || err) });
    return true;
  }
}

export async function runOutboxHandler(msg: OutboxRow, result: WhatsAppDispatchResult | null): Promise<void> {
  const handler = handlers.get(msg.kind);
  if (!handler) return;
  try {
    await handler(msg, result);
  } catch (err) {
    appLogger.warn('[whatsapp-outbox] handler failed', { id: msg.id, kind: msg.kind, status: msg.status, error: String((err as any)?.message || err) });
  }
}

function toResult(row: { id: string; status: string; lastError: string | null }, deduped: boolean): EnqueueResult {
  return { id: row.id, status: row.status as OutboxStatus, deduped, reason: row.lastError || undefined };
}

export async function enqueueWhatsAppMessage(input: EnqueueInput): Promise<EnqueueResult> {
  const companyId = String(input.companyId || '').trim();
  const toPhone = normalizeOutboxPhone(input.to);
  const text = String(input.text || '').trim();
  if (!companyId || !toPhone || !text) throw new Error('invalid_outbox_message');
  const dedupeKey = String(input.dedupeKey || '').trim() || null;

  // Dedupe olha qualquer status: um envio já decidido (inclusive cancelado) não é refeito pelo tick seguinte.
  const findExisting = () =>
    dedupeKey
      ? prisma.whatsAppOutboxMessage.findFirst({
          where: { companyId, dedupeKey },
          orderBy: { createdAt: 'desc' },
          select: { id: true, status: true, lastError: true },
        })
      : Promise.resolve(null);

  const existing = await findExisting();
  if (existing) return toResult(existing, true);

  let status: OutboxStatus = 'PENDING';
  let lastError: string | null = null;
  if (input.priority === 2) {
    if (await isOptedOut(companyId, toPhone)) {
      status = 'CANCELLED';
      lastError = 'opted_out';
    } else if (await promoCapReached(companyId, toPhone, await getOutboxSettings(companyId))) {
      status = 'CANCELLED';
      lastError = 'client_promo_cap';
    }
  }

  try {
    const row = await prisma.whatsAppOutboxMessage.create({
      data: {
        companyId,
        toPhone,
        text,
        priority: input.priority,
        kind: input.kind,
        status,
        lastError,
        notBefore: input.notBefore ?? new Date(),
        expiresAt: outboxExpiry(new Date(), input.expiresAt),
        dedupeKey,
        metadata: (input.metadata ?? undefined) as any,
      },
      select: { id: true, status: true, lastError: true },
    });
    return toResult(row, false);
  } catch (err: any) {
    // Corrida com outro enqueue do mesmo dedupeKey (índice único parcial).
    if (dedupeKey && err?.code === 'P2002') {
      const again = await findExisting();
      if (again) return toResult(again, true);
    }
    throw err;
  }
}

async function promoCapReached(companyId: string, toPhone: string, s: OutboxSettings): Promise<boolean> {
  const since = new Date(Date.now() - s.clientPromoWindowDays * 24 * 60 * 60 * 1000);
  const recent = await prisma.whatsAppOutboxMessage.count({
    where: { companyId, toPhone, priority: 2, status: { in: ['PENDING', 'SENDING', 'SENT'] }, createdAt: { gte: since } },
  });
  return recent >= s.clientPromoMax;
}

export type PromoGate = { ok: true } | { ok: false; reason: 'opted_out' | 'client_promo_cap' } | { ok: false; reason: 'quiet_hours'; until: Date };

/**
 * Regras de promoção para campanhas que não passam pela fila (com mídia ou pela API oficial):
 * descadastro, limite por cliente e horário de silêncio.
 * shortcut: o envio direto não grava linha na fila, então não conta para o limite por cliente
 * de promoções seguintes; resolver quando a fila carregar mídia.
 */
export async function checkPromoGate(companyId: string, to: string, now = new Date()): Promise<PromoGate> {
  const toPhone = normalizeOutboxPhone(to);
  if (!toPhone) return { ok: true };
  if (await isOptedOut(companyId, toPhone)) return { ok: false, reason: 'opted_out' };
  const s = await getOutboxSettings(companyId);
  if (await promoCapReached(companyId, toPhone, s)) return { ok: false, reason: 'client_promo_cap' };
  const until = quietHoursEnd(now, s);
  return until ? { ok: false, reason: 'quiet_hours', until } : { ok: true };
}

export async function getOutboxSettings(companyId: string): Promise<OutboxSettings> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: OUTBOX_SETTINGS_KEY } },
    select: { configValue: true },
  });
  return normalizeOutboxSettings(row?.configValue);
}

export async function saveOutboxSettings(companyId: string, raw: unknown): Promise<OutboxSettings> {
  const settings = normalizeOutboxSettings(raw);
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: OUTBOX_SETTINGS_KEY } },
    create: { companyId, settingKey: OUTBOX_SETTINGS_KEY, configValue: settings as any },
    update: { configValue: settings as any },
    select: { settingKey: true },
  });
  return settings;
}

export async function cancelOutboxMessage(companyId: string, id: string): Promise<boolean> {
  const updated = await prisma.whatsAppOutboxMessage.updateMany({
    where: { id, companyId, status: 'PENDING' },
    data: { status: 'CANCELLED', lastError: 'cancelled_by_user' },
  });
  if (updated.count === 0) return false;
  const row = await prisma.whatsAppOutboxMessage.findUnique({ where: { id } });
  if (row) await runOutboxHandler(row, null);
  return true;
}

export async function countPendingOutbox(companyId: string): Promise<number> {
  return prisma.whatsAppOutboxMessage.count({ where: { companyId, status: { in: ['PENDING', 'SENDING'] } } });
}
