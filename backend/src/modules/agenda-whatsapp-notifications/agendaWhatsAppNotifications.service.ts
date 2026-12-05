import { sendBookingConfirmationWhatsApp, runAgendaWhatsAppRemindersTick } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service';

// Serviço “guarda-chuva” para notificações WhatsApp relacionadas à Agenda.
// Objetivo: centralizar regras de negócio (confirmação, lembrete, pós-atendimento etc)
// sem misturar com bot/agent e sem acoplar com telas.
//
// Por enquanto, ele delega para a implementação existente em agenda-whatsapp-automation.
// Nas próximas evoluções, podemos mover tudo para cá e manter o antigo só como reexport.

export { sendBookingConfirmationWhatsApp, runAgendaWhatsAppRemindersTick };

export async function runAgendaWhatsAppNotificationsTick(): Promise<void> {
  return runAgendaWhatsAppRemindersTick();
}
