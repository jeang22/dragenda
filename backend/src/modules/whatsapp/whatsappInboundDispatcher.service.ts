import { appendInboxMessage, upsertInboxConversation } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { handleAgendaWhatsAppIncomingMessage } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.service';
import { isOptOutText, markOptOut, OPT_OUT_REPLY } from '../whatsapp-outbox/whatsappOptOut';

export type DispatchInboundInput = {
  companyId: string;
  phone: string;
  text: string;
};

/** Encaminha a mensagem recebida para o assistente da Agenda (inbox + agente + handoff). */
export async function dispatchWhatsAppInboundMessage(input: DispatchInboundInput): Promise<{ reply: string }> {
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
