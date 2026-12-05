import { prisma } from '../../infra/prisma';
import { env } from '../../config/env';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { getPartsInAppTimeZone } from '../../config/timezone';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';

const BOOKING_LINK_SETTING_KEY = 'agenda_booking_link';

function normalizePhone(raw: string) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}

export async function getBookingLink(companyId: string): Promise<string> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: BOOKING_LINK_SETTING_KEY } },
    select: { configValue: true },
  });

  const configValue = row?.configValue;
  const customLink = typeof configValue === 'string' ? configValue : String((configValue as any)?.link || '').trim();
  if (customLink) return customLink;

  const base = String(process.env.AGENDA_BOOKING_LINK_BASE || env.vitePublicUrl || '').trim();
  if (!base) return '';
  const normalizedBase = base.replace(/\/+$/, '');
  return `${normalizedBase}/agenda/${encodeURIComponent(companyId)}`;
}

export async function buildAgendaWhatsAppInitialMessage(companyId: string, phone?: string | null, mode: 'bot' | 'agent' = 'bot') {
  const [templates, empresa] = await Promise.all([
    getAgendaWhatsAppTemplates(companyId),
    getAgendaCompanyDisplayName(companyId),
  ]);

  const link_agendamento = await getBookingLink(companyId);
  const nome = phone ? normalizePhone(phone) : '';
  const hour = getPartsInAppTimeZone(new Date()).hour;
  const saudacao = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const template =
    mode === 'agent'
      ? templates.templates.initialMessageAgent || templates.templates.initialMessage
      : templates.templates.initialMessageBot || templates.templates.initialMessage;

  return renderWhatsAppTemplate(template, {
    nome,
    empresa,
    link_agendamento,
    saudacao,
  });
}

function cleanupNoSaudacaoMessage(text: string) {
  return String(text || '')
    .replace(/\n\s*!\s*\n/g, '\n')
    .replace(/^\s*\n+/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function buildAgendaWhatsAppInitialMessageNoSaudacao(
  companyId: string,
  phone?: string | null,
  mode: 'bot' | 'agent' = 'bot'
) {
  const [templates, empresa] = await Promise.all([
    getAgendaWhatsAppTemplates(companyId),
    getAgendaCompanyDisplayName(companyId),
  ]);

  const link_agendamento = await getBookingLink(companyId);
  const nome = phone ? normalizePhone(phone) : '';
  const saudacao = ''; // intencional

  const baseTemplate =
    mode === 'agent'
      ? templates.templates.initialMessageAgent || templates.templates.initialMessage
      : templates.templates.initialMessageBot || templates.templates.initialMessage;

  // Remove o placeholder da saudação e o possível "!" em volta, sem depender do horário.
  const template = String(baseTemplate || '')
    .replace(/\{\{\s*saudacao\s*\}\}\s*!?/gi, '')
    .replace(/\n{3,}/g, '\n\n');

  const rendered = renderWhatsAppTemplate(template, {
    nome,
    empresa,
    link_agendamento,
    saudacao,
  });

  return cleanupNoSaudacaoMessage(rendered);
}

export async function handleAgendaWhatsAppBotIncomingMessage(payload: { companyId: string; phone: string; text: string }) {
  const message = await buildAgendaWhatsAppInitialMessage(payload.companyId, payload.phone);
  return {
    handled: true,
    reply: message,
  };
}

const DEFAULT_BOT_FOLLOWUP_15M_TEMPLATE =
  'Oi! Conseguiu agendar pelo link? 😊\n\n' +
  'Se preferir, posso te ajudar por aqui.\n\n' +
  'Me diga, por favor:\n' +
  '1) Qual serviço você quer\n' +
  '2) Qual dia e horário você prefere\n\n' +
  '📅 {{link_agendamento}}';

export async function buildAgendaWhatsAppBotFollowUp15mMessage(companyId: string, phone?: string | null) {
  const [templates, empresa] = await Promise.all([
    getAgendaWhatsAppTemplates(companyId),
    getAgendaCompanyDisplayName(companyId),
  ]);

  const link_agendamento = await getBookingLink(companyId);
  const nome = phone ? normalizePhone(phone) : '';

  const override = String((templates as any)?.templates?.botFollowUp15m || '').trim();
  const template = override || DEFAULT_BOT_FOLLOWUP_15M_TEMPLATE;

  return renderWhatsAppTemplate(template, {
    nome,
    empresa,
    link_agendamento,
    saudacao: '',
  });
}
