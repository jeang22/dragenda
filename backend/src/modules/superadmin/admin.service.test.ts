import { beforeEach, describe, expect, it, vi } from 'vitest';

const db: any = { companies: {}, plans: {}, couponCodes: new Set<string>() };
const companyUpdate = vi.fn(async ({ where, data }: any) => Object.assign(db.companies[where.id], data));
const planUpdate = vi.fn(async ({ data }: any) => data);
const couponUpdate = vi.fn(async ({ data }: any) => data);
const companyCount = vi.fn(async (_: any) => 0);
vi.mock('../../infra/prisma', () => ({
  prisma: {
    company: {
      findUnique: vi.fn(async ({ where }: any) => db.companies[where.id] || null),
      update: (a: any) => companyUpdate(a),
      count: (a: any) => companyCount(a),
    },
    plan: {
      findUnique: vi.fn(async ({ where }: any) => db.plans[where.id] || null),
      update: (a: any) => planUpdate(a),
      create: vi.fn(async ({ data }: any) => data),
    },
    saasCoupon: {
      update: (a: any) => couponUpdate(a),
      create: vi.fn(async ({ data }: any) => {
        if (db.couponCodes.has(data.code)) throw Object.assign(new Error('dup'), { code: 'P2002' });
        db.couponCodes.add(data.code);
        return { id: 'cp1', ...data };
      }),
    },
  },
}));

import { AdminError, computeSituacao, createCoupon, createPlan, extendCompany, setCompanyPlan, updateCoupon, updatePlan } from './admin.service';

const NOW = new Date('2026-12-10T12:00:00Z');
const iso = (d: string) => new Date(d).toISOString();

beforeEach(() => {
  db.companies = {};
  db.plans = {};
  db.couponCodes = new Set();
  companyUpdate.mockClear();
  planUpdate.mockClear();
  couponUpdate.mockClear();
  companyCount.mockReset();
  companyCount.mockResolvedValue(0);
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
  it('dentro dos 3 dias de carência', () => {
    expect(computeSituacao({ active: true, metadata: { billing: { activeUntil: iso('2026-12-08') } } }, NOW)).toBe('carencia');
  });
  it('cobrança configurada sem datas = vencida (middleware cobra)', () => {
    expect(computeSituacao({ active: true, metadata: { public_signup: {} } }, NOW)).toBe('vencida');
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
  it('em teste: soma a partir do fim do teste', async () => {
    db.companies.c1 = { id: 'c1', metadata: { public_signup: { trialEndsAt: iso('2026-12-17T12:00:00Z') } } };
    await extendCompany('c1', 30, NOW);
    expect(db.companies.c1.metadata.billing.activeUntil).toBe(iso('2027-01-16T12:00:00Z'));
  });
  it('empresa sem cobrança configurada: recusa (senão passaria a ser cobrada)', async () => {
    db.companies.c1 = { id: 'c1', metadata: {} };
    await expect(extendCompany('c1', 30, NOW)).rejects.toMatchObject({ status: 400 });
  });
  it('dias fora de 1..365: erro', async () => {
    db.companies.c1 = { id: 'c1', metadata: { billing: {} } };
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
  it('recusa plano desativado', async () => {
    db.companies.c1 = { id: 'c1', segment: 'tatuagem' };
    db.plans.p1 = { id: 'p1', segment: 'todos', active: false };
    await expect(setCompanyPlan('c1', 'p1')).rejects.toMatchObject({ status: 400 });
  });
  it('aceita plano do tipo ou de todos', async () => {
    db.companies.c1 = { id: 'c1', segment: 'tatuagem' };
    db.plans.p1 = { id: 'p1', segment: 'todos', active: true };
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

describe('updatePlan / updateCoupon parciais', () => {
  it('mudar só o nome não mexe em visível/ativo/validade', async () => {
    db.plans.p1 = { id: 'p1', segment: 'todos' };
    await updatePlan('p1', { name: 'Pro' });
    expect(planUpdate.mock.calls[0][0].data).toEqual({ name: 'Pro' });
  });
  it('mudar só o percentual não reativa o cupom', async () => {
    await updateCoupon('cp1', { percent: 20 });
    expect(couponUpdate.mock.calls[0][0].data).toEqual({ percent: 20 });
  });
  it('trocar o tipo do plano com empresas de outro tipo: 409', async () => {
    db.plans.p1 = { id: 'p1', segment: 'todos' };
    companyCount.mockResolvedValue(5);
    await expect(updatePlan('p1', { segment: 'barbearia' })).rejects.toMatchObject({ status: 409 });
    expect(planUpdate).not.toHaveBeenCalled();
  });
});

describe('validação de preço e datas', () => {
  it('preço nulo ou texto não vira R$ 0', async () => {
    await expect(createPlan({ name: 'X', segment: 'todos', monthlyPrice: null })).rejects.toMatchObject({ status: 400 });
    await expect(createPlan({ name: 'X', segment: 'todos', monthlyPrice: 'abc' })).rejects.toMatchObject({ status: 400 });
  });
  it('cupom que termina antes de começar: 400', async () => {
    await expect(createCoupon({ code: 'ABCD', percent: 10, startsAt: '2026-12-20T00:00:00-03:00', endsAt: '2026-12-10T23:59:59-03:00' })).rejects.toMatchObject({ status: 400 });
  });
});
