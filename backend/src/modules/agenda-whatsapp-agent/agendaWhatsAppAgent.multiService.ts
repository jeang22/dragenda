import { parseAttendeeNames, detectYes, detectNo, extractDateAndTime } from './agendaWhatsAppAgent.intents';
import { buildMultiServiceAttendeeNamesPrompt, buildMultiServiceConfirmationPrompt, buildMultiServiceSameDayPickMessage, buildSlotsByProfessionalMessage } from './agendaWhatsAppAgent.messages';
import { saveState } from './agendaWhatsAppAgent.state';
import { getAgendaServices, getAgendaProfessionals } from './agendaWhatsAppAgent.data';
import { filterProfessionalsByService } from './agendaWhatsAppAgent.matching';
import { getAvailableSlots } from './agendaWhatsAppAgent.slots';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
export { handleMultiServicePick } from './agendaWhatsAppAgent.multiServicePick';

export async function handleMultiServiceAttendeeNames({ state, text, companyId, phone, logOutgoing }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; text: string; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const ms = state.data.multiService;
    if (!ms || !ms.items?.length || !ms.picks?.length || ms.picks.length !== ms.items.length) {
      state.data.awaitingField = null;
    } else {
      const names = parseAttendeeNames(text);
      if (names.length < ms.items.length) {
        const reply = buildMultiServiceAttendeeNamesPrompt(ms);
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      if (!Array.isArray(ms.attendees) || ms.attendees.length !== ms.items.length) {
        ms.attendees = Array.from({ length: ms.items.length }, () => ({ name: null }));
      }

      for (let i = 0; i < ms.items.length; i++) {
        const name = String(names[i] || '').trim();
        ms.attendees[i].name = name || null;
        if (ms.picks[i]) ms.picks[i].customerName = name || null;
      }

      state.step = 'confirming';
      state.data.awaitingField = null;
      const reply = buildMultiServiceConfirmationPrompt(state);
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleMultiServiceSameDay({ state, text, companyId, phone, logOutgoing }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; text: string; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const ms = state.data.multiService;
    if (!ms || !ms.items?.length) {
      state.data.awaitingField = null;
    } else {
      if (detectYes(text)) {
        ms.sameDay = true;
        state.data.awaitingField = 'multi_service_date';
        const reply = `Perfeito. Qual a data para os dois serviços? (ex: 20/02 ou amanhã)`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      if (detectNo(text)) {
        ms.sameDay = false;
        ms.date = null;
        ms.currentIndex = 0;
        state.data.awaitingField = 'multi_service_date';
        const first = ms.items[0];
        const reply = `Tudo bem. Qual a data para ${first?.serviceLabel || 'o primeiro serviço'}? (ex: 20/02 ou amanhã)`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const list = ms.items.map((i) => i.serviceLabel).join(' + ');
      const reply = `Você quer agendar ${list} no mesmo dia? (Sim/Não)`;
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleMultiServiceDate({ state, text, companyId, phone, logOutgoing }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; text: string; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const ms = state.data.multiService;
    if (!ms || !ms.items?.length) {
      state.data.awaitingField = null;
    } else {
      const { date } = extractDateAndTime(text);
      if (!date) {
        const current = ms.items[ms.currentIndex] || ms.items[0];
        const reply = `Qual a data para ${current?.serviceLabel || 'esse serviço'}? (ex: 20/02 ou amanhã)`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      ms.date = `${String(date.day).padStart(2, '0')}/${String(date.month).padStart(2, '0')}/${date.year}`;
      state.data.awaitingField = 'multi_service_pick';

      const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);

      // Mesmo dia: listar opções dos 2 serviços na mesma mensagem e esperar 2 picks em 1 resposta.
      if (ms.sameDay) {
        ms.currentIndex = 0;
        ms.picks = [];
        const reply = await buildMultiServiceSameDayPickMessage({
          companyId,
          dateLabel: String(ms.date),
          items: ms.items,
          services,
          professionals,
        });
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      // Dias diferentes: segue 1 por vez.
      const current = ms.items[ms.currentIndex] || ms.items[0];
      const svc = services.find((s) => String(s.id) === String(current.serviceKey));
      if (!svc) {
        const reply = `Não encontrei o serviço ${current.serviceLabel}. Quer tentar novamente?`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
      const availablePros = filterProfessionalsByService(svc, professionals);
      const [day, month, year] = String(ms.date).split('/').map((v) => Number(v));
      const datePartsOk = Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year);
      if (!datePartsOk) {
        const reply = `Não entendi a data. Pode me dizer no formato 20/02?`;
        state.data.awaitingField = 'multi_service_date';
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const proList = (availablePros || []).slice(0, 6);

      const proSlots = await Promise.all(
        proList.map(async (p) => {
          const slots = await getAvailableSlots({ companyId, service: svc, professional: p, date: { day, month, year }, services });
          return { professional: p, slots: (slots || []).slice(0, 6) };
        })
      );

      const anySlots = proSlots.some((x) => x.slots.length);
      if (!anySlots) {
        const reply = `Não encontrei horários em ${ms.date} para ${current.serviceLabel}. Quer outra data?`;
        state.data.awaitingField = 'multi_service_date';
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const reply = buildSlotsByProfessionalMessage({
        dateLabel: String(ms.date),
        serviceLabel: current.serviceLabel,
        professionals: proSlots,
      });
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}
