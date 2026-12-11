

export type AgendaWhatsAppIncomingMessage = {
  phone: string;
  text: string;
  companyId?: string | null;
};
export type AgendaWhatsAppAgentResult = {
  handled: boolean;
  reply?: string;
  reason?: string;
  companyId?: string;
  handoffActive?: boolean;
  handoffEntered?: boolean;
  handoffExpired?: boolean;
};
export type AgendaWhatsAppConversationState = {
  step: 'collecting' | 'confirming' | 'waiting_payment' | 'handoff';
  data: {
    serviceKey?: string | null;
    serviceLabel?: string | null;
    professionalKey?: string | null;
    professionalLabel?: string | null;
    anyProfessional?: boolean | null;
    unit?: string | null;
    customerName?: string | null;
    customerPassword?: string | null;
    /** WhatsApp informado por cliente do Instagram (usado no agendamento). */
    customerPhone?: string | null;
    awaitingField?:
      | 'name'
      | 'password'
      | 'confirm_name'
      | 'reminder_action'
      | 'waitlist_offer'
      | 'existing_booking_choice'
      | 'existing_booking_pick'
      | 'existing_booking_action'
      | 'existing_booking_confirm_cancel'
      | 'multi_service_same_day'
      | 'multi_service_date'
      | 'multi_service_pick'
      | 'multi_service_attendee_names'
      | 'quote_kind'
      | 'customer_phone'
      | null;

    /** Orçamento: cliente escolheu flash (catálogo) na pergunta inicial. */
    quoteKind?: 'flash' | null;
    /** Orçamento aceito sendo agendado (1ª sessão). */
    quoteId?: string | null;
    /** Duração da sessão do orçamento sendo agendada. */
    quoteSessionMinutes?: number | null;

    waitlistOfferEntryId?: string | null;
    waitlistOfferExpiresAt?: string | null;
    date?: string | null;
    time?: string | null;
    startsAt?: string | null;

    activeBookingIds?: string[] | null;
    selectedBookingId?: string | null;
    pendingAction?: 'cancel' | 'reschedule' | null;
    rescheduleFromBookingId?: string | null;

    lastOutboundAt?: string | null;
    lastOutboundText?: string | null;

    // Quando em handoff, o bot fica silencioso até expirar.
    // A expiração é renovada a cada mensagem do cliente (30min após a última mensagem).
    handoffPausedUntil?: string | null;
    handoffNotifiedAt?: string | null;
    handoffAdminNotifiedAt?: string | null;

    multiService?:
      | {
          items: Array<{ serviceKey: string; serviceLabel: string; durationMinutes: number }>;
          sameDay: boolean | null;
          date: string | null; // DD/MM/YYYY
          attendees: Array<{ name: string | null }>;
          picks: Array<{
            serviceKey: string;
            serviceLabel: string;
            durationMinutes: number;
            date: string; // DD/MM/YYYY
            professionalKey: string | null;
            professionalLabel: string | null;
            time: string; // HH:mm
            startsAt: string; // ISO
            customerName: string | null;
          }>;
          currentIndex: number;
        }
      | null;
  };
  lastUpdatedAt: string;
};
export type AgendaServiceItem = {
  id: string;
  name: string;
  durationMinutes?: number;
  price?: number;
  enabledProfessionalIds?: string[];
};
export type AgendaProfessionalItem = {
  id: string;
  name: string;
  services?: string[];
  workingHours?: Array<{ weekday: number; start: string; end: string }>;
};
export type AgendaBlock = {
  id: string;
  startsAt: string;
  endsAt: string;
  professionalKey: string | null;
};
export type ActiveBookingRow = {
  id: string;
  startsAt: Date;
  serviceKey: string | null;
  professionalKey: string | null;
  customerName: string | null;
  status: string;
};
export type PromptIntent = 'book' | 'reschedule' | 'cancel' | 'manage_existing' | 'reminder' | 'unavailability';
export type CustomerByPhone = {
  id: string;
  name: string;
  phone: string | null;
  phoneNorm: string | null;
  email: string | null;
};
