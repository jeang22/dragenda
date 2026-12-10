import { z } from 'zod';

import { getPartsInAppTimeZone } from '../../config/timezone';
import { appLogger } from '../../infra/logger';
import { callAiJson } from '../../services/ai/aiClient';
import { loadAiSettings } from '../../services/ai/aiSettings';
import { getAgendaProfessionals, getAgendaServices } from './agendaWhatsAppAgent.data';
import { detectNo, detectYes, normalizeText } from './agendaWhatsAppAgent.intents';
import type { AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';

// A IA só traduz a mensagem para um texto que as regras já entendem; quem decide continua sendo o código.

export const aiExtractionSchema = z.object({
  intent: z.enum(['book', 'cancel', 'reschedule', 'price', 'services_list', 'handoff', 'yes', 'no', 'other']).catch('other'),
  service: z.string().nullable().catch(null),
  professional: z.string().nullable().catch(null),
  date: z.string().nullable().catch(null),
  time: z.string().nullable().catch(null),
});
export type AiExtraction = z.infer<typeof aiExtractionSchema>;

type AwaitingField = AgendaWhatsAppConversationState['data']['awaitingField'];

// Dados pessoais (nome, senha) nunca vão para a IA.
const NO_AI_FIELDS = new Set<AwaitingField>(['name', 'password', 'confirm_name', 'multi_service_attendee_names']);

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function fromList(value: string | null, list: string[]) {
  const v = normalizeText(String(value || ''));
  return v ? list.find((item) => normalizeText(item) === v) || null : null;
}

export function toCanonicalText(x: AiExtraction, ctx: { services: string[]; professionals: string[] }): string | null {
  const service = fromList(x.service, ctx.services);
  switch (x.intent) {
    case 'yes': return 'sim';
    case 'no': return 'não';
    case 'cancel': return 'quero cancelar';
    case 'reschedule': return 'quero remarcar';
    case 'handoff': return 'quero falar com um atendente';
    case 'services_list': return 'lista de serviços';
    case 'price': return service ? `quanto custa ${service}` : 'quanto custa';
  }

  const parts: string[] = [];
  if (service) parts.push(service);
  if (x.professional === 'any') parts.push('qualquer um');
  else {
    const pro = fromList(x.professional, ctx.professionals);
    if (pro) parts.push(pro);
  }
  const date = String(x.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (date) parts.push(`${date[3]}/${date[2]}/${date[1]}`);
  const time = String(x.time || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (time) parts.push(`${time[1]}:${time[2]}`);
  return parts.length ? parts.join(' ') : null;
}

function buildSystemPrompt(services: string[], professionals: string[], lastBotMessage: string | null) {
  const now = getPartsInAppTimeZone(new Date());
  const today = `${now.year}-${String(now.month).padStart(2, '0')}-${String(now.day).padStart(2, '0')}`;
  const weekday = WEEKDAYS[new Date(Date.UTC(now.year, now.month - 1, now.day)).getUTCDay()];
  return [
    'Você lê mensagens de clientes de um negócio no WhatsApp (Brasil) e extrai dados. Não responda ao cliente.',
    `Hoje é ${weekday}, ${today}, ${String(now.hour).padStart(2, '0')}:${String(now.minute).padStart(2, '0')}.`,
    `Serviços: ${services.join(' | ') || '(nenhum)'}`,
    `Profissionais: ${professionals.join(' | ') || '(nenhum)'}`,
    lastBotMessage ? `Última mensagem do atendente: "${lastBotMessage.slice(0, 400)}"` : '',
    'Responda SÓ um JSON: {"intent": "book|cancel|reschedule|price|services_list|handoff|yes|no|other", "service": nome exato da lista ou null, "professional": nome exato da lista, "any" (sem preferência) ou null, "date": "YYYY-MM-DD" ou null, "time": "HH:MM" (24h) ou null}.',
    'Regras: nunca invente serviço ou profissional fora das listas; se o pedido for ambíguo entre serviços, use null; "yes"/"no" só quando a mensagem responde à última pergunta do atendente; dia da semana = próxima ocorrência a partir de amanhã; "de tarde" sem hora = null.',
  ].filter(Boolean).join('\n');
}

export async function rewriteWithAi(params: {
  companyId: string;
  text: string;
  awaitingField: AwaitingField;
  lastBotMessage: string | null;
}): Promise<string> {
  const { companyId, text } = params;
  if (NO_AI_FIELDS.has(params.awaitingField ?? null)) return text;
  if (detectYes(text) || detectNo(text) || /^\s*\d{1,2}\s*$/.test(text)) return text;

  try {
    const settings = await loadAiSettings(companyId);
    if (settings.provider === 'none' || !settings.apiKeys.length) return text;

    const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
    const ctx = { services: services.map((s) => s.name), professionals: professionals.map((p) => p.name) };
    const extraction = await callAiJson({
      companyId,
      provider: settings.provider,
      apiKeys: settings.apiKeys,
      system: buildSystemPrompt(ctx.services, ctx.professionals, params.lastBotMessage),
      user: text,
      schema: aiExtractionSchema,
      timeoutMs: 6000,
    });
    return toCanonicalText(extraction, ctx) ?? text;
  } catch (err) {
    appLogger.warn('[agenda-whatsapp] ai:fallback_rules', { companyId, err: err instanceof Error ? err.message : String(err) });
    return text;
  }
}
