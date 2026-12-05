import { prisma } from '../../infra/prisma';
import { AgendaWhatsAppTemplatesConfig } from './agendaWhatsAppTemplates.service.types';
import { STUDIO_AGENDA_WHATSAPP_TEMPLATES } from './agendaWhatsAppTemplates.service.sTUDIO_AGENDA_WHATSAPP_TEMPLATES';
import { AGENDA_WHATSAPP_TEMPLATES_SETTING_KEY, DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY, DEFAULT_AGENDA_WHATSAPP_TEMPLATES, LEGACY_DEFAULT_BOOKING_CONFIRMATION_TEMPLATE, LEGACY_DEFAULT_BOOKING_REMINDER_TEMPLATE, LEGACY_DEFAULT_COUPON_AFTER_REVIEW_TEMPLATE, LEGACY_DEFAULT_INITIAL_MESSAGE_AGENT_TEMPLATE, LEGACY_DEFAULT_INITIAL_MESSAGE_TEMPLATE, LEGACY_DEFAULT_REVIEW_LINK_TEMPLATE, LEGACY_DEFAULT_WAITLIST_OFFER_NO_REPLY_TEMPLATE, LEGACY_DEFAULT_WAITLIST_OFFER_TEMPLATE, asStringOrDefault } from './agendaWhatsAppTemplates.service.shared';
export { AGENDA_WHATSAPP_TEMPLATES_SETTING_KEY, DEFAULT_AGENDA_WHATSAPP_TEMPLATES, DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY } from './agendaWhatsAppTemplates.service.shared';
export { STUDIO_AGENDA_WHATSAPP_TEMPLATES } from './agendaWhatsAppTemplates.service.sTUDIO_AGENDA_WHATSAPP_TEMPLATES';
export type { AgendaWhatsAppTemplatesConfig } from './agendaWhatsAppTemplates.service.types';

