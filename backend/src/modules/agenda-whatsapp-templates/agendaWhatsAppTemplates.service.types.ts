

export type AgendaWhatsAppTemplatesConfig = {
  templates: {
    couponAfterReview: string;
    reviewLink: string;
    bookingConfirmation: string;
    bookingConfirmationBatch: string;
    bookingReminder: string;
    initialMessage: string;
    initialMessageBot: string;
    initialMessageAgent: string;

    botFollowUp15m: string;

    waitlistOffer: string;
    waitlistOfferNoReply: string;
    inactiveNoBooking: string;
    waitlistAutoReturnOffer: string;
  };
  bookingReminderMinutesBefore: number;

  inactiveNoBookingDays: number;

  // 'fixed': mesmo prazo para todos; 'history': intervalo de cada cliente pelos atendimentos
  // (inactiveNoBookingDays vale para quem tem menos de 3 visitas).
  inactiveNoBookingMode: 'fixed' | 'history';

  // Horário desmarcado sem lista de espera: oferecer a até N clientes "na época" de voltar.
  waitlistAutoReturnMax: number;

  // Tempo (em minutos) para o cliente responder uma oferta de vaga (waitlist).
  // Após esse tempo, a vaga é ofertada para outra pessoa.
  waitlistOfferTtlMinutes: number;

  // Permite ativar/desativar templates específicos de auto-mensagens.
  // Ex.: desabilitar solicitação de avaliação.
  autoMessagesEnabled?: boolean;
  autoMessagesEnabledByKey?: {
    couponAfterReview?: boolean;
    reviewLink?: boolean;
    bookingConfirmation?: boolean;
    bookingReminder?: boolean;
    inactiveNoBooking?: boolean;
    waitlistAutoReturnOffer?: boolean;
  };
};
