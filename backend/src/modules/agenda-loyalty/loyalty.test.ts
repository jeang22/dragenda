import { describe, expect, it } from 'vitest';
import { computeFinishDiscount, computeLoyaltyCard, normalizeLoyaltySettings } from './loyalty';

const on = (over: Record<string, unknown> = {}) =>
  normalizeLoyaltySettings({ enabled: true, enabledAt: '2026-11-01T00:00:00.000Z', stampsRequired: 3, ...over });
const att = (id: string, iso: string, baseServiceKey: string | null = 'corte', usedReward = false) => ({
  id,
  endedAt: new Date(iso),
  baseServiceKey,
  usedReward,
});

describe('normalizeLoyaltySettings', () => {
  it('defaults: off, 10 stamps, all services, coupon not combinable', () => {
    expect(normalizeLoyaltySettings(null)).toEqual({
      enabled: false,
      enabledAt: null,
      stampsRequired: 10,
      eligibleServiceKeys: [],
      rewardServiceKey: null,
      allowCouponWithLoyalty: false,
    });
  });

  it('clamps stampsRequired to 2..50 and drops bad keys', () => {
    expect(normalizeLoyaltySettings({ stampsRequired: 1 }).stampsRequired).toBe(2);
    expect(normalizeLoyaltySettings({ stampsRequired: 99 }).stampsRequired).toBe(50);
    expect(normalizeLoyaltySettings({ eligibleServiceKeys: ['a', '', 3, ' b '] }).eligibleServiceKeys).toEqual(['a', 'b']);
    expect(normalizeLoyaltySettings({ enabledAt: 'lixo' }).enabledAt).toBeNull();
  });
});

describe('computeLoyaltyCard', () => {
  it('one stamp per attendance after enabledAt; earlier ones do not count', () => {
    const card = computeLoyaltyCard({
      settings: on(),
      attendances: [att('a', '2026-10-30T12:00:00Z'), att('b', '2026-11-02T12:00:00Z'), att('c', '2026-11-05T12:00:00Z')],
      stampsUsed: 0,
    });
    expect(card).toMatchObject({ stamps: 2, balance: 2, available: false, remaining: 1 });
    expect(card.stampDates).toEqual(['2026-11-02T12:00:00.000Z', '2026-11-05T12:00:00.000Z']);
  });

  it('only eligible services count when the list is set; empty list = all', () => {
    const attendances = [att('a', '2026-11-02T12:00:00Z', 'corte'), att('b', '2026-11-03T12:00:00Z', 'barba'), att('c', '2026-11-04T12:00:00Z', null)];
    expect(computeLoyaltyCard({ settings: on({ eligibleServiceKeys: ['corte'] }), attendances, stampsUsed: 0 }).stamps).toBe(1);
    expect(computeLoyaltyCard({ settings: on(), attendances, stampsUsed: 0 }).stamps).toBe(2);
  });

  it('attendance that used the reward earns no stamp', () => {
    const card = computeLoyaltyCard({
      settings: on(),
      attendances: [att('a', '2026-11-02T12:00:00Z'), att('b', '2026-11-03T12:00:00Z', 'corte', true)],
      stampsUsed: 0,
    });
    expect(card.stamps).toBe(1);
  });

  it('balance subtracts used stamps; reward available at balance >= required', () => {
    const attendances = ['02', '03', '04', '05'].map((d, i) => att(String(i), `2026-11-${d}T12:00:00Z`));
    expect(computeLoyaltyCard({ settings: on(), attendances, stampsUsed: 0 })).toMatchObject({ balance: 4, available: true, remaining: 0 });
    expect(computeLoyaltyCard({ settings: on(), attendances, stampsUsed: 3 })).toMatchObject({ balance: 1, available: false, remaining: 2 });
  });

  it('disabled card is never available', () => {
    const attendances = ['02', '03', '04'].map((d, i) => att(String(i), `2026-11-${d}T12:00:00Z`));
    expect(computeLoyaltyCard({ settings: on({ enabled: false }), attendances, stampsUsed: 0 }).available).toBe(false);
  });
});

describe('computeFinishDiscount', () => {
  it('loyalty discount = reward price, capped at the base service total; products untouched', () => {
    expect(computeFinishDiscount({ total: 70, baseTotal: 40, rewardPrice: 40, couponPercent: 0 })).toEqual({ loyaltyDiscount: 40, couponDiscount: 0, totalAfter: 30 });
    expect(computeFinishDiscount({ total: 70, baseTotal: 30, rewardPrice: 50, couponPercent: 0 })).toEqual({ loyaltyDiscount: 30, couponDiscount: 0, totalAfter: 40 });
  });

  it('coupon percent applies to what is left after the reward', () => {
    expect(computeFinishDiscount({ total: 70, baseTotal: 40, rewardPrice: 40, couponPercent: 10 })).toEqual({ loyaltyDiscount: 40, couponDiscount: 3, totalAfter: 27 });
  });

  it('no reward: coupon over the whole total (current behavior)', () => {
    expect(computeFinishDiscount({ total: 70, baseTotal: 40, rewardPrice: null, couponPercent: 10 })).toEqual({ loyaltyDiscount: 0, couponDiscount: 7, totalAfter: 63 });
  });
});
