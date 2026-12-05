// Registra os tratadores pós-envio de cada `kind` da fila.
// Importado pelo scheduler antes do worker começar, para que nenhum resultado fique sem tratador.
import { prisma } from '../../infra/prisma';
import { registerOutboxHandler, registerOutboxPrecheck, type OutboxRow, type OutboxStatus } from './whatsappOutbox.service';
import { markBatchSent } from '../agenda-notifications/agendaBookingConfirmations.service.sendAgendaBookingConfirmations2';
import { applyBookingConfirmationOutboxResult, hasActiveBookingByPhone } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { applyReminderOutboxResult } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service';
import { applyReviewLinkOutboxResult } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp.part3';
import { applyWaitlistOfferOutboxResult } from '../agenda-waitlist/agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist.part2';
import { getWaitlistMetaRoot } from '../agenda-waitlist/agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist';
import { applyMarketingOutboxStatus } from '../avaliacao-marketing/avaliacaoMarketing.outbox';

registerOutboxHandler('booking_confirmation', applyBookingConfirmationOutboxResult);

registerOutboxHandler('booking_confirmation_batch', async (msg) => {
  if (msg.status !== 'SENT') return;
  const bookingIds = (msg.metadata as any)?.bookingIds;
  if (Array.isArray(bookingIds)) await markBatchSent({ bookingIds: bookingIds.map(String), channel: 'whatsapp' });
});

registerOutboxHandler('reminder', applyReminderOutboxResult);
registerOutboxHandler('review_link', applyReviewLinkOutboxResult);
registerOutboxHandler('waitlist_offer', applyWaitlistOfferOutboxResult);

registerOutboxHandler('marketing', async (msg, r) => {
  const sendId = String((msg.metadata as any)?.sendId || '');
  if (!sendId) return;
  await applyMarketingOutboxStatus(sendId, msg.status as OutboxStatus, msg.lastError || r?.reason || null, msg.sentAt);
});

// Checagens antes de enviar: a mensagem esperou na fila e pode ter perdido o sentido.
async function anyBookingActive(ids: unknown): Promise<boolean> {
  const list = (Array.isArray(ids) ? ids : [ids]).map((x) => String(x || '')).filter(Boolean);
  if (!list.length) return true; // sem vínculo com agendamento: nada a checar
  const active = await prisma.agendaTotemBooking.count({ where: { id: { in: list }, status: { notIn: ['CANCELLED', 'CANCELED'] } } });
  return active > 0;
}
const bookingStillActive = (msg: OutboxRow) => anyBookingActive((msg.metadata as any)?.bookingId);

registerOutboxPrecheck('booking_confirmation', bookingStillActive);
registerOutboxPrecheck('reminder', bookingStillActive);
registerOutboxPrecheck('review_link', bookingStillActive);
registerOutboxPrecheck('booking_confirmation_batch', (msg) => anyBookingActive((msg.metadata as any)?.bookingIds));

// Lembrete de retorno: cliente que agendou enquanto a mensagem esperava não recebe.
registerOutboxPrecheck('inactive_no_booking', async (msg) => !(await hasActiveBookingByPhone(msg.companyId, msg.toPhone)));

// Oferta da lista de espera só sai se ainda for a oferta atual da entrada.
registerOutboxPrecheck('waitlist_offer', async (msg) => {
  const entryId = String((msg.metadata as any)?.entryId || '');
  if (!entryId) return true;
  const entry = await prisma.agendaWaitlistEntry.findUnique({ where: { id: entryId }, select: { status: true, metadata: true } });
  if (!entry || entry.status !== 'OFFERED' || !msg.dedupeKey) return false;
  return getWaitlistMetaRoot(entry.metadata).whatsapp?.waitlistOfferDedupeKey === msg.dedupeKey;
});
