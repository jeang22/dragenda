import { apiCall } from '@/utils/api';

export type AgendaWhatsAppTemplates = {
  templates: {
    couponAfterReview: string;
    reviewLink: string;
    bookingConfirmation: string;
    bookingConfirmationBatch?: string;
    bookingReminder: string;
    initialMessage: string;
    initialMessageBot?: string;
    initialMessageAgent?: string;

    botFollowUp15m?: string;

    waitlistOffer?: string;
    waitlistOfferNoReply?: string;
    inactiveNoBooking?: string;
    waitlistAutoReturnOffer?: string;
  };
  bookingReminderMinutesBefore: number;
  inactiveNoBookingDays?: number;
  inactiveNoBookingMode?: 'fixed' | 'history';
  waitlistAutoReturnMax?: number;

  waitlistOfferTtlMinutes?: number;

  // Compat: UI nova usa offsets múltiplos e toggles por chave
  bookingReminderOffsetsMinutes?: number[];
  autoMessagesEnabled?: boolean;
  autoMessagesEnabledByKey?: {
    couponAfterReview?: boolean;
    reviewLink?: boolean;
    bookingConfirmation?: boolean;
    bookingReminder?: boolean;
    inactiveNoBooking?: boolean;
    waitlistAutoReturnOffer?: boolean;
    initialMessageBot?: boolean;
    initialMessageAgent?: boolean;
  };
};

export async function getAgendaWhatsAppTemplates() {
  return apiCall<{ success: boolean } & AgendaWhatsAppTemplates>({
    endpoint: `/agenda/whatsapp/templates`,
    method: 'GET',
  });
}

export async function saveAgendaWhatsAppTemplates(payload: AgendaWhatsAppTemplates) {
  return apiCall<{ success: boolean } & AgendaWhatsAppTemplates>({
    endpoint: `/agenda/whatsapp/templates`,
    method: 'PUT',
    data: payload,
  });
}
