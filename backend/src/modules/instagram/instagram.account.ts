import { prisma } from '../../infra/prisma';
import { openSecret, sealSecret } from '../../infra/secretBox';

const SETTING_KEY = 'instagram_account';

export type InstagramAccount = { igUserId: string; username: string | null; token: string; expiresAt: string };

type Stored = { igUserId: string; username: string | null; token: string; expiresAt: string };

function fromStored(value: unknown): InstagramAccount | null {
  const v = (value ?? {}) as Partial<Stored>;
  if (!v.igUserId || !v.token) return null;
  const token = openSecret(String(v.token));
  if (!token) return null;
  return { igUserId: String(v.igUserId), username: v.username ?? null, token, expiresAt: String(v.expiresAt || '') };
}

export async function getInstagramAccount(companyId: string): Promise<InstagramAccount | null> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: SETTING_KEY } },
  });
  return row ? fromStored(row.configValue) : null;
}

export async function saveInstagramAccount(companyId: string, acc: InstagramAccount): Promise<void> {
  const stored: Stored = { igUserId: acc.igUserId, username: acc.username, token: sealSecret(acc.token), expiresAt: acc.expiresAt };
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: SETTING_KEY } },
    create: { companyId, settingKey: SETTING_KEY, configValue: stored as any },
    update: { configValue: stored as any },
  });
}

export async function deleteInstagramAccount(companyId: string): Promise<void> {
  await prisma.companySetting.deleteMany({ where: { companyId, settingKey: SETTING_KEY } });
}

// shortcut: varre todas as contas conectadas em memória; trocar por consulta JSON indexada se passar de centenas.
async function allAccounts(): Promise<Array<{ companyId: string; account: InstagramAccount }>> {
  const rows = await prisma.companySetting.findMany({ where: { settingKey: SETTING_KEY } });
  return rows
    .map((r: any) => ({ companyId: String(r.companyId), account: fromStored(r.configValue) }))
    .filter((r): r is { companyId: string; account: InstagramAccount } => !!r.account);
}

export async function findCompanyIdByIgUserId(igUserId: string): Promise<string | null> {
  const id = String(igUserId || '').trim();
  if (!id) return null;
  const hit = (await allAccounts()).find((a) => a.account.igUserId === id);
  return hit?.companyId ?? null;
}

export async function listAccountsExpiringBefore(date: Date): Promise<Array<{ companyId: string; account: InstagramAccount }>> {
  return (await allAccounts()).filter((a) => {
    const t = Date.parse(a.account.expiresAt);
    return Number.isFinite(t) && t < date.getTime();
  });
}
