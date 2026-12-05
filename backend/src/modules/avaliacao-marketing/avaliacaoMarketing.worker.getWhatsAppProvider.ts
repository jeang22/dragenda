import { prisma } from '../../infra/prisma';

export const WHATSAPP_PROVIDER_KEY = 'whatsapp_provider';
export async function getWhatsAppProvider(companyId: string): Promise<'baileys' | 'official'> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_PROVIDER_KEY } },
    select: { configValue: true },
  });
  const raw = String((row?.configValue as any)?.provider || '').trim().toLowerCase();
  return raw === 'official' ? 'official' : 'baileys';
}
