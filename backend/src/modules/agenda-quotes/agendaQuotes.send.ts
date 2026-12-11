import type { AgendaQuote } from '@prisma/client';
import { ChannelWindowError, InstagramNotConnectedError, sendToContact } from '../channels/sendToContact';
import { appendInboxMessage } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { getAgendaProfessionals } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.data';
import { getQuoteById, quoteCustomerPhone, updateQuote } from './agendaQuotes.service';
import { canResendQuote } from './agendaQuotes.status';
import { quoteOffer } from './agendaQuotes.messages';
import { getDepositSettings } from './agendaQuotes.settings';

export type QuoteOfferInput = {
  professionalKey: string;
  totalPriceCents: number;
  sessions: number;
  sessionMinutes: number;
  depositCents: number;
  messageToCustomer?: string | null;
};

export class QuoteError extends Error {
  constructor(message: string, public statusCode: number) { super(message); }
}

/** Manda (ou reenvia) o orçamento ao cliente pelo WhatsApp da empresa. */
export async function sendQuoteOffer(companyId: string, quoteId: string, offer: QuoteOfferInput): Promise<AgendaQuote> {
  // Sinal desligado nas configurações não é cobrado no agendamento; então também não aparece na oferta.
  const input = (await getDepositSettings(companyId)).enabled ? offer : { ...offer, depositCents: 0 };
  const quote = await getQuoteById(companyId, quoteId);
  if (!quote) throw new QuoteError('Orçamento não encontrado.', 404);
  if (!canResendQuote(quote.status)) throw new QuoteError('O cliente já escolheu horário; cancele o agendamento para mudar o orçamento.', 409);

  const professional = (await getAgendaProfessionals(companyId)).find((p) => p.id === input.professionalKey);
  if (!professional) throw new QuoteError('Profissional não encontrado.', 400);
  if (input.depositCents > input.totalPriceCents) throw new QuoteError('O sinal não pode ser maior que o valor total.', 400);

  const previous = quote.sentAt
    ? [{
        professionalKey: quote.professionalKey, totalPriceCents: quote.totalPriceCents, sessions: quote.sessions,
        sessionMinutes: quote.sessionMinutes, depositCents: quote.depositCents, sentAt: quote.sentAt.toISOString(),
      }]
    : [];
  const text = quoteOffer({ ...quote, ...input, messageToCustomer: input.messageToCustomer ?? null }, professional.name);
  const phone = await quoteCustomerPhone(quote);

  // Envia antes de gravar: se o WhatsApp estiver fora, o orçamento não fica "enviado" sem ter saído.
  try {
    await sendToContact(companyId, phone, text, { human: true });
  } catch (err) {
    if (err instanceof ChannelWindowError || err instanceof InstagramNotConnectedError) throw new QuoteError(err.message, 409);
    throw new QuoteError('Não consegui enviar pelo WhatsApp. Confira se o WhatsApp está conectado e tente de novo.', 502);
  }
  await appendInboxMessage({ companyId, phone, direction: 'out', source: 'human', text, lastCustomer: false });

  return updateQuote(companyId, quoteId, {
    professionalKey: input.professionalKey,
    totalPriceCents: input.totalPriceCents,
    sessions: input.sessions,
    sessionMinutes: input.sessionMinutes,
    depositCents: input.depositCents,
    messageToCustomer: input.messageToCustomer ?? null,
    sentAt: new Date(),
    history: [...(Array.isArray(quote.history) ? (quote.history as any[]) : []), ...previous],
    status: 'enviado',
  });
}
