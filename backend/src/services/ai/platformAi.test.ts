import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.SETTINGS_ENCRYPTION_KEY = 'test-key';

const db = vi.hoisted(() => ({
  company: null as any,
  plan: null as any,
  used: 0,
  companyRow: null as any,
  globalValue: null as string | null,
  usageUpsert: vi.fn(async () => ({})),
}));
vi.mock('../../infra/prisma', () => ({
  prisma: {
    company: { findUnique: vi.fn(async () => db.company) },
    plan: { findUnique: vi.fn(async () => db.plan) },
    aiUsage: { findUnique: vi.fn(async () => ({ count: db.used })), upsert: db.usageUpsert },
    companySetting: { findUnique: vi.fn(async () => db.companyRow), upsert: vi.fn() },
    global_config: {
      findUnique: vi.fn(async () => (db.globalValue ? { value: db.globalValue } : null)),
      upsert: vi.fn(async ({ create }: any) => {
        db.globalValue = create.value;
        return {};
      }),
    },
  },
}));

import { getManagedAi, loadPlatformAi, resolveAi, savePlatformAi } from './platformAi';

const paid = { active: true, saasPlanId: 'p1', metadata: { billing: { activeUntil: '2999-01-01T00:00:00Z' } } };

beforeEach(async () => {
  db.company = paid;
  db.plan = { modules: { ai: { managed: true, monthlyLimit: 100 } } };
  db.used = 0;
  db.companyRow = null;
  db.globalValue = null;
  db.usageUpsert.mockClear();
  await savePlatformAi({ provider: 'groq', apiKeys: ['gsk_um', 'gsk_dois'], addonPrice: 19.9 });
});

describe('chaves da plataforma', () => {
  it('guarda cifrado, na ordem dada', async () => {
    expect(db.globalValue).not.toContain('gsk_um');
    expect((await loadPlatformAi()).apiKeys).toEqual(['gsk_um', 'gsk_dois']);
  });
  it('máscara do painel reaproveita a chave e permite reordenar', async () => {
    await savePlatformAi({ provider: 'groq', apiKeys: ['••••dois', '••••k_um'], addonPrice: 19.9 });
    expect((await loadPlatformAi()).apiKeys).toEqual(['gsk_dois', 'gsk_um']);
  });
});

describe('quem usa a IA da plataforma', () => {
  it('plano com IA, pago e sem chave própria: usa a nossa e conta a mensagem', async () => {
    const ai = await resolveAi('c1');
    expect(ai).toMatchObject({ provider: 'groq', apiKeys: ['gsk_um', 'gsk_dois'], routerId: '__platform__' });
    expect(ai!.models).not.toContain('qwen/qwen3.8-27b');
    await ai!.onSuccess!();
    expect(db.usageUpsert).toHaveBeenCalledTimes(1);
  });
  it('limite do mês atingido: sem IA', async () => {
    db.used = 100;
    expect(await resolveAi('c1')).toBeNull();
  });
  it('plano sem IA: sem IA', async () => {
    db.plan = { modules: {} };
    expect(await resolveAi('c1')).toBeNull();
  });
  it('em teste ou vencida: não usa a nossa', async () => {
    db.company = { ...paid, metadata: { billing: { trialEndsAt: '2999-01-01T00:00:00Z' } } };
    expect((await getManagedAi('c1')).included).toBe(false);
    db.company = { ...paid, metadata: { billing: { activeUntil: '2000-01-01T00:00:00Z' } } };
    expect((await getManagedAi('c1')).included).toBe(false);
  });
  it('empresa que desligou a IA continua sem IA', async () => {
    db.companyRow = { configValue: { provider: 'none', apiKeys: [] } };
    expect(await resolveAi('c1')).toBeNull();
  });
});
