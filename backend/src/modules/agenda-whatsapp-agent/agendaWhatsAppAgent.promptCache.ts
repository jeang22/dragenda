import { AGENDA_WHATSAPP_AGENT_BASE_PROMPT, AGENDA_WHATSAPP_AGENT_INTENT_PROMPTS, AGENDA_WHATSAPP_AGENT_PROMPT } from './agendaWhatsAppAgent.prompt';
import { cacheGetJson, cacheSetJson } from '../../infra/cache';
import { PromptIntent } from './agendaWhatsAppAgent.types';
import { detectIntent } from './agendaWhatsAppAgent.intents';

export const PROMPT_VERSION = 'v2';
export const PROMPT_TTL_SECONDS = 6 * 60 * 60;
export function estimateTokensApprox(text: string) {
  const s = String(text || '');
  // heuristic: ~4 chars/token for Portuguese/English mixed.
  return Math.max(0, Math.ceil(s.length / 4));
}
export function isAgendaWhatsAppTokenLoggingEnabled() {
  const raw = process.env.AGENDA_WHATSAPP_LOG_TOKENS;
  const v = String(raw == null ? '1' : raw).trim().toLowerCase();
  if (!v) return true;
  if (v === '0' || v === 'false' || v === 'off' || v === 'no') return false;
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}
export function promptCacheKey(params: { companyId: string; intent: PromptIntent; hasBooking: boolean; thirdParty: boolean }) {
  return `agenda:whatsapp:prompt:${PROMPT_VERSION}:${params.companyId}:${params.intent}:${params.hasBooking ? '1' : '0'}:${
    params.thirdParty ? '1' : '0'
  }`;
}
export function resolvePromptIntent(params: { text: string; hasBooking: boolean; thirdParty: boolean }): PromptIntent {
  const baseIntent = detectIntent(params.text);

  if (!params.hasBooking) {
    return 'book';
  }

  if (baseIntent === 'cancel') return 'cancel';
  if (baseIntent === 'reschedule') return 'reschedule';
  if (baseIntent === 'book' || params.thirdParty || /\b(novo|novo horario|novo agendamento)\b/i.test(params.text)) return 'book';

  return 'manage_existing';
}
export function buildAgendaWhatsAppAgentPrompt(params: {
  intent: PromptIntent;
  hasBooking: boolean;
  thirdParty: boolean;
}) {
  const parts = [AGENDA_WHATSAPP_AGENT_BASE_PROMPT, AGENDA_WHATSAPP_AGENT_INTENT_PROMPTS[params.intent]];
  if (params.thirdParty) parts.push(AGENDA_WHATSAPP_AGENT_INTENT_PROMPTS.third_party);
  if (!params.hasBooking) {
    parts.push('IMPORTANTE: se o cliente não tiver agendamento ativo, foque apenas em criar um novo.');
  }
  return parts.filter(Boolean).join('\n\n');
}
export async function getAgendaWhatsAppAgentPromptForIntent(params: {
  companyId: string;
  intent: PromptIntent;
  hasBooking: boolean;
  thirdParty: boolean;
}) {
  const key = promptCacheKey(params);
  const cached = await cacheGetJson<string>(key);
  if (cached) return cached;

  const prompt = buildAgendaWhatsAppAgentPrompt(params);
  await cacheSetJson(key, prompt, { ttlSeconds: PROMPT_TTL_SECONDS });
  return prompt;
}
export function getAgendaWhatsAppAgentPrompt() {
  return AGENDA_WHATSAPP_AGENT_PROMPT;
}
