import { beforeEach, describe, expect, it, vi } from 'vitest';

const db: any = { companies: {}, plans: {}, couponCodes: new Set<string>() };
const companyUpdate = vi.fn(async ({ where, data }: any) => Object.assign(db.companies[where.id], data));
vi.mock('../../infra/prisma', () => ({
  prisma: {
    company: {
      findUnique: vi.fn(async ({ where }: any) => db.companies[where.id] || null),
      update: (a: any) => companyUpdate(a),
    },
    plan: { findUnique: vi.fn(async ({ where }: any) => db.plans[where.id] || null) },
    saasCoupon: {
      create: vi.fn(async ({ data }: any) => {
        if (db.couponCodes.has(data.code)) throw Object.assign(new Error('dup'), { code: 'P2002' });
        db.couponCodes.add(data.code);
        return { id: 'cp1', ...data };
      }),
    },
  },
}));

import { AdminError, computeSituacao, createCoupon, extendCompany, setCompanyPlan } from './admin.service';

const NOW = new Date('2026-12-10T12:00:00Z');
const iso = (d: string) => new Date(d).toISOString();

beforeEach(() => {
  db.companies = {};
  db.plans = {};
  db.couponCodes = new Set();
  companyUpdate.mockClear();
});

describe('computeSituacao', () => {
  it('bloqueada vence tudo', () => {
    expect(computeSituacao({ active: false, metadata: { billing: { activeUntil: iso('2027-01-01') } } }, NOW)).toBe('bloqueada');
  });
  it('assinatura em dia', () => {
    expect(computeSituacao({ active: true, metadata: { billing: { activeUntil: iso('2026-12-20') } } }, NOW)).toBe('ativa');
  });
  it('teste vigente', () => {
    expect(computeSituacao({ active: true, metadata: { public_signup: { trialEndsAt: iso('2026-12-12') } } }, NOW)).toBe('teste');
  });
  it('vencida há 4 dias', () => {
    expect(computeSituacao({ active: true, metadata: { billing: { activeUntil: iso('2026-12-06') } } }, NOW)).toBe('vencida');
  });
  it('sem cobrança configurada', () => {
    expect(computeSituacao({ active: true, metadata: {} }, NOW)).toBe('isenta');
  });
});

describe('extendCompany', () => {
  it('soma a partir do vencimento futuro', async () => {
    db.companies.c1 = { id: 'c1', metadata: { billing: { activeUntil: iso('2026-12-20') } } };
    await extendCompany('c1', 10, NOW);
    expect(db.companies.c1.metadata.billing.activeUntil).toBe(iso('2026-12-30T00:00:00.000Z'));
    expect(db.companies.c1.metadata.billing.status).toBe('active');
  });
  it('vencida: soma a partir de agora e mantém outros dados', async () => {
    db.companies.c1 = { id: 'c1', metadata: { foo: 1, billing: { activeUntil: iso('2026-11-01'), pendingPlanId: 'p' } } };
    await extendCompany('c1', 7, NOW);
    expect(db.companies.c1.metadata.billing.activeUntil).toBe(iso('2026-12-17T12:00:00Z'));
    expect(db.companies.c1.metadata.foo).toBe(1);
    expect(db.companies.c1.metadata.billing.pendingPlanId).toBe('p');
  });
  it('dias fora de 1..365: erro', async () => {
    db.companies.c1 = { id: 'c1', metadata: {} };
    await expect(extendCompany('c1', 0, NOW)).rejects.toBeInstanceOf(AdminError);
    await expect(extendCompany('c1', 366, NOW)).rejects.toBeInstanceOf(AdminError);
  });
});

describe('setCompanyPlan', () => {
  it('recusa plano de outro tipo', async () => {
    db.companies.c1 = { id: 'c1', segment: 'tatuagem' };
    db.plans.p1 = { id: 'p1', segment: 'barbearia' };
    await expect(setCompanyPlan('c1', 'p1')).rejects.toMatchObject({ status: 400 });
    expect(companyUpdate).not.toHaveBeenCalled();
  });
  it('aceita plano do tipo ou de todos', async () => {
    db.companies.c1 = { id: 'c1', segment: 'tatuagem' };
    db.plans.p1 = { id: 'p1', segment: 'todos' };
    await setCompanyPlan('c1', 'p1');
    expect(db.companies.c1.saasPlanId).toBe('p1');
  });
});

describe('createCoupon', () => {
  const base = { code: 'promo10', percent: 10, active: true };
  it('código vira maiúsculo; duplicado dá 409', async () => {
    expect((await createCoupon(base)).code).toBe('PROMO10');
    await expect(createCoupon(base)).rejects.toMatchObject({ status: 409 });
  });
  it('percentual 0 ou acima de 100: 400', async () => {
    await expect(createCoupon({ ...base, percent: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(createCoupon({ ...base, percent: 101 })).rejects.toMatchObject({ status: 400 });
  });
  it('tipo inválido: 400', async () => {
    await expect(createCoupon({ ...base, segment: 'obras' })).rejects.toMatchObject({ status: 400 });
  });
});
