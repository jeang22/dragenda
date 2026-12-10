import { findServiceMatchesLoose } from './agendaWhatsAppAgent.matching';
import { getAgendaServices, getAgendaProfessionals, getActiveBookingsByPhone } from './agendaWhatsAppAgent.data';
import { getSaudacaoAgora, detectIntent, detectYes, detectNo } from './agendaWhatsAppAgent.intents';
import { AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';
import { formatActiveBookingSummary, buildServicesListWithPrices } from './agendaWhatsAppAgent.messages';
import { saveState } from './agendaWhatsAppAgent.state';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';

export async function handleFirstContactWithBooking({ companyId, phone, text, logOutgoing }: { companyId: string; phone: string; text: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
    const active = await getActiveBookingsByPhone(companyId, phone);
    if (active.length) {
      const saudacao = getSaudacaoAgora();
      const baseIntent = detectIntent(text);
      const pendingAction = baseIntent === 'cancel' ? 'cancel' : baseIntent === 'reschedule' ? 'reschedule' : null;

      const activeState: AgendaWhatsAppConversationState = {
        step: 'collecting',
        data: {
          awaitingField: active.length === 1 ? 'existing_booking_choice' : 'existing_booking_pick',
          activeBookingIds: active.map((b) => b.id),
          selectedBookingId: active.length === 1 ? active[0].id : null,
          pendingAction,
        },
        lastUpdatedAt: new Date().toISOString(),
      };

      if (active.length === 1) {
        const summary = formatActiveBookingSummary({ booking: active[0], services, professionals });

        if (pendingAction === 'cancel') {
          activeState.data.awaitingField = 'existing_booking_confirm_cancel';
          const reply = `${saudacao}! 😊\n\nEncontrei seu agendamento: ${summary}.\nConfirma o cancelamento? (Sim/Não)`;
          await saveState(companyId, phone, activeState);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        if (pendingAction === 'reschedule') {
          activeState.data.awaitingField = null;
          activeState.data.rescheduleFromBookingId = active[0].id;
          activeState.data.serviceKey = active[0].serviceKey;
          activeState.data.serviceLabel =
            services.find((s) => String(s.id) === String(active[0].serviceKey || ''))?.name || activeState.data.serviceKey;
          activeState.data.professionalKey = active[0].professionalKey;
          activeState.data.professionalLabel =
            professionals.find((p) => String(p.id) === String(active[0].professionalKey || ''))?.name || activeState.data.professionalKey;
          activeState.data.anyProfessional = !activeState.data.professionalKey;
          activeState.data.date = null;
          activeState.data.time = null;
          activeState.data.startsAt = null;
          const reply = `${saudacao}! 😊\n\nPerfeito. Vamos reagendar: ${summary}.\nQual a nova data? (ex: 20/02 ou amanhã)`;
          await saveState(companyId, phone, activeState);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        const reply = `${saudacao}! 😊\n\nEncontrei um agendamento seu: ${summary}.\nVocê quer falar desse agendamento? (Sim para cancelar/reagendar • Não para marcar um novo)`;
        await saveState(companyId, phone, activeState);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const lines = active
        .slice(0, 5)
        .map((b, i) => `(${i + 1}) ${formatActiveBookingSummary({ booking: b, services, professionals })}`)
        .join('\n');
      const reply = `${saudacao}! 😊\n\nEncontrei ${active.length} agendamentos ativos. Qual você quer tratar?\n${lines}\n\nResponda 1, 2, 3... ou diga "novo" para marcar um novo.`;
      await saveState(companyId, phone, activeState);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleNameStep({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const possibleName = String(text || '').trim();
    // "sim"/"ok" respondendo à pergunta anterior não é nome.
    if (detectYes(possibleName) || detectNo(possibleName) || /\d/.test(possibleName)) {
      const reply = 'Qual é o seu nome completo?';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
    if (possibleName.length >= 3) {
      state.data.customerName = possibleName;
      state.data.awaitingField = 'password';
      const reply = 'Agora crie uma senha para acessar o site de agendamento (mínimo 6 caracteres).';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleListServices({ services, state, companyId, phone, logOutgoing, text = '' }: { services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; text?: string }): Promise<AgendaWhatsAppAgentResult | null> {
    // Pedido ambíguo ("corte"): mostra só os serviços parecidos.
    const candidates = text ? findServiceMatchesLoose(text, services, { limit: 5 }) : [];
    const reply = candidates.length >= 2
      ? `Qual destes você quer?\n${buildServicesListWithPrices(candidates, 5)}`
      : `Temos estes serviços:\n${buildServicesListWithPrices(services, 10)}\n\nQual você deseja?`;
    state.step = 'collecting';
    state.lastUpdatedAt = new Date().toISOString();
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleChangeDate({ state, selectedService, companyId, phone, logOutgoing }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; selectedService: { id: string; name: string; }; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    state.data.date = null;
    state.data.professionalKey = null;
    state.data.professionalLabel = null;
    state.data.anyProfessional = false;
    state.data.time = null;
    state.data.startsAt = null;
    const reply = `Certo. Qual nova data você prefere para ${selectedService.name}? (ex: 21/02)`;
    state.step = 'collecting';
    state.lastUpdatedAt = new Date().toISOString();
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleAskDate({ selectedService, state, companyId, phone, logOutgoing }: { selectedService: { id: string; name: string; }; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const reply = `Qual data você prefere para ${selectedService.name}? (ex: 20/02)`;
    state.step = 'collecting';
    state.lastUpdatedAt = new Date().toISOString();
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}
