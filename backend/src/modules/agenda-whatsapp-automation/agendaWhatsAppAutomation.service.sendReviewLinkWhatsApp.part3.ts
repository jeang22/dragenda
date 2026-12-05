import { prisma } from '../../infra/prisma';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import type { WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { enqueueWhatsAppMessage, type OutboxRow } from '../whatsapp-outbox/whatsappOutbox.service';
import { buildBookingVars, getWhatsappMeta } from './agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { getActiveAgendaReviewCampaignId, getAgendaProfessionalsMap, getAgendaServicesMap, getReviewLink, isAutoTemplateEnabled, randomInviteToken } from './agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp';

export async function sendReviewLinkWhatsApp(companyId: string, bookingId: string): Promise<{ sent: boolean; reason?: string }> {
  const booking = await prisma.agendaTotemBooking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      companyId: true,
      phone: true,
      customerName: true,
      startsAt: true,
      serviceKey: true,
      metadata: true,
    },
  });

  if (!booking || booking.companyId !== companyId) return { sent: false, reason: 'booking_not_found' };
  if (!booking.phone) return { sent: false, reason: 'missing_phone' };

  const { whatsapp } = getWhatsappMeta((booking as any).metadata);
  if (whatsapp?.reviewLinkSentAt) return { sent: false, reason: 'already_sent' };
  if (whatsapp?.reviewLinkQueuedAt) return { sent: false, reason: 'already_queued' };

  const now = new Date();
  const lastAttemptAt = whatsapp?.reviewLinkLastAttemptAt ? new Date(whatsapp.reviewLinkLastAttemptAt) : null;
  if (lastAttemptAt && now.getTime() - lastAttemptAt.getTime() < 2 * 60 * 1000) {
    return { sent: false, reason: 'recent_attempt' };
  }

  const cfgP = getAgendaWhatsAppTemplates(companyId);
  const serviceNameByKeyP = getAgendaServicesMap(companyId);
  const professionalNameByKeyP = getAgendaProfessionalsMap(companyId);
  const companyDisplayNameP = getAgendaCompanyDisplayName(companyId);
  const campaignId = await getActiveAgendaReviewCampaignId(companyId);

  // Create a one-time invite token tied to this booking/phone.
  const inviteToken = randomInviteToken();
  let inviteTokenForLink: string | null = inviteToken;
  try {
    await (prisma as any).agendaReviewInvite.create({
      data: {
        companyId,
        token: inviteToken,
        bookingId,
        phone: booking.phone,
        campaignId,
        metadata: {
          source: 'whatsapp',
          createdBy: 'agendaWhatsAppAutomation',
        },
      },
      select: { id: true },
    });
  } catch {
    // Best-effort. If the table doesn't exist yet in some envs,
    // we still send a non-tokenized link.
    inviteTokenForLink = null;
  }

  const linkP = getReviewLink(companyId, { bookingId, campaignId, inviteToken: inviteTokenForLink });
  const [cfg, serviceNameByKey, professionalNameByKey, link_avaliacao, companyDisplayName] = await Promise.all([
    cfgP,
    serviceNameByKeyP,
    professionalNameByKeyP,
    linkP,
    companyDisplayNameP,
  ]);

  if (!isAutoTemplateEnabled(cfg, 'reviewLink')) {
    return { sent: false, reason: 'template_disabled' };
  }

  if (!link_avaliacao) {
    return { sent: false, reason: 'missing_review_link' };
  }

  const vars = await buildBookingVars(companyId, companyDisplayName, booking as any, serviceNameByKey, professionalNameByKey);
  const text = renderWhatsAppTemplate(cfg.templates.reviewLink, { ...vars, link_avaliacao });

  // Vai pela fila; reviewLinkSentAt é gravado por applyReviewLinkOutboxResult quando sair.
  const q = await enqueueWhatsAppMessage({
    companyId,
    to: booking.phone,
    text,
    priority: 1,
    kind: 'review_link',
    dedupeKey: `review:${booking.id}`,
    metadata: { bookingId: booking.id },
  });
  const meta = getWhatsappMeta((booking as any).metadata);
  await prisma.agendaTotemBooking.update({
    where: { id: booking.id },
    data: {
      metadata: { ...meta.root, whatsapp: { ...meta.whatsapp, reviewLinkQueuedAt: new Date().toISOString(), reviewLinkOutboxId: q.id } } as any,
    },
  });
  const queued = q.status === 'PENDING' || q.status === 'SENDING' || q.status === 'SENT';
  return queued ? { sent: true } : { sent: false, reason: q.reason || q.status.toLowerCase() };
}

/** Tratador da fila para 'review_link': grava o resultado no metadata do agendamento. */
export async function applyReviewLinkOutboxResult(msg: OutboxRow, r: WhatsAppDispatchResult | null): Promise<void> {
  const bookingId = String((msg.metadata as any)?.bookingId || '');
  if (!bookingId) return;
  const booking = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
  if (!booking) return;
  const meta = getWhatsappMeta(booking.metadata);
  const sent = msg.status === 'SENT';
  const whatsapp: Record<string, unknown> = {
    ...meta.whatsapp,
    reviewLinkAttempts: Number(meta.whatsapp?.reviewLinkAttempts || 0) + 1,
    reviewLinkLastAttemptAt: new Date().toISOString(),
    reviewLinkLastProvider: r?.provider,
    reviewLinkLastMessageId: r?.messageId,
    reviewLinkLastReason: sent ? undefined : msg.lastError || r?.reason || 'send_failed',
  };
  if (sent) whatsapp.reviewLinkSentAt = (msg.sentAt ?? new Date()).toISOString();
  await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { metadata: { ...meta.root, whatsapp } as any } });
}
