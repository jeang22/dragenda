import { findServiceMatchesLoose, findAllServiceMatches } from './agendaWhatsAppAgent.matching';
import { detectWantsServicesList, detectPriceInquiry, normalizeText, detectNoPreference } from './agendaWhatsAppAgent.intents';
import { buildServicesListWithPrices, formatMoneyBRL } from './agendaWhatsAppAgent.messages';
import { saveState } from './agendaWhatsAppAgent.state';
import { AgendaProfessionalItem } from './agendaWhatsAppAgent.types';
import { getAvailableSlots, pickLeastBusyProfessional, getProfessionalsAvailabilityForDate } from './agendaWhatsAppAgent.slots';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
export { handleConfirming } from './agendaWhatsAppAgent.confirming';

export async function handleServicePricing({ state, services, text, logOutgoing, companyId }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; text: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; companyId: string }): Promise<AgendaWhatsAppAgentResult | null> {
    const pickedFromState = state.data.serviceKey ? services.find((s) => s.id === state.data.serviceKey) || null : null;
    const looseMatches = findServiceMatchesLoose(text, services, { limit: 12 });
    const matches = looseMatches.length ? looseMatches : pickedFromState ? [pickedFromState] : [];

    if (detectWantsServicesList(text) && !detectPriceInquiry(text)) {
      const reply = `Temos estes serviços:\n${buildServicesListWithPrices(services, 10)}`;
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (!matches.length) {
      const reply = `Claro! Qual serviço você quer saber o valor? Ex: "corte masculino".
Se preferir, posso te enviar uma lista com os principais serviços.`;
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (matches.length === 1) {
      const s = matches[0];
      const reply = `O valor de ${s.name} é ${formatMoneyBRL(s.price)}. Quer agendar?`;
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const lines = matches
      .slice(0, 12)
      .map((s) => `${s.name} (${formatMoneyBRL(s.price)})`)
      .join('\n');
    const reply = `Tenho estas opções:\n${lines}\n\nQual delas você quer?`;
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleServiceSelection({ text, services, state, companyId, phone, logOutgoing }: { text: string; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const matches = findAllServiceMatches(text, services);
    const norm = normalizeText(text);
    const wantsTwoSame = matches.length === 1 && /\b(2|dois|duas|x2)\b/.test(norm);
    if (matches.length >= 2 || wantsTwoSame) {
      const chosen = matches.slice(0, 2);
      const items = chosen.length >= 2 && !wantsTwoSame ? chosen : [matches[0], matches[0]];

      // Reset do funil normal (evita misturar estados)
      state.data.serviceKey = null;
      state.data.serviceLabel = null;
      state.data.professionalKey = null;
      state.data.professionalLabel = null;
      state.data.anyProfessional = null;
      state.data.date = null;
      state.data.time = null;
      state.data.startsAt = null;

      state.data.multiService = {
        items: items.map((m) => ({ serviceKey: m.id, serviceLabel: m.name, durationMinutes: m.durationMinutes })),
        sameDay: null,
        date: null,
        attendees: Array.from({ length: items.length }, () => ({ name: null })),
        picks: [],
        currentIndex: 0,
      };
      state.data.awaitingField = 'multi_service_same_day';
      const list = state.data.multiService.items.map((i) => i.serviceLabel).join(' + ');
      const reply = `Entendi: ${list}. Você quer agendar os dois no mesmo dia? (Sim/Não)`;
      state.step = 'collecting';
      state.lastUpdatedAt = new Date().toISOString();
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleAnyProfessionalSlot({ state, availableProfessionals, companyId, selectedService, services }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; availableProfessionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[]; companyId: string; selectedService: { id: string; name: string; }; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[] }): Promise<AgendaWhatsAppAgentResult | null> {
    const [day, month, year] = state.data.date!.split('/').map((v) => Number(v));
    if (Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year)) {
      const candidates: AgendaProfessionalItem[] = [];
      for (const p of availableProfessionals) {
        const slots = await getAvailableSlots({
          companyId,
          service: selectedService,
          professional: p,
          date: { day, month, year },
          services,
        });
        if (slots.includes(state.data.time!)) candidates.push(p);
      }

      if (candidates.length) {
        const chosen = await pickLeastBusyProfessional({
          companyId,
          professionals: candidates,
          date: { day, month, year },
        });
        if (chosen) {
          state.data.professionalKey = chosen.id;
          state.data.professionalLabel = chosen.name;
        }
      }
    }
  return null;
}

export async function handleProfessionalPick({ text, state, companyId, selectedService, availableProfessionals, professionals, services, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; selectedService: { id: string; name: string; }; availableProfessionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[]; professionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[]; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    if (detectNoPreference(text)) {
      state.data.anyProfessional = true;
    }

    const [day, month, year] = state.data.date!.split('/').map((v) => Number(v));
    if (Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year)) {
      const availability = await getProfessionalsAvailabilityForDate({
        companyId,
        service: selectedService,
        professionals: availableProfessionals.length ? availableProfessionals : professionals,
        date: { day, month, year },
        services,
      });

      if (!availability.length) {
        const reply = `Não encontrei profissionais com horários disponíveis em ${state.data.date} para ${selectedService.name}. Quer trocar a data?`;
        state.step = 'collecting';
        state.lastUpdatedAt = new Date().toISOString();
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      if (state.data.anyProfessional) {
        const chosen = await pickLeastBusyProfessional({
          companyId,
          professionals: availability.map((a) => a.professional),
          date: { day, month, year },
        });
        if (chosen) {
          state.data.professionalKey = chosen.id;
          state.data.professionalLabel = chosen.name;
          state.data.anyProfessional = false;
        }
      }

      if (!state.data.professionalKey) {
        const list = availability.map((a) => a.professional.name).join(', ');
        const timeHint = state.data.time ? ` Você mencionou ${state.data.time}.` : '';
        const reply = `No dia ${state.data.date}, para ${selectedService.name}, tenho os profissionais: ${list}. Qual você prefere?${timeHint} Ou quer trocar a data?`;
        state.step = 'collecting';
        state.lastUpdatedAt = new Date().toISOString();
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
    }
  return null;
}

export async function handleTimePick({ state, professionals, availableProfessionals, companyId, selectedService, services, phone, logOutgoing }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; professionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[]; availableProfessionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[]; companyId: string; selectedService: { id: string; name: string; }; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const [day, month, year] = state.data.date!.split('/').map((v) => Number(v));
    if (Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year)) {
      const pro = professionals.find((p) => p.id === state.data.professionalKey) || availableProfessionals[0];
      if (pro) {
        const slots = await getAvailableSlots({
          companyId,
          service: selectedService,
          professional: pro,
          date: { day, month, year },
          services,
        });
        if (!slots.length) {
          state.data.professionalKey = null;
          state.data.professionalLabel = null;
          state.data.time = null;
          state.data.startsAt = null;
          const reply = `No dia ${state.data.date}, não encontrei horários para ${selectedService.name} com ${pro.name}. Quer escolher outro profissional ou trocar a data?`;
          state.step = 'collecting';
          state.lastUpdatedAt = new Date().toISOString();
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        const list = slots.join(', ');
        const reply = `Em ${state.data.date}, com ${pro.name}, tenho estes horários: ${list}. Qual horário você prefere? Ou quer trocar a data ou o profissional?`;
        state.step = 'collecting';
        state.lastUpdatedAt = new Date().toISOString();
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }
    }
  return null;
}
