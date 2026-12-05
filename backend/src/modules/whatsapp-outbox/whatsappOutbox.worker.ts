import { Prisma } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import { startOfDayInAppTimeZone } from '../../config/timezone';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import { getProvider } from '../whatsapp/whatsapp.routes.getProvider';
import { maskPhoneForLog } from '../whatsapp/whatsapp.manager.maskJidForLog';
import { shouldLogPii } from '../whatsapp/whatsapp.manager.shared';
import { sendTransactionalWhatsAppText, type WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { allowedPriorities, computeGapMs, decideAfterSend, type OutboxPriority } from './whatsappOutbox.policy';
import { getOutboxSettings, runOutboxHandler, runOutboxPrecheck, type OutboxRow } from './whatsappOutbox.service';

const STUCK_SENDING_MS = 5 * 60 * 1000;
// Maior que o orçamento de tentativas do próprio whatsappManager (3×20s + espera), para não marcar como falha um envio que saiu.
const SEND_TIMEOUT_MS = 150_000;
const IDLE_BACKOFF_MS = 15_000;
const MAX_PARALLEL_COMPANIES = 50;

/** Cada barbearia é uma tarefa independente: uma lenta ou desconectada não segura as outras. */
const inFlight = new Set<string>();
const nextAllowedAt = new Map<string, number>();

function logPhone(phone: string) {
  return shouldLogPii() ? phone : maskPhoneForLog(phone);
}

async function finalizeWithoutSend(rows: OutboxRow[], status: 'FAILED' | 'EXPIRED', lastError: string, fromStatus: string) {
  for (const row of rows) {
    const updated = await prisma.whatsAppOutboxMessage.updateMany({
      where: { id: row.id, status: fromStatus },
      data: { status, lastError },
    });
    if (updated.count > 0) await runOutboxHandler({ ...row, status, lastError }, null);
  }
}

export async function runWhatsAppOutboxTick(now: Date = new Date()): Promise<void> {
  // 1) Interrompidas (servidor caiu no meio do envio): falha sem reenvio, para não duplicar.
  const stuck = await prisma.whatsAppOutboxMessage.findMany({
    where: { status: 'SENDING', updatedAt: { lt: new Date(now.getTime() - STUCK_SENDING_MS) } },
    take: 100,
  });
  await finalizeWithoutSend(stuck, 'FAILED', 'interrupted', 'SENDING');

  // 2) Expiradas na fila.
  const expired = await prisma.whatsAppOutboxMessage.findMany({
    where: { status: 'PENDING', expiresAt: { lt: now } },
    take: 200,
  });
  await finalizeWithoutSend(expired, 'EXPIRED', 'expired', 'PENDING');

  // 3) Barbearias com mensagem vencida.
  const companies = await prisma.whatsAppOutboxMessage.findMany({
    where: { status: 'PENDING', notBefore: { lte: now } },
    distinct: ['companyId'],
    select: { companyId: true },
    take: 500,
  });

  for (const { companyId } of companies) {
    if (inFlight.size >= MAX_PARALLEL_COMPANIES) break;
    if (inFlight.has(companyId)) continue;
    if ((nextAllowedAt.get(companyId) ?? 0) > Date.now()) continue;
    inFlight.add(companyId);
    void processCompany(companyId).finally(() => inFlight.delete(companyId));
  }
}

async function claimNext(companyId: string, priorities: OutboxPriority[]): Promise<OutboxRow | null> {
  const rows = await prisma.$queryRaw<OutboxRow[]>(Prisma.sql`
    UPDATE "WhatsAppOutboxMessage" SET status = 'SENDING', attempts = attempts + 1, "updatedAt" = now()
    WHERE id = (
      SELECT id FROM "WhatsAppOutboxMessage"
      WHERE "companyId" = ${companyId} AND status = 'PENDING' AND "notBefore" <= now()
        AND ("expiresAt" IS NULL OR "expiresAt" > now())
        AND priority = ANY(${priorities}::int[])
      ORDER BY priority, "notBefore", "createdAt"
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *`);
  return rows[0] ?? null;
}

async function sendWithTimeout(msg: OutboxRow, provider: 'baileys' | 'official'): Promise<WhatsAppDispatchResult> {
  const awaitAckMsRaw = Number(String(process.env.AGENDA_WHATSAPP_AWAIT_ACK_MS || '').trim() || 0);
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<WhatsAppDispatchResult>((resolve) => {
    timer = setTimeout(() => resolve({ sent: false, provider, to: msg.toPhone, reason: 'outbox_timeout' }), SEND_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      sendTransactionalWhatsAppText({
        companyId: msg.companyId,
        to: msg.toPhone,
        text: msg.text,
        bypassThrottle: true,
        checkExists: true,
        // Mantém o comportamento de teste que os remetentes tinham antes da fila.
        allowSendToSelf: String(process.env.AGENDA_WHATSAPP_ALLOW_SEND_TO_SELF || '').trim() === '1',
        awaitAckMs: Number.isFinite(awaitAckMsRaw) && awaitAckMsRaw > 0 ? awaitAckMsRaw : undefined,
      }),
      timeout,
    ]);
  } catch (err) {
    return { sent: false, provider, to: msg.toPhone, reason: err instanceof Error ? err.message : String(err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function processCompany(companyId: string): Promise<void> {
  try {
    const provider = await getProvider(companyId);
    if (provider === 'baileys' && !whatsappManager.getStatus(companyId).connected) {
      nextAllowedAt.set(companyId, Date.now() + IDLE_BACKOFF_MS);
      return;
    }

    const s = await getOutboxSettings(companyId);
    const now = new Date();
    const [sentLastHour, sentToday] =
      provider === 'baileys'
        ? await Promise.all([
            prisma.whatsAppOutboxMessage.count({
              where: { companyId, status: 'SENT', priority: { gte: 1 }, sentAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } },
            }),
            prisma.whatsAppOutboxMessage.count({
              where: { companyId, status: 'SENT', priority: { gte: 1 }, sentAt: { gte: startOfDayInAppTimeZone(now) } },
            }),
          ])
        : [0, 0];
    const priorities = allowedPriorities({ now, provider, s, sentLastHour, sentToday });

    const msg = await claimNext(companyId, priorities);
    if (!msg) {
      // Só há mensagens que não podem sair agora (silêncio, limite): não consulta de novo a cada 2s.
      nextAllowedAt.set(companyId, Date.now() + IDLE_BACKOFF_MS);
      return;
    }

    if (!(await runOutboxPrecheck(msg))) {
      const cancelled = await prisma.whatsAppOutboxMessage.update({
        where: { id: msg.id },
        data: { status: 'CANCELLED', lastError: 'no_longer_relevant', attempts: { decrement: 1 } },
      });
      appLogger.info('[whatsapp-outbox] skipped (no longer relevant)', { companyId, id: msg.id, kind: msg.kind });
      await runOutboxHandler(cancelled, null);
      return;
    }

    const result = await sendWithTimeout(msg, provider);
    const decision = decideAfterSend({ sent: result.sent, reason: result.reason, attempts: msg.attempts });

    const data: Prisma.WhatsAppOutboxMessageUpdateInput = { status: decision.status };
    if (decision.status === 'SENT') {
      data.sentAt = new Date();
      data.providerMessageId = result.messageId ?? null;
      data.lastError = null;
    } else {
      data.lastError = result.reason ?? 'send_failed';
      if (decision.status === 'PENDING') {
        data.notBefore = new Date(Date.now() + (decision.retryInMs ?? 0));
        if (!decision.keepAttempt) data.attempts = { decrement: 1 };
      }
    }
    const updated = await prisma.whatsAppOutboxMessage.update({ where: { id: msg.id }, data });

    appLogger.info('[whatsapp-outbox] send', {
      companyId,
      id: msg.id,
      kind: msg.kind,
      priority: msg.priority,
      to: logPhone(msg.toPhone),
      status: updated.status,
      reason: result.reason,
      attempts: updated.attempts,
    });

    if (updated.status === 'SENT' || updated.status === 'FAILED') await runOutboxHandler(updated, result);

    // Só espaça quando houve tentativa real; desconectado volta logo que reconectar.
    if (result.reason !== 'whatsapp_disconnected') {
      nextAllowedAt.set(companyId, Date.now() + computeGapMs(msg.priority as OutboxPriority, provider, s, Math.random));
    }
  } catch (err) {
    appLogger.warn('[whatsapp-outbox] company tick failed', { companyId, error: String((err as any)?.message || err) });
  }
}
