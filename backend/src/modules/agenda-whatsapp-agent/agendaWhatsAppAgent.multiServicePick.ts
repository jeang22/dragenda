import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
import { getAgendaServices, getAgendaProfessionals, getCustomerByPhone } from './agendaWhatsAppAgent.data';
import { saveState } from './agendaWhatsAppAgent.state';
import { splitPickChunks, parseAllTimes, needsMultiServiceAttendeeNames } from './agendaWhatsAppAgent.intents';
import { buildMultiServiceSameDayPickMessage, buildMultiServiceAttendeeNamesPrompt, buildMultiServiceConfirmationPrompt, buildSlotsByProfessionalMessage } from './agendaWhatsAppAgent.messages';
import { isAllSameService, filterProfessionalsByService, findMatchInList } from './agendaWhatsAppAgent.matching';
import { getAvailableSlots, timeToMinutes, intervalsOverlap, filterSlotsByPicks } from './agendaWhatsAppAgent.slots';
import { makeDateInAppTimeZone } from '../../config/timezone';

export async function handleMultiServicePick({ state, companyId, phone, logOutgoing, text }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; text: string }): Promise<AgendaWhatsAppAgentResult | null> {
    const ms = state.data.multiService;
    if (!ms || !ms.items?.length) {
      state.data.awaitingField = null;
    } else {
      const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
      const dateStr = ms.date;

      if (!dateStr) {
        state.data.awaitingField = 'multi_service_date';
        const current = ms.items[ms.currentIndex] || ms.items[0];
        const reply = `Qual a data para ${current.serviceLabel}? (ex: 20/02 ou amanhã)`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const [day, month, year] = String(dateStr).split('/').map((v) => Number(v));
      const datePartsOk = Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year);
      if (!datePartsOk) {
        state.data.awaitingField = 'multi_service_date';
        const reply = `Não entendi a data. Pode me dizer no formato 20/02?`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      // Mesmo dia: cliente responde os 2 horários na mesma mensagem.
      if (ms.sameDay) {
        const chunks = splitPickChunks(text);
        const remaining = ms.items.length - ms.picks.length;
        if (chunks.length < remaining) {
          const reply = await buildMultiServiceSameDayPickMessage({
            companyId,
            dateLabel: String(dateStr),
            items: ms.items,
            services,
            professionals,
          });
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        const sameService = isAllSameService(ms.items);
        const newPicks: Array<{
          serviceKey: string;
          serviceLabel: string;
          durationMinutes: number;
          date: string;
          professionalKey: string | null;
          professionalLabel: string | null;
          time: string;
          startsAt: string;
          customerName: string | null;
        }> = [];

        for (let i = 0; i < remaining; i++) {
          const itemIndex = ms.picks.length + i;
          const item = ms.items[itemIndex];
          const svc = services.find((s) => String(s.id) === String(item.serviceKey));
          if (!svc) {
            const reply = `Não encontrei o serviço ${item.serviceLabel}. Quer tentar novamente?`;
            await saveState(companyId, phone, state);
            logOutgoing(companyId, reply, 'agent');
            return { handled: true, companyId, reply };
          }

          const allowedPros = filterProfessionalsByService(svc, professionals);
          const chunk = chunks[i];
          const pro = findMatchInList(chunk, allowedPros);
          const times = parseAllTimes(chunk);
          const t = times[0]
            ? `${String(times[0].hour).padStart(2, '0')}:${String(times[0].minute).padStart(2, '0')}`
            : null;

          if (!pro || !t) {
            const reply = await buildMultiServiceSameDayPickMessage({
              companyId,
              dateLabel: String(dateStr),
              items: ms.items,
              services,
              professionals,
            });
            await saveState(companyId, phone, state);
            logOutgoing(companyId, reply, 'agent');
            return { handled: true, companyId, reply };
          }

          const slots = await getAvailableSlots({ companyId, service: svc, professional: pro, date: { day, month, year }, services });
          if (!slots.includes(t)) {
            const reply = `Esse horário não está disponível para ${item.serviceLabel} com ${pro.name} em ${dateStr}. Responda novamente com 2 linhas no formato: Profissional HH:MM`;
            await saveState(companyId, phone, state);
            logOutgoing(companyId, reply, 'agent');
            return { handled: true, companyId, reply };
          }

          const [hour, minute] = t.split(':').map((v) => Number(v));
          const dt = makeDateInAppTimeZone({ year, month, day, hour, minute, second: 0 });

          newPicks.push({
            serviceKey: item.serviceKey,
            serviceLabel: item.serviceLabel,
            durationMinutes: Number(item.durationMinutes) || Number(svc.durationMinutes) || 60,
            date: String(dateStr),
            professionalKey: pro.id,
            professionalLabel: pro.name,
            time: t,
            startsAt: dt.toISOString(),
            customerName: null,
          });
        }

        // Validar conflitos entre os picks enviados (duração)
        const all = [...ms.picks, ...newPicks];
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const a = all[i];
            const b = all[j];
            if (a.date !== b.date) continue;
            const aStart = timeToMinutes(a.time);
            const bStart = timeToMinutes(b.time);
            if (aStart == null || bStart == null) continue;

            const overlap = intervalsOverlap(aStart, a.durationMinutes, bStart, b.durationMinutes);
            if (!overlap) continue;

            // Serviços diferentes: não pode sobrepor.
            if (!sameService) {
              const reply = `Esses dois horários se chocam pela duração dos serviços. Escolha dois horários que não se sobreponham e me envie novamente (2 linhas: Profissional HH:MM).`;
              await saveState(companyId, phone, state);
              logOutgoing(companyId, reply, 'agent');
              return { handled: true, companyId, reply };
            }

            // Mesmo serviço 2x: pode ser no mesmo horário se forem profissionais diferentes.
            if (String(a.professionalKey) === String(b.professionalKey)) {
              const reply = `Você escolheu dois horários que se chocam com o mesmo profissional. Escolha horários diferentes para o mesmo profissional e me envie novamente (2 linhas: Profissional HH:MM).`;
              await saveState(companyId, phone, state);
              logOutgoing(companyId, reply, 'agent');
              return { handled: true, companyId, reply };
            }
          }
        }

        ms.picks = all;
        ms.currentIndex = ms.items.length;

      }

      if (ms.currentIndex >= ms.items.length) {
        const existingCustomer = await getCustomerByPhone(companyId, phone);

        if (!state.data.customerName && existingCustomer?.name) {
          state.data.customerName = existingCustomer.name;
          state.data.awaitingField = 'confirm_name';
          const reply = `Agendamento para ${state.data.customerName}?`;
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        if (!existingCustomer && !state.data.customerName) {
          state.data.awaitingField = 'name';
          const reply = 'Para criar seu acesso, me informe seu nome completo.';
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        if (!existingCustomer && state.data.customerName && !state.data.customerPassword) {
          state.data.awaitingField = 'password';
          const reply = 'Agora crie uma senha para acessar o site de agendamento (mínimo 6 caracteres).';
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        if (needsMultiServiceAttendeeNames(ms)) {
          state.data.awaitingField = 'multi_service_attendee_names';
          const reply = buildMultiServiceAttendeeNamesPrompt(ms);
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        state.step = 'confirming';
        state.data.awaitingField = null;
        const reply = buildMultiServiceConfirmationPrompt(state);
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      const next = ms.items[ms.currentIndex];
      if (ms.sameDay) {
        state.data.awaitingField = 'multi_service_pick';
        const nextSvc = services.find((s) => String(s.id) === String(next.serviceKey));
        if (!nextSvc) {
          const reply = `Ótimo! Agora vamos escolher para ${next.serviceLabel}. Responda: Profissional HH:MM`;
          await saveState(companyId, phone, state);
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        const availableProsNext = filterProfessionalsByService(nextSvc, professionals);
        const picksForFilter = ms.picks.map((p) => ({ date: p.date, time: p.time, durationMinutes: p.durationMinutes }));
        const proList = (availableProsNext || []).slice(0, 6);
        const proSlots = await Promise.all(
          proList.map(async (p) => {
            const slots = await getAvailableSlots({ companyId, service: nextSvc, professional: p, date: { day, month, year }, services });
            const filtered = filterSlotsByPicks({
              slots,
              date: String(ms.date),
              serviceDurationMinutes: Number(next.durationMinutes) || Number(nextSvc.durationMinutes) || 60,
              picks: picksForFilter,
            }).slice(0, 6);
            return { professional: p, slots: filtered };
          })
        );

        const reply = buildSlotsByProfessionalMessage({
          dateLabel: String(ms.date),
          serviceLabel: next.serviceLabel,
          professionals: proSlots,
        });
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      ms.date = null;
      state.data.awaitingField = 'multi_service_date';
      const reply = `Perfeito. Qual a data para ${next.serviceLabel}? (ex: 20/02 ou amanhã)`;
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}