export function normalizeAgendaWhatsAppTemplates(
  raw: any,
  defaults: typeof DEFAULT_AGENDA_WHATSAPP_TEMPLATES = DEFAULT_AGENDA_WHATSAPP_TEMPLATES
): AgendaWhatsAppTemplatesConfig {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const templates = v.templates && typeof v.templates === 'object' && !Array.isArray(v.templates) ? v.templates : {};
  const enabledByKeyRaw =
    v.autoMessagesEnabledByKey && typeof v.autoMessagesEnabledByKey === 'object' && !Array.isArray(v.autoMessagesEnabledByKey)
      ? v.autoMessagesEnabledByKey
      : {};

  const autoMessagesEnabled = v.autoMessagesEnabled === false ? false : true;
  const autoMessagesEnabledByKey = {
    ...DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY,
    couponAfterReview:
      typeof (enabledByKeyRaw as any).couponAfterReview === 'boolean'
        ? Boolean((enabledByKeyRaw as any).couponAfterReview)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.couponAfterReview,
    reviewLink:
      typeof (enabledByKeyRaw as any).reviewLink === 'boolean'
        ? Boolean((enabledByKeyRaw as any).reviewLink)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.reviewLink,
    bookingConfirmation:
      typeof (enabledByKeyRaw as any).bookingConfirmation === 'boolean'
        ? Boolean((enabledByKeyRaw as any).bookingConfirmation)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.bookingConfirmation,
    bookingReminder:
      typeof (enabledByKeyRaw as any).bookingReminder === 'boolean'
        ? Boolean((enabledByKeyRaw as any).bookingReminder)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.bookingReminder,
    inactiveNoBooking:
      typeof (enabledByKeyRaw as any).inactiveNoBooking === 'boolean'
        ? Boolean((enabledByKeyRaw as any).inactiveNoBooking)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.inactiveNoBooking,
    waitlistAutoReturnOffer:
      typeof (enabledByKeyRaw as any).waitlistAutoReturnOffer === 'boolean'
        ? Boolean((enabledByKeyRaw as any).waitlistAutoReturnOffer)
        : DEFAULT_AGENDA_WHATSAPP_AUTO_MESSAGES_ENABLED_BY_KEY.waitlistAutoReturnOffer,
  };

  const bookingConfirmationCandidate = asStringOrDefault(
    templates.bookingConfirmation,
    defaults.bookingConfirmation
  );
  const bookingConfirmationNormalized =
    String(bookingConfirmationCandidate || '').trim() === String(LEGACY_DEFAULT_BOOKING_CONFIRMATION_TEMPLATE).trim()
      ? defaults.bookingConfirmation
      : bookingConfirmationCandidate;

  const bookingConfirmationBatchNormalized = asStringOrDefault(
    (templates as any).bookingConfirmationBatch,
    (defaults as any).bookingConfirmationBatch || bookingConfirmationNormalized
  );

  const couponAfterReviewCandidate = asStringOrDefault(
    templates.couponAfterReview,
    defaults.couponAfterReview
  );
  const couponAfterReviewNormalized =
    String(couponAfterReviewCandidate || '').trim() === String(LEGACY_DEFAULT_COUPON_AFTER_REVIEW_TEMPLATE).trim()
      ? defaults.couponAfterReview
      : couponAfterReviewCandidate;

  const reviewLinkCandidate = asStringOrDefault(templates.reviewLink, defaults.reviewLink);
  const reviewLinkNormalized =
    String(reviewLinkCandidate || '').trim() === String(LEGACY_DEFAULT_REVIEW_LINK_TEMPLATE).trim()
      ? defaults.reviewLink
      : reviewLinkCandidate;

  const bookingReminderCandidate = asStringOrDefault(
    templates.bookingReminder,
    defaults.bookingReminder
  );
  const bookingReminderNormalized =
    String(bookingReminderCandidate || '').trim() === String(LEGACY_DEFAULT_BOOKING_REMINDER_TEMPLATE).trim()
      ? defaults.bookingReminder
      : bookingReminderCandidate;

  const waitlistOfferCandidate = asStringOrDefault(templates.waitlistOffer, defaults.waitlistOffer);
  const waitlistOfferNormalized =
    String(waitlistOfferCandidate || '').trim() === String(LEGACY_DEFAULT_WAITLIST_OFFER_TEMPLATE).trim()
      ? defaults.waitlistOffer
      : waitlistOfferCandidate;

  const waitlistOfferNoReplyCandidate = asStringOrDefault(
    templates.waitlistOfferNoReply,
    defaults.waitlistOfferNoReply
  );
  const waitlistOfferNoReplyNormalized =
    String(waitlistOfferNoReplyCandidate || '').trim() === String(LEGACY_DEFAULT_WAITLIST_OFFER_NO_REPLY_TEMPLATE).trim()
      ? defaults.waitlistOfferNoReply
      : waitlistOfferNoReplyCandidate;

  const inactiveNoBookingNormalized = asStringOrDefault(
    (templates as any).inactiveNoBooking,
    (defaults as any).inactiveNoBooking
  );

  const initialMessageCandidate = asStringOrDefault(templates.initialMessage, defaults.initialMessage);
  const initialMessageNormalized =
    String(initialMessageCandidate || '').trim() === String(LEGACY_DEFAULT_INITIAL_MESSAGE_TEMPLATE).trim()
      ? defaults.initialMessage
      : initialMessageCandidate;

  const initialMessageAgentCandidate = asStringOrDefault(
    templates.initialMessageAgent ?? templates.initialMessage,
    defaults.initialMessageAgent
  );
  const initialMessageAgentNormalized =
    String(initialMessageAgentCandidate || '').trim() === String(LEGACY_DEFAULT_INITIAL_MESSAGE_AGENT_TEMPLATE).trim() ||
    String(initialMessageAgentCandidate || '').trim() === String(LEGACY_DEFAULT_INITIAL_MESSAGE_TEMPLATE).trim()
      ? defaults.initialMessageAgent
      : initialMessageAgentCandidate;

  const botFollowUp15mNormalized = asStringOrDefault(
    (templates as any).botFollowUp15m,
    (defaults as any).botFollowUp15m
  );

  return {
    templates: {
      couponAfterReview: couponAfterReviewNormalized,
      reviewLink: reviewLinkNormalized,
      bookingConfirmation: bookingConfirmationNormalized,
      bookingConfirmationBatch: bookingConfirmationBatchNormalized,
      bookingReminder: bookingReminderNormalized,
      initialMessage: initialMessageNormalized,
      initialMessageBot: asStringOrDefault(
        templates.initialMessageBot ?? templates.initialMessage,
        defaults.initialMessageBot
      ),
      initialMessageAgent: initialMessageAgentNormalized,

      botFollowUp15m: botFollowUp15mNormalized,

      waitlistOffer: waitlistOfferNormalized,
      waitlistOfferNoReply: waitlistOfferNoReplyNormalized,
      inactiveNoBooking: inactiveNoBookingNormalized,
      waitlistAutoReturnOffer: asStringOrDefault((templates as any).waitlistAutoReturnOffer, (defaults as any).waitlistAutoReturnOffer),
    },
    bookingReminderMinutesBefore:
      v.bookingReminderMinutesBefore == null || !Number.isFinite(Number(v.bookingReminderMinutesBefore))
        ? 60
        : Math.max(1, Math.round(Number(v.bookingReminderMinutesBefore))),

    inactiveNoBookingDays:
      v.inactiveNoBookingDays == null || !Number.isFinite(Number(v.inactiveNoBookingDays))
        ? 15
        : Math.max(1, Math.round(Number(v.inactiveNoBookingDays))),
    inactiveNoBookingMode: v.inactiveNoBookingMode === 'history' ? 'history' : 'fixed',
    waitlistAutoReturnMax:
      v.waitlistAutoReturnMax == null || !Number.isFinite(Number(v.waitlistAutoReturnMax))
        ? 3
        : Math.min(10, Math.max(1, Math.round(Number(v.waitlistAutoReturnMax)))),

    waitlistOfferTtlMinutes:
      v.waitlistOfferTtlMinutes == null || !Number.isFinite(Number(v.waitlistOfferTtlMinutes))
        ? 15
        : Math.max(1, Math.round(Number(v.waitlistOfferTtlMinutes))),

    autoMessagesEnabled,
    autoMessagesEnabledByKey,
  };
}

