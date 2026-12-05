import { prisma } from '../../infra/prisma';

export const WHATSAPP_PROVIDER_KEY = 'whatsapp_provider';
export async function getProvider(companyId: string): Promise<'baileys' | 'official'> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_PROVIDER_KEY } },
    select: { configValue: true },
  });
  const raw = String((row?.configValue as any)?.provider || '').trim().toLowerCase();
  return raw === 'official' ? 'official' : 'baileys';
}
export async function setProvider(companyId: string, provider: 'baileys' | 'official') {
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_PROVIDER_KEY } },
    create: { companyId, settingKey: WHATSAPP_PROVIDER_KEY, configValue: { provider } as any },
    update: { configValue: { provider } as any },
    select: { settingKey: true },
  });
}
