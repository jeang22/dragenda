import type { Prisma } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { normalizeVisitPhone } from '../agenda-retention/returnProfiles.service';
import { computeLoyaltyCard, normalizeLoyaltySettings, type LoyaltyCard, type LoyaltySettings } from './loyalty';

export const LOYALTY_SETTING_KEY = 'agenda_loyalty';

type Db = typeof prisma | Prisma.TransactionClient;

export async function getLoyaltySettings(companyId: string, db: Db = prisma): Promise<LoyaltySettings> {
  const row = await db.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: LOYALTY_SETTING_KEY } },
    select: { configValue: true },
  });
  return normalizeLoyaltySettings(row?.configValue);
}

/** enabledAt é definido só na primeira vez que liga: desligar e religar não zera carimbos. */
export async function saveLoyaltySettings(companyId: string, input: unknown, now = new Date()): Promise<LoyaltySettings> {
  const prev = await getLoyaltySettings(companyId);
  const raw = { ...((input && typeof input === 'object' ? input : {}) as Record<string, unknown>) };
  const enabled = raw.enabled === true;
  const next = normalizeLoyaltySettings({ ...raw, enabledAt: prev.enabledAt ?? (enabled ? now.toISOString() : null) });
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: LOYALTY_SETTING_KEY } },
    create: { companyId, settingKey: LOYALTY_SETTING_KEY, configValue: next as any },
    update: { configValue: next as any },
  });
  return next;
}

export type LoyaltyCardView = LoyaltyCard & { phone: string; stampsRequired: number };

/** Cartão do cliente (telefone com ou sem 55). Null se o telefone não é válido. */
export async function getLoyaltyCardForPhone(companyId: string, rawPhone: unknown, db: Db = prisma, settings?: LoyaltySettings): Promise<LoyaltyCardView | null> {
  const phone = normalizeVisitPhone(rawPhone);
  if (!phone) return null;
  const s = settings ?? (await getLoyaltySettings(companyId, db));
  const empty = { phone, stampsRequired: s.stampsRequired, ...computeLoyaltyCard({ settings: s, attendances: [], stampsUsed: 0 }) };
  if (!s.enabledAt) return empty;

  // Telefone pode estar gravado com 55, máscara etc.: filtra pelos 8 últimos dígitos e confere normalizado.
  const rows = await db.agendaAttendance.findMany({
    where: { companyId, status: 'closed', endedAt: { gte: new Date(s.enabledAt) }, phone: { endsWith: phone.slice(-8) } },
    select: { id: true, phone: true, endedAt: true, metadata: true, services: { select: { serviceKey: true, lineType: true } } },
  });
  const attendances = rows
    .filter((r) => r.endedAt && normalizeVisitPhone(r.phone) === phone)
    .map((r) => ({
      id: r.id,
      endedAt: r.endedAt!,
      baseServiceKey: r.services.find((l) => l.lineType === 'base')?.serviceKey ?? null,
      usedReward: (r.metadata as any)?.discount?.type === 'loyalty',
    }));
  const used = await db.agendaLoyaltyRedemption.aggregate({ where: { companyId, phone }, _sum: { stampsUsed: true } });
  return { phone, stampsRequired: s.stampsRequired, ...computeLoyaltyCard({ settings: s, attendances, stampsUsed: used._sum.stampsUsed ?? 0 }) };
}

/**
 * Gasta os carimbos dentro da transação do fechamento. Roda em Serializable: dois fechamentos ao mesmo
 * tempo com o mesmo cartão viram falha de serialização, e a nova tentativa já vê o resgate do outro.
 */
export async function redeemLoyaltyInTx(
  tx: Prisma.TransactionClient,
  params: { companyId: string; phone: string; attendanceId: string; settings: LoyaltySettings },
): Promise<void> {
  const card = await getLoyaltyCardForPhone(params.companyId, params.phone, tx, params.settings);
  if (!card?.available) {
    const err = new Error('Cartão fidelidade ainda não está completo.');
    (err as any).statusCode = 409;
    throw err;
  }
  await tx.agendaLoyaltyRedemption.create({
    data: { companyId: params.companyId, phone: card.phone, attendanceId: params.attendanceId, stampsUsed: params.settings.stampsRequired },
  });
}
