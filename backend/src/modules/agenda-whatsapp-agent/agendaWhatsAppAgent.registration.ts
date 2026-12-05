import { detectYes, needsMultiServiceAttendeeNames, detectNo } from './agendaWhatsAppAgent.intents';
import { buildMultiServiceAttendeeNamesPrompt, buildMultiServiceConfirmationPrompt, buildConfirmationPrompt } from './agendaWhatsAppAgent.messages';
import { saveState } from './agendaWhatsAppAgent.state';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';

export async function handleConfirmName({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    if (detectYes(text)) {
      state.data.awaitingField = null;

      // Multi-serviço: após confirmar o nome do cliente, pedir nomes dos atendidos antes de confirmar os horários.
      const ms = state.data.multiService;
      if (ms && ms.items?.length && ms.picks?.length === ms.items.length) {
        if (needsMultiServiceAttendeeNames(ms)) {
          state.data.awaitingField = 'multi_service_attendee_names';
          const reply = buildMultiServiceAttendeeNamesPrompt(ms);
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        state.step = 'confirming';
        const reply = buildMultiServiceConfirmationPrompt(state);
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
    } else if (detectNo(text)) {
      state.data.customerName = null;
      state.data.awaitingField = 'name';
      const reply = 'Tudo bem. Qual é o seu nome completo?';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    } else {
      const reply = `Agendamento para ${state.data.customerName}?`;
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handlePassword({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const pwd = String(text || '').trim();
    if (pwd.length >= 6) {
      state.data.customerPassword = pwd;
      state.data.awaitingField = null;
      if (state.data.multiService?.items?.length && state.data.multiService.picks?.length === state.data.multiService.items.length) {
        const ms = state.data.multiService;
        if (ms && needsMultiServiceAttendeeNames(ms)) {
          state.data.awaitingField = 'multi_service_attendee_names';
          const reply = buildMultiServiceAttendeeNamesPrompt(ms);
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        state.step = 'confirming';
        await saveState(companyId, phone, state);
        const reply = buildMultiServiceConfirmationPrompt(state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
      if (state.data.startsAt) {
        state.step = 'confirming';
        await saveState(companyId, phone, state);
        const reply = buildConfirmationPrompt(state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
      const reply = 'Perfeito! Agora me diga o serviço que deseja agendar.';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}
