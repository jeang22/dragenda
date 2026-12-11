import { prisma } from '../../infra/prisma';
import { makeDateInAppTimeZone } from '../../config/timezone';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { buildAgendaWhatsAppInitialMessage, handleAgendaWhatsAppBotIncomingMessage } from '../agenda-whatsapp-bot/agendaWhatsAppBot.service';
import { getAgendaWhatsAppMode } from '../agenda-whatsapp-mode/agendaWhatsAppMode.service';
import { upsertInboxConversation } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { AgendaWhatsAppAgentResult, AgendaWhatsAppConversationState, AgendaWhatsAppIncomingMessage } from './agendaWhatsAppAgent.types';
import { HANDOFF_PAUSE_MINUTES, addMinutesIso, armBotFollowUp15mIfNeeded, clearState, isHandoffExpired, loadState, saveState, shouldResetConversationState } from './agendaWhatsAppAgent.state';
import { rewriteWithAi } from './agendaWhatsAppAgent.ai';
import { detectNo, detectChangeDate, detectChangeProfessional, detectChangeTime, detectGreeting, detectHandoff, detectIntent, detectPriceInquiry, detectThirdParty, detectWantsNewBooking, detectWantsServicesList } from './agendaWhatsAppAgent.intents';
import { buildConfirmationPrompt, buildMissingFieldsPrompt } from './agendaWhatsAppAgent.messages';
import { resolvePromptIntent } from './agendaWhatsAppAgent.promptCache';
import { getAgendaProfessionals, getAgendaServices, getCustomerByPhone, hasActiveBookingByPhone, normalizePhone, resolveAgendaCompanyId } from './agendaWhatsAppAgent.data';
import { handleExistingBookingPick, handleExistingBookingChoice, handleExistingBookingAction, handleExistingBookingConfirmCancel, handleReminderAction, handleCancelOrRescheduleIntent } from './agendaWhatsAppAgent.existingBooking';
import { handleConfirmName, handlePassword } from './agendaWhatsAppAgent.registration';
import { handleMultiServiceAttendeeNames, handleMultiServiceSameDay, handleMultiServiceDate } from './agendaWhatsAppAgent.multiService';
import { handleMultiServicePick } from './agendaWhatsAppAgent.multiServicePick';
import { handleServicePricing, handleServiceSelection, handleAnyProfessionalSlot, handleProfessionalPick, handleTimePick } from './agendaWhatsAppAgent.booking';
import { handleConfirming } from './agendaWhatsAppAgent.confirming';
import { handleCustomerPhoneAnswer, maybeAskCustomerPhone } from './agendaWhatsAppAgent.contactPhone';
import { handleQuoteFlow, handleQuoteHoldMessage, isQuoteBooking, withQuoteService } from './agendaWhatsAppAgent.quote';
import { handleWaitlistOfferReply, handleBookingReminderReply, handleHandoffRequest } from './agendaWhatsAppAgent.preflight';
import { applyMessageToState } from './agendaWhatsAppAgent.stateUpdate';
import { handleFirstContactWithBooking, handleNameStep, handleListServices, handleChangeDate, handleAskDate } from './agendaWhatsAppAgent.entry';
import { logPromptStats } from './agendaWhatsAppAgent.logging';
import { createAgentLoggers } from './agendaWhatsAppAgent.loggers';
export type { AgendaWhatsAppIncomingMessage, AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
export { clearAgendaWhatsAppConversationState } from './agendaWhatsAppAgent.state';
export { getAgendaWhatsAppAgentPrompt } from './agendaWhatsAppAgent.promptCache';

export async function handleAgendaWhatsAppIncomingMessage(
  incoming: AgendaWhatsAppIncomingMessage
): Promise<AgendaWhatsAppAgentResult> {
  const phone = normalizePhone(incoming.phone);
  let text = String(incoming.text || '').trim();
  if (!phone || !text) return { handled: false, reason: 'invalid_payload' };
  const { logIncoming, logOutgoing } = createAgentLoggers({ phone, text });


  const companyId = await resolveAgendaCompanyId(incoming.companyId);
  if (!companyId) return { handled: false, reason: 'company_not_resolved' };

  logIncoming(companyId);

  // Preload conversation state so we can use it as a strong hint for deterministic interceptors.
  let preState: AgendaWhatsAppConversationState | null = null;
  try {
    preState = await loadState(companyId, phone);
  } catch {
    preState = null;
  }

  if (preState && shouldResetConversationState(preState, new Date())) {
    try {
      await clearState(companyId, phone);
    } catch {
      // ignore
    }
    preState = null;
  }

  // Se já estamos em handoff, o bot fica silencioso enquanto não expirar.
  // A cada mensagem do cliente, renova a janela de 30min ("depois que parar de interagir").
  if (preState?.step === 'handoff') {
    const now = new Date();
    if (isHandoffExpired(preState, now)) {
      try {
        await clearState(companyId, phone);
      } catch {
        // ignore
      }
      // Best-effort: marca a conversa como aberta novamente no inbox.
      try {
        await upsertInboxConversation({ companyId, phone, status: 'open' });
      } catch {
        // ignore
      }
      preState = null;
    } else {
      try {
        preState.data.handoffPausedUntil = addMinutesIso(now, HANDOFF_PAUSE_MINUTES);
        preState.lastUpdatedAt = now.toISOString();
        await saveState(companyId, phone, preState);
      } catch {
        // ignore
      }
      return { handled: true, companyId, handoffActive: true };
    }
  }

  const waitlistEntryIdHint =
    preState?.data?.awaitingField === 'waitlist_offer' ? String(preState?.data?.waitlistOfferEntryId || '').trim() : '';

  // Quick path: handle pending waitlist offer accept/decline.
  {
    const handled = await handleWaitlistOfferReply({ companyId, phone, text, waitlistEntryIdHint, logOutgoing });
    if (handled) return handled;
  }

  // If we are explicitly waiting for a waitlist-offer reply, block IA even if the DB match failed.
  if (waitlistEntryIdHint) {
    const reply = 'Responda SIM para garantir a vaga ou NÃO para ignorar.';
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  }

  // Quick path: handle booking reminder reply (SIM/NÃO) without activating the AI attendant.
  {
    const handled = await handleBookingReminderReply({ companyId, phone, text, logOutgoing });
    if (handled) return handled;
  }

  const mode = await getAgendaWhatsAppMode(companyId);
  if (mode === 'bot') {
    const botResult = await handleAgendaWhatsAppBotIncomingMessage({ companyId, phone, text });
    if (botResult.reply) logOutgoing(companyId, botResult.reply, 'bot');

    // After the bot's first message, arm a 15-minute follow-up if no booking is detected (barber/studio only).
    if (botResult.reply) {
      armBotFollowUp15mIfNeeded({ companyId, phone }).catch(() => undefined);
    }
    return { ...botResult, companyId };
  }

  // Com IA configurada pela empresa, a mensagem vira texto canônico para as regras; sem IA ou com falha, segue igual.
  const originalText = text;
  text = await rewriteWithAi({
    companyId,
    text,
    awaitingField: preState?.data?.awaitingField ?? null,
    lastBotMessage: preState?.data?.lastOutboundText ?? null,
    redactNames: [
      preState?.data?.customerName,
      ...(preState?.data?.multiService?.picks || []).map((p) => p.customerName),
      ...(preState?.data?.multiService?.attendees || []).map((a) => a.name),
    ],
  });

  const hasBooking = await hasActiveBookingByPhone(companyId, phone);
  const thirdParty = detectThirdParty(text);
  const promptIntent = resolvePromptIntent({ text, hasBooking, thirdParty });
  await logPromptStats({ companyId, promptIntent, hasBooking, thirdParty, text: originalText, phone });

  if (detectHandoff(text)) {
    // Admin recebe a mensagem real do cliente, não a versão reescrita.
    const handled = await handleHandoffRequest({ preState, companyId, phone, text: originalText, logOutgoing });
    if (handled) return handled;
  }

  let state = await loadState(companyId, phone);
  if (state && shouldResetConversationState(state, new Date())) {
    await clearState(companyId, phone);
    state = null;
  }
  // Instagram: o cadastro do cliente é pelo WhatsApp que ele informou.
  const existingCustomer = await getCustomerByPhone(companyId, state?.data?.customerPhone || phone);

  {
    const handled = await handleQuoteHoldMessage({ companyId, phone, state, text: originalText, logOutgoing });
    if (handled) return handled;
  }

  // Triagem inicial: se já existe agendamento ativo, perguntar se quer tratar dele.
  if (!state && hasBooking && !detectWantsNewBooking(text)) {
    const handled = await handleFirstContactWithBooking({ companyId, phone, text, logOutgoing });
    if (handled) return handled;
  }

  if (!state && detectGreeting(text)) {
    const initial = await buildAgendaWhatsAppInitialMessage(companyId, phone, 'agent');
    state = {
      step: 'collecting',
      data: {},
      lastUpdatedAt: new Date().toISOString(),
    };
    await saveState(companyId, phone, state);
    logOutgoing(companyId, initial, 'agent');
    return { handled: true, companyId, reply: initial };
  }

  if (!state) {
    state = {
      step: 'collecting',
      data: {},
      lastUpdatedAt: new Date().toISOString(),
    };
  }

  if (state.data.awaitingField === 'customer_phone') {
    const handled = await handleCustomerPhoneAnswer({ state, text, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'existing_booking_pick') {
    const handled = await handleExistingBookingPick({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'existing_booking_choice') {
    const handled = await handleExistingBookingChoice({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'existing_booking_action') {
    const handled = await handleExistingBookingAction({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'existing_booking_confirm_cancel') {
    const handled = await handleExistingBookingConfirmCancel({ state, companyId, phone, logOutgoing, text });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'reminder_action') {
    const handled = await handleReminderAction({ state, companyId, phone, logOutgoing, text });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'confirm_name') {
    const handled = await handleConfirmName({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'name') {
    const handled = await handleNameStep({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'password') {
    const handled = await handlePassword({ text, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'multi_service_attendee_names') {
    const handled = await handleMultiServiceAttendeeNames({ state, text, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'multi_service_same_day') {
    const handled = await handleMultiServiceSameDay({ state, text, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'multi_service_date') {
    const handled = await handleMultiServiceDate({ state, text, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.awaitingField === 'multi_service_pick') {
    const handled = await handleMultiServicePick({ state, companyId, phone, logOutgoing, text });
    if (handled) return handled;
  }

  const intent = detectIntent(text);
  if (intent === 'cancel' || intent === 'reschedule') {
    const handled = await handleCancelOrRescheduleIntent({ companyId, phone, logOutgoing, state, intent });
    if (handled) return handled;
  }

  const [servicesRaw, professionals, templates, company] = await Promise.all([
    getAgendaServices(companyId),
    getAgendaProfessionals(companyId),
    getAgendaWhatsAppTemplates(companyId),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);

  // Orçamento sob demanda (tatuagem): triagem antes do funil de serviços.
  {
    const handled = await handleQuoteFlow({ state, text: originalText, companyId, phone, services: servicesRaw, logOutgoing });
    if (handled) return handled;
  }
  // Sessão do orçamento aceito: serviço e tatuador fixos, o funil só escolhe data e horário.
  const quoteBooking = isQuoteBooking(state);
  const services = withQuoteService(servicesRaw, state);

  // Dúvidas rápidas: valores e lista de serviços.
  // (Evita iniciar o funil de agendamento só para responder preço.)
  if (!quoteBooking && services.length && (detectPriceInquiry(text) || detectWantsServicesList(text))) {
    const handled = await handleServicePricing({ state, services, text, logOutgoing, companyId });
    if (handled) return handled;
  }

  if (!state.data.multiService && !state.data.serviceKey && services.length) {
    const handled = await handleServiceSelection({ text, services, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }
  const pinnedPro = quoteBooking ? { key: state.data.professionalKey, label: state.data.professionalLabel } : null;
  const { selectedService, availableProfessionals } = applyMessageToState({
    state,
    text,
    services: quoteBooking ? services.filter((s) => s.id === state.data.serviceKey) : services,
    professionals: pinnedPro ? professionals.filter((p) => p.id === pinnedPro.key) : professionals,
  });
  if (pinnedPro) {
    // Trocar a data limpa o profissional; no orçamento ele é sempre o tatuador escolhido pelo dono.
    state.data.professionalKey = pinnedPro.key;
    state.data.professionalLabel = pinnedPro.label;
  }

  if (selectedService && state.data.anyProfessional && state.data.date && state.data.time && !state.data.professionalKey) {
    const handled = await handleAnyProfessionalSlot({ state, availableProfessionals, companyId, selectedService, services });
    if (handled) return handled;
  }

  if (!state.data.startsAt && state.data.date && state.data.time && state.data.professionalKey) {
    const [day, month, year] = state.data.date.split('/').map((v) => Number(v));
    const [hour, minute] = state.data.time.split(':').map((v) => Number(v));
    if (Number.isFinite(day) && Number.isFinite(month) && Number.isFinite(year) && Number.isFinite(hour) && Number.isFinite(minute)) {
      const dt = makeDateInAppTimeZone({ year, month, day, hour, minute, second: 0 });
      state.data.startsAt = dt.toISOString();
    }
  }

  // "Não" no "Confirma?" vem antes de pedir nome/cadastro; senão cliente novo nunca consegue recusar.
  if (state.step === 'confirming' && detectNo(text)) {
    const handled = await handleConfirming({ state, text, existingCustomer, companyId, phone, logOutgoing, company, templates });
    if (handled) return handled;
  }

  {
    const handled = await maybeAskCustomerPhone({ state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (state.data.startsAt && !state.data.customerName && existingCustomer?.name) {
    state.data.customerName = existingCustomer.name;
    state.data.awaitingField = 'confirm_name';
    const reply = `Agendamento para ${state.data.customerName}?`;
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  }

  if (state.data.startsAt && !existingCustomer && !state.data.customerName) {
    state.data.awaitingField = 'name';
    const reply = 'Para criar seu acesso, me informe seu nome completo.';
    await saveState(companyId, phone, state);
    logOutgoing(companyId, reply, 'agent');
    return { handled: true, companyId, reply };
  }

  if (state.step === 'confirming') {
    const handled = await handleConfirming({ state, text, existingCustomer, companyId, phone, logOutgoing, company, templates });
    if (handled) return handled;
  }

  if (!state.data.serviceKey && services.length) {
    const handled = await handleListServices({ services, state, companyId, phone, logOutgoing, text });
    if (handled) return handled;
  }

  if (selectedService && detectChangeDate(text)) {
    const handled = await handleChangeDate({ state, selectedService, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  // NOVO FUNIL: Data → Profissional → Horário
  if (selectedService && !state.data.date) {
    const handled = await handleAskDate({ selectedService, state, companyId, phone, logOutgoing });
    if (handled) return handled;
  }

  if (selectedService && state.data.date && detectChangeProfessional(text)) {
    state.data.professionalKey = null;
    state.data.professionalLabel = null;
    state.data.anyProfessional = false;
    state.data.time = null;
    state.data.startsAt = null;
  }

  if (selectedService && state.data.date && !state.data.professionalKey) {
    const handled = await handleProfessionalPick({ text, state, companyId, selectedService, availableProfessionals, professionals, services, phone, logOutgoing });
    if (handled) return handled;
  }

  if (selectedService && state.data.date && state.data.professionalKey && detectChangeTime(text)) {
    state.data.time = null;
    state.data.startsAt = null;
  }

  if (selectedService && state.data.date && state.data.professionalKey && !state.data.time) {
    const handled = await handleTimePick({ state, professionals, availableProfessionals, companyId, selectedService, services, phone, logOutgoing });
    if (handled) return handled;
  }

  const missingPrompt = buildMissingFieldsPrompt(state);
  if (missingPrompt) {
    state.step = 'collecting';
    state.lastUpdatedAt = new Date().toISOString();
    await saveState(companyId, phone, state);
    logOutgoing(companyId, missingPrompt, 'agent');
    return { handled: true, companyId, reply: missingPrompt };
  }

  state.step = 'confirming';
  state.lastUpdatedAt = new Date().toISOString();
  await saveState(companyId, phone, state);
  const reply = buildConfirmationPrompt(state);
  logOutgoing(companyId, reply, 'agent');
  return { handled: true, companyId, reply };
}