export async function getAgendaWhatsAppTemplates(companyId: string): Promise<AgendaWhatsAppTemplatesConfig> {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { segment: true } });
  const segment = String(company?.segment || '').trim().toLowerCase();
  const defaults = segment === 'studio' ? ({ ...DEFAULT_AGENDA_WHATSAPP_TEMPLATES, ...STUDIO_AGENDA_WHATSAPP_TEMPLATES } as any) : DEFAULT_AGENDA_WHATSAPP_TEMPLATES;

  const row = await prisma.companySetting.findUnique({
    where: {
      companyId_settingKey: { companyId, settingKey: AGENDA_WHATSAPP_TEMPLATES_SETTING_KEY },
    },
    select: { configValue: true },
  });

  const normalized = normalizeAgendaWhatsAppTemplates(row?.configValue, defaults);

  // Upgrade path for Studio: if company had generic defaults saved, replace with Studio defaults.
  if (segment === 'studio') {
    const d = defaults as typeof DEFAULT_AGENDA_WHATSAPP_TEMPLATES & typeof STUDIO_AGENDA_WHATSAPP_TEMPLATES;
    const t = normalized.templates;
    const upgraded = {
      ...t,
      couponAfterReview: String(t.couponAfterReview || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.couponAfterReview).trim() ? d.couponAfterReview : t.couponAfterReview,
      reviewLink: String(t.reviewLink || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.reviewLink).trim() ? d.reviewLink : t.reviewLink,
      bookingConfirmation:
        String(t.bookingConfirmation || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.bookingConfirmation).trim() ? d.bookingConfirmation : t.bookingConfirmation,
      bookingConfirmationBatch:
        String((t as any).bookingConfirmationBatch || '').trim() === String((DEFAULT_AGENDA_WHATSAPP_TEMPLATES as any).bookingConfirmationBatch || '').trim()
          ? (d as any).bookingConfirmationBatch
          : (t as any).bookingConfirmationBatch,
      bookingReminder:
        String(t.bookingReminder || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.bookingReminder).trim() ? d.bookingReminder : t.bookingReminder,
      botFollowUp15m:
        String(t.botFollowUp15m || '').trim() === String((DEFAULT_AGENDA_WHATSAPP_TEMPLATES as any).botFollowUp15m || '').trim() ? d.botFollowUp15m : t.botFollowUp15m,
      waitlistOffer: String(t.waitlistOffer || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.waitlistOffer).trim() ? d.waitlistOffer : t.waitlistOffer,
      waitlistOfferNoReply:
        String(t.waitlistOfferNoReply || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.waitlistOfferNoReply).trim() ? d.waitlistOfferNoReply : t.waitlistOfferNoReply,
      inactiveNoBooking:
        String((t as any).inactiveNoBooking || '').trim() === String((DEFAULT_AGENDA_WHATSAPP_TEMPLATES as any).inactiveNoBooking || '').trim()
          ? (d as any).inactiveNoBooking
          : (t as any).inactiveNoBooking,

      initialMessage:
        String(t.initialMessage || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.initialMessage).trim() ? d.initialMessage : t.initialMessage,
      initialMessageBot:
        String(t.initialMessageBot || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.initialMessageBot).trim() ? d.initialMessageBot : t.initialMessageBot,
      initialMessageAgent:
        String(t.initialMessageAgent || '').trim() === String(DEFAULT_AGENDA_WHATSAPP_TEMPLATES.initialMessageAgent).trim() ? d.initialMessageAgent : t.initialMessageAgent,
    };
    return { ...normalized, templates: upgraded };
  }

  return normalized;
}
