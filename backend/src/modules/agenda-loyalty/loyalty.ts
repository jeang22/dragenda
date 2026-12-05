export type LoyaltySettings = {
  enabled: boolean;
  enabledAt: string | null;
  stampsRequired: number;
  /** Vazio = todos os serviços contam. */
  eligibleServiceKeys: string[];
  rewardServiceKey: string | null;
  allowCouponWithLoyalty: boolean;
};

export type LoyaltyAttendance = { id: string; endedAt: Date; baseServiceKey: string | null; usedReward: boolean };

export type LoyaltyCard = {
  stamps: number;
  balance: number;
  available: boolean;
  remaining: number;
  stampDates: string[];
};

export function normalizeLoyaltySettings(raw: unknown): LoyaltySettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = Math.round(Number(r.stampsRequired));
  const at = typeof r.enabledAt === 'string' && !Number.isNaN(Date.parse(r.enabledAt)) ? new Date(r.enabledAt).toISOString() : null;
  const keys = Array.isArray(r.eligibleServiceKeys)
    ? r.eligibleServiceKeys.filter((k): k is string => typeof k === 'string').map((k) => k.trim()).filter(Boolean)
    : [];
  const reward = typeof r.rewardServiceKey === 'string' && r.rewardServiceKey.trim() ? r.rewardServiceKey.trim() : null;
  return {
    enabled: r.enabled === true,
    enabledAt: at,
    stampsRequired: Number.isFinite(n) ? Math.min(50, Math.max(2, n)) : 10,
    eligibleServiceKeys: keys,
    rewardServiceKey: reward,
    allowCouponWithLoyalty: r.allowCouponWithLoyalty === true,
  };
}

export function computeLoyaltyCard(input: { settings: LoyaltySettings; attendances: LoyaltyAttendance[]; stampsUsed: number }): LoyaltyCard {
  const { settings } = input;
  const since = settings.enabledAt ? Date.parse(settings.enabledAt) : Infinity;
  const eligible = new Set(settings.eligibleServiceKeys);
  const stamped = input.attendances
    .filter((a) => !a.usedReward && a.baseServiceKey && a.endedAt.getTime() >= since)
    .filter((a) => eligible.size === 0 || eligible.has(a.baseServiceKey!))
    .sort((a, b) => a.endedAt.getTime() - b.endedAt.getTime());
  const balance = Math.max(0, stamped.length - Math.max(0, input.stampsUsed));
  return {
    stamps: stamped.length,
    balance,
    available: settings.enabled && balance >= settings.stampsRequired,
    remaining: Math.max(0, settings.stampsRequired - balance),
    stampDates: stamped.map((a) => a.endedAt.toISOString()),
  };
}

const money = (n: number) => Math.max(0, Number(n.toFixed(2)));

/** Recompensa = preço do serviço de recompensa, até o valor do serviço base. O % do cupom incide sobre o que sobrou. */
export function computeFinishDiscount(input: { total: number; baseTotal: number; rewardPrice: number | null; couponPercent: number }) {
  const loyaltyDiscount = input.rewardPrice == null ? 0 : money(Math.min(input.rewardPrice, input.baseTotal, input.total));
  const couponDiscount = money(((input.total - loyaltyDiscount) * input.couponPercent) / 100);
  return { loyaltyDiscount, couponDiscount, totalAfter: money(input.total - loyaltyDiscount - couponDiscount) };
}
