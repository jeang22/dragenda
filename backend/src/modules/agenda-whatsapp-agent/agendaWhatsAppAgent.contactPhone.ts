import { isInstagramKey } from '../channels/contactKey';
import { mergeInboxConversationMetadataByPhone } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { buildConfirmationPrompt, buildMultiServiceConfirmationPrompt } from './agendaWhatsAppAgent.messages';
import { saveState } from './agendaWhatsAppAgent.state';
import type { AgendaWhatsAppAgentResult, AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';

export const ASK_WHATSAPP_REPLY = 'Antes de confirmar: qual seu WhatsApp com DDD? É por lá que mando a confirmação e o lembrete.';
export const INVALID_WHATSAPP_REPLY = 'Não entendi o número. Me manda seu WhatsApp com DDD, só os números (ex.: 11987654321).';

type Ctx = {
  state: AgendaWhatsAppConversationState;
  companyId: string;
  phone: string;
  logOutgoing: (companyId: string, reply: string, mode: 'bot' | 'agent') => void;
};

/** Número BR com DDD (10–11 dígitos), com ou sem 55; devolve sem o 55. */
export function parseWhatsAppNumber(text: string): string | null {
  const digits = String(text || '').replace(/\D+/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) return digits.slice(2);
  if (digits.length === 10 || digits.length === 11) return digits;
  return null;
}

/** Telefone para o agendamento: o WhatsApp informado (Instagram) ou o próprio telefone da conversa. */
export function bookingPhone(phone: string, state: AgendaWhatsAppConversationState): string {
  return isInstagramKey(phone) ? String(state.data.customerPhone || '') : phone;
}

async function reply(ctx: Ctx, text: string): Promise<AgendaWhatsAppAgentResult> {
  await saveState(ctx.companyId, ctx.phone, ctx.state);
  ctx.logOutgoing(ctx.companyId, text, 'agent');
  return { handled: true, companyId: ctx.companyId, reply: text };
}

/** Cliente do Instagram confirmando sem WhatsApp conhecido: pede o número antes de seguir. */
export async function maybeAskCustomerPhone(ctx: Ctx): Promise<AgendaWhatsAppAgentResult | null> {
  if (!isInstagramKey(ctx.phone) || ctx.state.step !== 'confirming' || !ctx.state.data.startsAt) return null;
  if (ctx.state.data.customerPhone) return null;
  ctx.state.data.awaitingField = 'customer_phone';
  return reply(ctx, ASK_WHATSAPP_REPLY);
}

export async function handleCustomerPhoneAnswer(ctx: Ctx & { text: string }): Promise<AgendaWhatsAppAgentResult | null> {
  if (ctx.state.data.awaitingField !== 'customer_phone') return null;
  const number = parseWhatsAppNumber(ctx.text);
  if (!number) return reply(ctx, INVALID_WHATSAPP_REPLY);
  ctx.state.data.customerPhone = number;
  ctx.state.data.awaitingField = null;
  await mergeInboxConversationMetadataByPhone({ companyId: ctx.companyId, phone: ctx.phone, patch: { whatsappPhone: number } });
  const ms = ctx.state.data.multiService;
  const multi = !!(ms?.items?.length && ms.picks?.length === ms.items.length);
  return reply(ctx, multi ? buildMultiServiceConfirmationPrompt(ctx.state) : buildConfirmationPrompt(ctx.state));
}
