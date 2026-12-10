import { z } from 'zod';

import { getPartsInAppTimeZone } from '../../config/timezone';
import { appLogger } from '../../infra/logger';
import { callAiJson } from '../../services/ai/aiClient';
import { resolveAi } from '../../services/ai/platformAi';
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

// Só sim/não "puro" dispensa a IA: "pode ser umas três e meia" começa com sim mas traz informação.
const ONLY_CONFIRMATION = /^(?:(?:sim|s|ss|nao|n|isso|ai|mesmo|pode|ser|marcar|confirmar|confirmo|confirmado|ok|okay|claro|certo|beleza|blz|fechado|quero|negativo|obrigado|obrigada|por favor) ?)+$/;

function fromList(value: string | null, list: string[]) {
  const v = normalizeText(String(value || ''));
  return v ? list.find((item) => normalizeText(item) === v) || null : null;
}

const INTENT_PREFIX: Partial<Record<AiExtraction['intent'], string>> = {
  cancel: 'quero cancelar',
  reschedule: 'quero remarcar',
  price: 'quanto custa',
  services_list: 'lista de serviços',
};

export function toCanonicalText(x: AiExtraction, ctx: { services: string[]; professionals: string[] }): string | null {
  if (x.intent === 'yes') return 'sim';
  if (x.intent === 'no') return 'não';
  if (x.intent === 'handoff') return 'quero falar com um atendente';

  const service = fromList(x.service, ctx.services);
  // Prefixo da intenção + o que foi extraído ("quero remarcar 11/12/2026 15:00" não perde a data).
  const parts: string[] = [];
  const prefix = INTENT_PREFIX[x.intent];
  if (prefix) parts.push(prefix);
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
    'Regras: nunca invente serviço ou profissional fora das listas; se o pedido for ambíguo entre serviços, use null; "yes"/"no" só quando a mensagem responde à última pergunta do atendente e não traz data, hora, serviço nem profissional; dia da semana = próxima ocorrência a partir de amanhã; "de tarde" sem hora = null.',
  ].filter(Boolean).join('\n');
}

function redact(message: string | null, names: Array<string | null | undefined> = []) {
  let out = message;
  for (const name of names) {
    const n = String(name || '').trim();
    if (out && n.length >= 2) out = out.split(n).join('[cliente]');
  }
  return out;
}

export async function rewriteWithAi(params: {
  companyId: string;
  text: string;
  awaitingField: AwaitingField;
  lastBotMessage: string | null;
  /** Nomes de clientes que podem estar na última mensagem do bot; saem antes de ir para a IA. */
  redactNames?: Array<string | null | undefined>;
}): Promise<string> {
  const { companyId, text } = params;
  if (NO_AI_FIELDS.has(params.awaitingField ?? null)) return text;
  if (((detectYes(text) || detectNo(text)) && ONLY_CONFIRMATION.test(normalizeText(text))) || /^\s*\d{1,2}\s*$/.test(text)) return text;

  try {
    const ai = await resolveAi(companyId);
    if (!ai) return text;

    const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
    const ctx = { services: services.map((s) => s.name), professionals: professionals.map((p) => p.name) };
    const extraction = await callAiJson({
      companyId,
      provider: ai.provider,
      apiKeys: ai.apiKeys,
      routerId: ai.routerId,
      models: ai.models,
      system: buildSystemPrompt(ctx.services, ctx.professionals, redact(params.lastBotMessage, params.redactNames)),
      user: text,
      schema: aiExtractionSchema,
      timeoutMs: 6000,
    });
    await ai.onSuccess?.();
    return toCanonicalText(extraction, ctx) ?? text;
  } catch (err) {
    appLogger.warn('[agenda-whatsapp] ai:fallback_rules', { companyId, err: err instanceof Error ? err.message : String(err) });
    return text;
  }
}
