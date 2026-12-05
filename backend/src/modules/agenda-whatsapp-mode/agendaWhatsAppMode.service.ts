import { prisma } from '../../infra/prisma';

export const AGENDA_WHATSAPP_MODE_SETTING_KEY = 'agenda_whatsapp_mode';

export type AgendaWhatsAppMode = 'bot' | 'agent';

export async function getAgendaWhatsAppMode(companyId: string): Promise<AgendaWhatsAppMode> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: AGENDA_WHATSAPP_MODE_SETTING_KEY } },
    select: { configValue: true },
  });

  const raw = String((row?.configValue as any)?.mode || row?.configValue || '').trim().toLowerCase();
  return raw === 'agent' ? 'agent' : 'bot';
}

export async function setAgendaWhatsAppMode(companyId: string, mode: AgendaWhatsAppMode): Promise<AgendaWhatsAppMode> {
  const next = mode === 'agent' ? 'agent' : 'bot';
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: AGENDA_WHATSAPP_MODE_SETTING_KEY } },
    create: { companyId, settingKey: AGENDA_WHATSAPP_MODE_SETTING_KEY, configValue: { mode: next } as any },
    update: { configValue: { mode: next } as any },
  });
  return next;
}
