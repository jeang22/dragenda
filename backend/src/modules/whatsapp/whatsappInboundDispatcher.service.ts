import { appendInboxMessage, upsertInboxConversation } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { handleAgendaWhatsAppIncomingMessage } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.service';
import { isOptOutText, markOptOut, OPT_OUT_REPLY } from '../whatsapp-outbox/whatsappOptOut';
import { loadState, isHandoffExpired } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.state';
import { normalizePhone } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.data';
import { storeQuoteReference } from '../agenda-quotes/agendaQuotes.media';
import { getOpenQuote } from '../agenda-quotes/agendaQuotes.service';

export type InboundMedia = 'audio' | 'image' | 'video' | 'document';

const MEDIA_LABEL: Record<InboundMedia, string> = { audio: '[áudio]', image: '[imagem]', video: '[vídeo]', document: '[documento]' };
const MEDIA_REPLY: Record<InboundMedia, string> = {
  audio: 'Recebi seu áudio, mas ainda não consigo ouvir áudios por aqui. Pode me mandar por texto, por favor?',
  image: 'Recebi sua imagem! Me conta por texto o que você precisa, por favor?',
  video: 'Recebi seu vídeo! Me conta por texto o que você precisa, por favor?',
  document: 'Recebi seu arquivo! Me conta por texto o que você precisa, por favor?',
};

export type DispatchInboundInput = {
  companyId: string;
  phone: string;
  text: string;
  /** Mídia sem legenda: o agente não lê, então respondemos pedindo texto. */
  media?: InboundMedia;
  /** Imagem baixada do WhatsApp: vira referência do orçamento aberto, se houver. */
  image?: { buffer: Buffer; mime: string };
};

/** Imagem de referência guardada no orçamento? Resposta curta para o cliente (null = fluxo normal). */
async function storeReferenceIfQuote(input: DispatchInboundInput): Promise<string | null> {
  if (!input.image) return null;
  const result = await storeQuoteReference({ companyId: input.companyId, phone: input.phone, ...input.image }).catch(() => 'no_quote' as const);
  if (result !== 'stored' && result !== 'no_storage') return null;
  const quote = await getOpenQuote(input.companyId, input.phone).catch(() => null);
  return quote?.status === 'coletando'
    ? 'Recebi a referência 👍 Pode mandar mais ou dizer *pronto* quando terminar.'
    : 'Recebi a referência 👍 Já anexei ao seu pedido.';
}

/** Encaminha a mensagem recebida para o assistente da Agenda (inbox + agente + handoff). */
export async function dispatchWhatsAppInboundMessage(input: DispatchInboundInput): Promise<{ reply: string }> {
  const referenceReply = await storeReferenceIfQuote(input);
  if (!String(input.text || '').trim() && input.media) return dispatchMediaOnly(input, input.media, referenceReply);

  await appendInboxMessage({
    companyId: input.companyId,
    phone: input.phone,
    direction: 'in',
    source: 'customer',
    text: input.text,
    statusAfter: undefined,
    lastCustomer: true,
  });

  // Descadastro de mensagens promocionais: responde direto, sem passar pelo agente.
  if (isOptOutText(input.text)) {
    await markOptOut(input.companyId, input.phone);
    await appendInboxMessage({
      companyId: input.companyId,
      phone: input.phone,
      direction: 'out',
      source: 'bot',
      text: OPT_OUT_REPLY,
      statusAfter: undefined,
      lastCustomer: false,
    });
    return { reply: OPT_OUT_REPLY };
  }

  const result = await handleAgendaWhatsAppIncomingMessage({
    companyId: input.companyId,
    phone: input.phone,
    text: input.text,
  });

  try {
    if (result?.handoffActive) {
      await upsertInboxConversation({ companyId: input.companyId, phone: input.phone, status: 'handoff' });
    }
  } catch {
    // ignore
  }

  const reply = result?.handled && result.reply ? result.reply : '';
  if (reply) {
    await appendInboxMessage({
      companyId: input.companyId,
      phone: input.phone,
      direction: 'out',
      source: 'bot',
      text: reply,
      statusAfter: result?.handoffActive ? 'handoff' : undefined,
      lastCustomer: false,
    });
  }
  return { reply };
}

async function dispatchMediaOnly(input: DispatchInboundInput, media: InboundMedia, referenceReply: string | null): Promise<{ reply: string }> {
  await appendInboxMessage({
    companyId: input.companyId,
    phone: input.phone,
    direction: 'in',
    source: 'customer',
    text: referenceReply ? '[imagem de referência]' : MEDIA_LABEL[media],
    statusAfter: undefined,
    lastCustomer: true,
  });

  // Em atendimento humano o bot fica quieto; o atendente vê a mídia no WhatsApp.
  const state = await loadState(input.companyId, normalizePhone(input.phone)).catch(() => null);
  if (state?.step === 'handoff' && !isHandoffExpired(state)) return { reply: '' };

  const reply = referenceReply ?? MEDIA_REPLY[media];
  await appendInboxMessage({
    companyId: input.companyId,
    phone: input.phone,
    direction: 'out',
    source: 'bot',
    text: reply,
    statusAfter: undefined,
    lastCustomer: false,
  });
  return { reply };
}
