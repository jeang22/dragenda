import { prisma } from '../../infra/prisma';

export const WHATSAPP_OFFICIAL_SETTINGS_KEY = 'whatsapp_official_settings';
export async function getOfficialSettings(companyId: string): Promise<any> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY } },
    select: { configValue: true },
  });
  const v = row?.configValue;
  return v && typeof v === 'object' ? v : {};
}
