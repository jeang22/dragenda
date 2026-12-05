import { prisma } from '../../infra/prisma';

export const MASKED_SECRET = '****';
export const WHATSAPP_OFFICIAL_SETTINGS_KEY = 'whatsapp_official_settings';
export function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function maskOfficialSettings(value: any) {
  if (!isPlainObject(value)) return {};
  const next: any = { ...value };
  if (typeof next.accessToken === 'string' && next.accessToken.trim()) next.accessToken = MASKED_SECRET;
  return next;
}
export function mergeOfficialSettings(existing: any, incoming: any) {
  const base = isPlainObject(existing) ? existing : {};
  const patch = isPlainObject(incoming) ? incoming : {};
  const next: any = { ...base, ...patch };

  if (patch.accessToken === MASKED_SECRET && typeof base.accessToken === 'string') {
    next.accessToken = base.accessToken;
  }

  return next;
}
export async function getOfficialSettings(companyId: string) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY } },
    select: { configValue: true },
  });
  const config = isPlainObject(row?.configValue) ? row?.configValue : {};
  return config as any;
}
export async function saveOfficialSettings(companyId: string, value: any) {
  const existing = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY } },
    select: { configValue: true },
  });
  const merged = mergeOfficialSettings(existing?.configValue, value);
  const row = await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY } },
    create: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY, configValue: merged as any },
    update: { configValue: merged as any },
    select: { configValue: true },
  });
  return row.configValue as any;
}
