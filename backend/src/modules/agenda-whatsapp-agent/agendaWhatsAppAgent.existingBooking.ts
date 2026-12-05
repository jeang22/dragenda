import { detectWantsNewBooking, parsePickIndex, detectIntent, detectNo, detectYes } from './agendaWhatsAppAgent.intents';
import { buildAgendaWhatsAppInitialMessageNoSaudacao } from '../agenda-whatsapp-bot/agendaWhatsAppBot.service';
import { saveState, clearState } from './agendaWhatsAppAgent.state';
import { getAgendaServices, getAgendaProfessionals, getActiveBookingsByPhone, cancelBookingById } from './agendaWhatsAppAgent.data';
import { formatActiveBookingSummary } from './agendaWhatsAppAgent.messages';
import { prisma } from '../../infra/prisma';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';

export async function handleExistingBookingPick({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    if (detectWantsNewBooking(text)) {
      state.data.awaitingField = null;
      state.data.activeBookingIds = null;
      state.data.selectedBookingId = null;
      state.data.pendingAction = null;
      const reply = await buildAgendaWhatsAppInitialMessageNoSaudacao(companyId, phone, 'agent');
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const idx = parsePickIndex(text);
    const ids = state.data.activeBookingIds || [];
    if (!idx || idx < 1 || idx > ids.length) {
      const reply = 'Pode me dizer o número do agendamento? (1, 2, 3...) ou diga "novo".';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    state.data.selectedBookingId = ids[idx - 1];

    if (state.data.pendingAction === 'cancel') {
      state.data.awaitingField = 'existing_booking_confirm_cancel';
      const reply = 'Confirma o cancelamento? (Sim/Não)';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (state.data.pendingAction === 'reschedule') {
      const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
      const active = await getActiveBookingsByPhone(companyId, phone);
      const picked = active.find((b) => b.id === state.data.selectedBookingId) || active[0];
      if (!picked) {
        await clearState(companyId, phone);
        const reply = 'Não encontrei esse agendamento. Quer marcar um novo?';
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      state.data.awaitingField = null;
      state.data.rescheduleFromBookingId = picked.id;
      state.data.serviceKey = picked.serviceKey;
      state.data.serviceLabel = services.find((s) => String(s.id) === String(picked.serviceKey || ''))?.name || state.data.serviceKey;
      state.data.professionalKey = picked.professionalKey;
      state.data.professionalLabel =
        professionals.find((p) => String(p.id) === String(picked.professionalKey || ''))?.name || state.data.professionalKey;
      state.data.anyProfessional = !state.data.professionalKey;
      state.data.date = null;
      state.data.time = null;
      state.data.startsAt = null;
      const summary = formatActiveBookingSummary({ booking: picked, services, professionals });
      const reply = `Perfeito. Vamos reagendar: ${summary}.\nQual a nova data? (ex: 20/02 ou amanhã)`;
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    state.data.awaitingField = 'existing_booking_action';
    const reply = 'Certo. Você quer cancelar ou reagendar esse agendamento?';
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleExistingBookingChoice({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const baseIntent = detectIntent(text);
    if (baseIntent === 'cancel') state.data.pendingAction = 'cancel';
    if (baseIntent === 'reschedule') state.data.pendingAction = 'reschedule';

    if (detectNo(text) || detectWantsNewBooking(text)) {
      state.data.awaitingField = null;
      state.data.activeBookingIds = null;
      state.data.selectedBookingId = null;
      state.data.pendingAction = null;
      const reply = await buildAgendaWhatsAppInitialMessageNoSaudacao(companyId, phone, 'agent');
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (detectYes(text) || state.data.pendingAction) {
      if (state.data.pendingAction === 'cancel') {
        state.data.awaitingField = 'existing_booking_confirm_cancel';
        const reply = 'Confirma o cancelamento desse agendamento? (Sim/Não)';
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      if (state.data.pendingAction === 'reschedule' && state.data.selectedBookingId) {
        const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
        const active = await getActiveBookingsByPhone(companyId, phone);
        const picked = active.find((b) => b.id === state.data.selectedBookingId) || active[0];
        if (!picked) {
          await clearState(companyId, phone);
          const reply = 'Não encontrei esse agendamento. Quer marcar um novo?';
          logOutgoing(companyId, reply, 'agent');
          return { handled: true, companyId, reply };
        }

        state.data.awaitingField = null;
        state.data.rescheduleFromBookingId = picked.id;
        state.data.serviceKey = picked.serviceKey;
        state.data.serviceLabel = services.find((s) => String(s.id) === String(picked.serviceKey || ''))?.name || state.data.serviceKey;
        state.data.professionalKey = picked.professionalKey;
        state.data.professionalLabel =
          professionals.find((p) => String(p.id) === String(picked.professionalKey || ''))?.name || state.data.professionalKey;
        state.data.anyProfessional = !state.data.professionalKey;
        state.data.date = null;
        state.data.time = null;
        state.data.startsAt = null;
        const summary = formatActiveBookingSummary({ booking: picked, services, professionals });
        const reply = `Perfeito. Vamos reagendar: ${summary}.\nQual a nova data? (ex: 20/02 ou amanhã)`;
        await saveState(companyId, phone, state);
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      state.data.awaitingField = 'existing_booking_action';
      const reply = 'Beleza. Você quer cancelar ou reagendar esse agendamento?';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const reply = 'Responda "Sim" para tratar desse agendamento ou "Não" para marcar um novo.';
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleExistingBookingAction({ text, state, companyId, phone, logOutgoing }: { text: string; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const baseIntent = detectIntent(text);
    if (baseIntent === 'cancel') state.data.pendingAction = 'cancel';
    if (baseIntent === 'reschedule') state.data.pendingAction = 'reschedule';

    if (!state.data.pendingAction) {
      const reply = 'Você prefere cancelar ou reagendar?';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (state.data.pendingAction === 'cancel') {
      state.data.awaitingField = 'existing_booking_confirm_cancel';
      const reply = 'Confirma o cancelamento? (Sim/Não)';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (state.data.pendingAction === 'reschedule' && state.data.selectedBookingId) {
      const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
      const active = await getActiveBookingsByPhone(companyId, phone);
      const picked = active.find((b) => b.id === state.data.selectedBookingId) || active[0];
      if (!picked) {
        await clearState(companyId, phone);
        const reply = 'Não encontrei esse agendamento. Quer marcar um novo?';
        logOutgoing(companyId, reply, 'agent');
        return { handled: true, companyId, reply };
      }

      state.data.awaitingField = null;
      state.data.rescheduleFromBookingId = picked.id;
      state.data.serviceKey = picked.serviceKey;
      state.data.serviceLabel = services.find((s) => String(s.id) === String(picked.serviceKey || ''))?.name || state.data.serviceKey;
      state.data.professionalKey = picked.professionalKey;
      state.data.professionalLabel =
        professionals.find((p) => String(p.id) === String(picked.professionalKey || ''))?.name || state.data.professionalKey;
      state.data.anyProfessional = !state.data.professionalKey;
      state.data.date = null;
      state.data.time = null;
      state.data.startsAt = null;
      const summary = formatActiveBookingSummary({ booking: picked, services, professionals });
      const reply = `Perfeito. Vamos reagendar: ${summary}.\nQual a nova data? (ex: 20/02 ou amanhã)`;
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }
  return null;
}

export async function handleExistingBookingConfirmCancel({ state, companyId, phone, logOutgoing, text }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; text: string }): Promise<AgendaWhatsAppAgentResult | null> {
    if (!state.data.selectedBookingId) {
      await clearState(companyId, phone);
      const reply = 'Não encontrei qual agendamento cancelar. Quer marcar um novo?';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (detectNo(text)) {
      state.data.awaitingField = 'existing_booking_action';
      state.data.pendingAction = null;
      const reply = 'Tudo bem. Você quer cancelar ou reagendar?';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (!detectYes(text)) {
      const reply = 'Confirma o cancelamento? (Sim/Não)';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const result = await cancelBookingById({ companyId, phone, bookingId: state.data.selectedBookingId });
    await clearState(companyId, phone);
    const reply = result.ok
      ? 'Agendamento cancelado. ✅ Se quiser, posso marcar um novo agora.'
      : 'Não encontrei esse agendamento para cancelar (talvez já tenha sido cancelado). Se quiser, posso marcar um novo.';
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleReminderAction({ state, companyId, phone, logOutgoing, text }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; text: string }): Promise<AgendaWhatsAppAgentResult | null> {
    const bookingId = String(state.data.selectedBookingId || '').trim();
    if (!bookingId) {
      await clearState(companyId, phone);
      const reply = 'Não encontrei qual agendamento você quer tratar. Quer marcar um novo?';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const intent = detectIntent(text);
    const wantsCancel = intent === 'cancel';
    const wantsReschedule = intent === 'reschedule' || /\b(reagendar|remarcar)\b/i.test(text);

    if (!wantsCancel && !wantsReschedule) {
      const reply = 'Você quer CANCELAR ou REAGENDAR esse agendamento?';
      await saveState(companyId, phone, state);
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (wantsCancel) {
      const result = await cancelBookingById({ companyId, phone, bookingId });
      await clearState(companyId, phone);
      const reply = result.ok
        ? 'Tudo bem — agendamento cancelado. Obrigado por avisar. ✅'
        : 'Não encontrei esse agendamento para cancelar (talvez já tenha sido cancelado). Se quiser, posso ajudar a reagendar.';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const booking = await prisma.agendaTotemBooking.findUnique({
      where: { id: bookingId },
      select: { id: true, serviceKey: true, professionalKey: true, startsAt: true, status: true, customerName: true },
    });

    if (!booking || String(booking.status || '').toUpperCase() === 'CANCELLED' || String(booking.status || '').toUpperCase() === 'CANCELED') {
      await clearState(companyId, phone);
      const reply = 'Não encontrei esse agendamento para reagendar. Quer marcar um novo?';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);

    state.step = 'collecting';
    state.data.awaitingField = null;
    state.data.rescheduleFromBookingId = booking.id;
    state.data.serviceKey = booking.serviceKey;
    state.data.serviceLabel = services.find((s) => String(s.id) === String(booking.serviceKey || ''))?.name || state.data.serviceKey;
    state.data.professionalKey = booking.professionalKey;
    state.data.professionalLabel =
      professionals.find((p) => String(p.id) === String(booking.professionalKey || ''))?.name || state.data.professionalKey;
    state.data.anyProfessional = !state.data.professionalKey;
    state.data.date = null;
    state.data.time = null;
    state.data.startsAt = null;

    const summary = formatActiveBookingSummary({ booking: booking as any, services, professionals });
    const reply = `Perfeito. Vamos reagendar: ${summary}.\nQual a nova data? (ex: 20/02 ou amanhã)`;
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}

export async function handleCancelOrRescheduleIntent({ companyId, phone, logOutgoing, state, intent }: { companyId: string; phone: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void; state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; intent: "reschedule" | "cancel" }): Promise<AgendaWhatsAppAgentResult | null> {
    const active = await getActiveBookingsByPhone(companyId, phone);
    if (!active.length) {
      const reply = 'Não encontrei nenhum agendamento ativo neste número. Se você quiser, me diga serviço, data e horário que eu verifico.';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    state.data.activeBookingIds = active.map((b) => b.id);
    state.data.selectedBookingId = active.length === 1 ? active[0].id : null;
    state.data.pendingAction = intent === 'cancel' ? 'cancel' : 'reschedule';
    state.data.awaitingField =
      active.length === 1 ? (intent === 'cancel' ? 'existing_booking_confirm_cancel' : 'existing_booking_action') : 'existing_booking_pick';
    await saveState(companyId, phone, state);

    if (active.length === 1 && intent === 'cancel') {
      const reply = 'Confirma o cancelamento do seu agendamento? (Sim/Não)';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    if (active.length === 1 && intent === 'reschedule') {
      const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
      state.data.awaitingField = null;
      state.data.rescheduleFromBookingId = active[0].id;
      state.data.serviceKey = active[0].serviceKey;
      state.data.serviceLabel =
        services.find((s) => String(s.id) === String(active[0].serviceKey || ''))?.name || state.data.serviceKey;
      state.data.professionalKey = active[0].professionalKey;
      state.data.professionalLabel =
        professionals.find((p) => String(p.id) === String(active[0].professionalKey || ''))?.name || state.data.professionalKey;
      state.data.anyProfessional = !state.data.professionalKey;
      state.data.date = null;
      state.data.time = null;
      state.data.startsAt = null;
      await saveState(companyId, phone, state);
      const reply = 'Perfeito. Qual a nova data? (ex: 20/02 ou amanhã)';
      logOutgoing(companyId, reply, 'agent');
      return { handled: true, companyId, reply };
    }

    const [services, professionals] = await Promise.all([getAgendaServices(companyId), getAgendaProfessionals(companyId)]);
    const lines = active
      .slice(0, 5)
      .map((b, i) => `(${i + 1}) ${formatActiveBookingSummary({ booking: b, services, professionals })}`)
      .join('\n');
    const reply = `Qual agendamento você quer ${intent === 'cancel' ? 'cancelar' : 'reagendar'}?\n${lines}\n\nResponda 1, 2, 3...`;
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  return null;
}
