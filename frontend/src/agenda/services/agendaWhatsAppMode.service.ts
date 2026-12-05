import { apiCall } from '@/utils/api';

export type AgendaWhatsAppMode = 'bot' | 'agent';

export async function getAgendaWhatsAppMode() {
  return apiCall<{ success: boolean; mode: AgendaWhatsAppMode }>({
    endpoint: `/agenda/whatsapp/mode`,
    method: 'GET',
  });
}

export async function setAgendaWhatsAppMode(mode: AgendaWhatsAppMode) {
  return apiCall<{ success: boolean; mode: AgendaWhatsAppMode }>({
    endpoint: `/agenda/whatsapp/mode`,
    method: 'PUT',
    data: { mode },
  });
}
