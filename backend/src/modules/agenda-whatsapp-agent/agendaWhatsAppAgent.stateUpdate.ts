import { findMatchInList, filterProfessionalsByService } from './agendaWhatsAppAgent.matching';
import { extractDateAndTime } from './agendaWhatsAppAgent.intents';

export function applyMessageToState({ state, text, services, professionals }: { state: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState; text: string; services: import("./agendaWhatsAppAgent.types").AgendaServiceItem[]; professionals: import("./agendaWhatsAppAgent.types").AgendaProfessionalItem[] }) {

  const prevServiceKey = state.data.serviceKey || null;
  const prevDate = state.data.date || null;
  const prevProfessionalKey = state.data.professionalKey || null;
  const prevTime = state.data.time || null;

  const serviceMatch = findMatchInList(text, services);
  if (serviceMatch) {
    state.data.serviceKey = serviceMatch.id;
    state.data.serviceLabel = serviceMatch.name;
  }

  if (prevServiceKey && state.data.serviceKey && prevServiceKey !== state.data.serviceKey) {
    state.data.professionalKey = null;
    state.data.professionalLabel = null;
    state.data.anyProfessional = false;
    state.data.date = null;
    state.data.time = null;
    state.data.startsAt = null;
  }

  const selectedService = services.find((s) => s.id === state.data.serviceKey) || (serviceMatch || null);
  const availableProfessionals = filterProfessionalsByService(selectedService, professionals);
  const professionalMatch = findMatchInList(text, availableProfessionals.length ? availableProfessionals : professionals);
  if (professionalMatch) {
    state.data.professionalKey = professionalMatch.id;
    state.data.professionalLabel = professionalMatch.name;
    state.data.anyProfessional = false;
  }

  const { date, time } = extractDateAndTime(text);
  if (date) {
    state.data.date = `${String(date.day).padStart(2, '0')}/${String(date.month).padStart(2, '0')}/${date.year}`;
  }
  if (time) {
    state.data.time = `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
  }

  if (prevDate && state.data.date && prevDate !== state.data.date) {
    state.data.professionalKey = null;
    state.data.professionalLabel = null;
    state.data.anyProfessional = false;
    state.data.time = null;
    state.data.startsAt = null;
  }

  if (prevProfessionalKey && state.data.professionalKey && prevProfessionalKey !== state.data.professionalKey) {
    state.data.time = null;
    state.data.startsAt = null;
  }

  if (prevTime && state.data.time && prevTime !== state.data.time) {
    state.data.startsAt = null;
  }

  return { selectedService, availableProfessionals };
}
