import { beforeEach, describe, expect, it, vi } from 'vitest';

const rows = new Map<string, { companyId: string; settingKey: string; configValue: any }>();

vi.mock('../../infra/prisma', () => ({
  prisma: {
    companySetting: {
      upsert: async ({ where, create, update }: any) => {
        const k = `${where.companyId_settingKey.companyId}:${where.companyId_settingKey.settingKey}`;
        const row = rows.get(k);
        rows.set(k, row ? { ...row, configValue: update.configValue } : { ...create });
        return rows.get(k);
      },
      findUnique: async ({ where }: any) => rows.get(`${where.companyId_settingKey.companyId}:${where.companyId_settingKey.settingKey}`) ?? null,
      deleteMany: async ({ where }: any) => {
        rows.delete(`${where.companyId}:${where.settingKey}`);
        return { count: 1 };
      },
      findMany: async ({ where }: any) => [...rows.values()].filter((r) => r.settingKey === where.settingKey),
    },
  },
}));

import { deleteInstagramAccount, findCompanyIdByIgUserId, getInstagramAccount, listAccountsExpiringBefore, saveInstagramAccount } from './instagram.account';

describe('instagram account storage', () => {
  beforeEach(() => {
    rows.clear();
    process.env.SETTINGS_ENCRYPTION_KEY = 'test-key';
  });

  it('round-trips the account with the token sealed at rest', async () => {
    await saveInstagramAccount('c1', { igUserId: 'IG1', username: 'studio', token: 'plain-token', expiresAt: '2027-02-01T00:00:00.000Z' });
    const stored = rows.get('c1:instagram_account')!.configValue;
    expect(stored.token).not.toBe('plain-token');
    expect(JSON.stringify(stored)).not.toContain('plain-token');
    expect(await getInstagramAccount('c1')).toEqual({ igUserId: 'IG1', username: 'studio', token: 'plain-token', expiresAt: '2027-02-01T00:00:00.000Z' });
  });

  it('finds the company by instagram user id and lists expiring accounts', async () => {
    await saveInstagramAccount('c1', { igUserId: 'IG1', username: null, token: 't1', expiresAt: '2027-01-05T00:00:00.000Z' });
    await saveInstagramAccount('c2', { igUserId: 'IG2', username: null, token: 't2', expiresAt: '2027-03-01T00:00:00.000Z' });
    expect(await findCompanyIdByIgUserId('IG2')).toBe('c2');
    expect(await findCompanyIdByIgUserId('nope')).toBeNull();
    const expiring = await listAccountsExpiringBefore(new Date('2027-01-10T00:00:00.000Z'));
    expect(expiring.map((e) => e.companyId)).toEqual(['c1']);
    expect(expiring[0].account.token).toBe('t1');
  });

  it('returns null after disconnect', async () => {
    await saveInstagramAccount('c1', { igUserId: 'IG1', username: null, token: 't', expiresAt: '2027-01-05T00:00:00.000Z' });
    await deleteInstagramAccount('c1');
    expect(await getInstagramAccount('c1')).toBeNull();
  });
});
