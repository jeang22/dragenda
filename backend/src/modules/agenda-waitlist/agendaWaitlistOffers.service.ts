import { prisma } from '../../infra/prisma';
import { getPartsInAppTimeZone } from '../../config/timezone';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { sendBookingConfirmationWhatsApp } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service';
import { appLogger } from '../../infra/logger';
import { DEFAULT_WAITLIST_OFFER_TTL_MINUTES, addSkippedOfferSlot, clearWaitlistOfferConversationState, extractDigitsFromJid, formatDateBrFromParts, formatTimeBrFromParts, getWaitlistMetaRoot, normalizePhoneDigits, parseTtlMinutes } from './agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist';
import { buildPhoneMatchCandidates, isExpiredByExpiresAt, isNo, isOfferExpired, isYes } from './agendaWaitlistOffers.service.shared';
export { runAgendaWaitlistOffersTick } from './agendaWaitlistOffers.service.runAgendaWaitlistOffersTick';
export { tryOfferFreedBookingSlotToWaitlist } from './agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist.part2';

export async function tryHandleWaitlistOfferReply(params: {
  companyId: string;
  fromPhone: string;
  text: string;
  entryIdHint?: string | null;
}): Promise<{ handled: boolean; reply?: string }> {
  const companyId = String(params.companyId || '').trim();
  const phone = normalizePhoneDigits(params.fromPhone);
  const text = String(params.text || '').trim();
  const entryIdHint = String(params.entryIdHint || '').trim();

  if (!companyId || !phone || !text) return { handled: false };

  const phoneCandidates = buildPhoneMatchCandidates(phone);
  if (phoneCandidates.length === 0) return { handled: false };

  appLogger.info('[agenda-waitlist] offer_reply:attempt', {
    companyId,
    fromPhone: String(params.fromPhone || ''),
    phone,
    phoneCandidates,
    text,
    entryIdHint: entryIdHint || undefined,
  });

  let matched: any | null = null;

  // If we have a hint (conversation state), try direct match first.
  if (entryIdHint) {
    try {
      const hinted = await prisma.agendaWaitlistEntry.findUnique({
        where: { id: entryIdHint },
        select: {
          id: true,
          companyId: true,
          customerId: true,
          serviceKey: true,
          professionalKey: true,
          phone: true,
          phoneNorm: true,
          metadata: true,
          updatedAt: true,
          status: true,
        },
      });

      if (hinted && String((hinted as any).companyId) === companyId) {
        const metaH = getWaitlistMetaRoot((hinted as any).metadata);
        const offerH = (metaH.root as any)?.offer || null;
        const offerCreatedAtIsoH = offerH?.createdAt ? String(offerH.createdAt) : null;
        const ttlMinutesH = parseTtlMinutes((offerH as any)?.ttlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES);
        const nowH = new Date();
        const expiredH =
          !offerCreatedAtIsoH ||
          isExpiredByExpiresAt((offerH as any)?.expiresAt, nowH) ||
          isOfferExpired(offerCreatedAtIsoH, nowH, ttlMinutesH) ||
          nowH.getTime() - new Date((hinted as any).updatedAt).getTime() > ttlMinutesH * 60_000;

        if (expiredH) {
          // Best-effort cleanup and answer.
          try {
            await prisma.agendaWaitlistEntry.update({
              where: { id: (hinted as any).id },
              data: {
                status: 'WAITING',
                metadata: {
                  ...metaH.root,
                  offer: {
                    ...(offerH || {}),
                    expiredAt: nowH.toISOString(),
                    createdAt: null,
                    expiresAt: null,
                  },
                  whatsapp: {
                    ...metaH.whatsapp,
                    waitlistOfferExpiredAt: nowH.toISOString(),
                  },
                } as any,
              },
              select: { id: true },
            });
          } catch {
            // ignore
          }

          try {
            await clearWaitlistOfferConversationState(companyId, phone);
          } catch {
            // ignore
          }

          return { handled: true, reply: 'Essa oferta expirou. Se aparecer outra vaga, eu te aviso. ✅' };
        }

        appLogger.info('[agenda-waitlist] offer_reply:matched_by_hint', {
          companyId,
          entryId: String((hinted as any).id),
          status: String((hinted as any).status),
          phone,
        });
        matched = hinted as any;
      }
    } catch {
      // ignore and fallback to phone matching
    }
  }

  // Primary behavior: match current OFFERED entry.
  // Defensive behavior: if status was accidentally reverted to WAITING (race/tick), still treat as a pending offer
  // as long as metadata.offer exists and is still active.
  // IMPORTANT: phone formats vary a lot (+55, without DDI, etc). We fetch recent entries and match in-memory.
  const nowForPick = new Date();
  const maxAgeMs = 12 * 60 * 60_000; // 12h safety window

  const recent = matched
    ? ([matched] as any[])
    : await prisma.agendaWaitlistEntry.findMany({
        where: {
          companyId,
          status: { in: ['OFFERED', 'WAITING'] },
          updatedAt: { gte: new Date(nowForPick.getTime() - maxAgeMs) },
        },
        orderBy: { updatedAt: 'desc' },
        take: 30,
        select: {
          id: true,
          customerId: true,
          serviceKey: true,
          professionalKey: true,
          phone: true,
          phoneNorm: true,
          metadata: true,
          updatedAt: true,
          status: true,
        },
      });

  const entry = matched
    ? matched
    : (recent as any[]).find((e) => {
    const meta = getWaitlistMetaRoot(e?.metadata);
    const offer = (meta.root as any)?.offer || null;
    const offerCreatedAtIso = offer?.createdAt ? String(offer.createdAt) : '';
    if (!offerCreatedAtIso) return false;

    const offerCreatedAt = offerCreatedAtIso ? new Date(offerCreatedAtIso) : null;
    const updatedAt = e?.updatedAt instanceof Date ? e.updatedAt : new Date(String(e?.updatedAt || ''));
    const isOfferCreatedAtValid = !!offerCreatedAt && Number.isFinite(offerCreatedAt.getTime());
    const isUpdatedAtValid = Number.isFinite(updatedAt.getTime());
    const isRecent =
      (isOfferCreatedAtValid && nowForPick.getTime() - offerCreatedAt.getTime() <= maxAgeMs) ||
      (isUpdatedAtValid && nowForPick.getTime() - updatedAt.getTime() <= maxAgeMs);
    if (!isRecent) return false;

    const storedCandidatesSet = new Set<string>();

    const storedDigits = normalizePhoneDigits(e?.phoneNorm || e?.phone);
    if (storedDigits) buildPhoneMatchCandidates(storedDigits).forEach((c) => storedCandidatesSet.add(c));

    const w = meta.whatsapp || {};
    const wToPhone = normalizePhoneDigits(w?.waitlistOfferLastToPhone || '');
    if (wToPhone) buildPhoneMatchCandidates(wToPhone).forEach((c) => storedCandidatesSet.add(c));

    const wJidDigits = normalizePhoneDigits(extractDigitsFromJid(w?.waitlistOfferLastJid || ''));
    if (wJidDigits) buildPhoneMatchCandidates(wJidDigits).forEach((c) => storedCandidatesSet.add(c));

    const storedCandidates = Array.from(storedCandidatesSet);
    if (!storedCandidates.length) return false;
    return storedCandidates.some((c) => phoneCandidates.includes(c));
  });

  if (!entry) {
    appLogger.info('[agenda-waitlist] offer_reply:no_match', {
      companyId,
      phone,
      phoneCandidates,
      recentCount: (recent as any[])?.length || 0,
    });
    return { handled: false };
  }

  appLogger.info('[agenda-waitlist] offer_reply:matched', {
    companyId,
    entryId: String((entry as any).id),
    status: String((entry as any).status),
    phone,
    storedPhone: String((entry as any).phone || ''),
    storedPhoneNorm: String((entry as any).phoneNorm || ''),
  });

  const meta = getWaitlistMetaRoot((entry as any).metadata);
  const offer = (meta.root as any)?.offer || null;
  const offerStartsAt = offer?.startsAt ? new Date(String(offer.startsAt)) : null;
  const offerProfessionalKey = offer?.professionalKey != null ? String(offer.professionalKey || '').trim() || null : null;
  const offerCreatedAtIso = offer?.createdAt ? String(offer.createdAt) : null;
  const ttlMinutes = parseTtlMinutes((offer as any)?.ttlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES);

  const now = new Date();
  const expired =
    isExpiredByExpiresAt((offer as any)?.expiresAt, now) ||
    isOfferExpired(offerCreatedAtIso, now, ttlMinutes) ||
    now.getTime() - new Date(entry.updatedAt).getTime() > ttlMinutes * 60_000;

  const isOfferSlotInPast = !!offerStartsAt && Number.isFinite(offerStartsAt.getTime()) && offerStartsAt.getTime() < now.getTime() - 60_000;

  if (expired || isOfferSlotInPast) {
    const nowIso = now.toISOString();
    const slotStartsAtIso = offer?.startsAt ? String(offer.startsAt).trim() : '';

    try {
      await prisma.agendaWaitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: 'WAITING',
          metadata: {
            ...meta.root,
            offer: {
              ...(offer || {}),
              expiredAt: nowIso,
              createdAt: null,
              expiresAt: null,
            },
            whatsapp: {
              ...meta.whatsapp,
              waitlistOfferExpiredAt: nowIso,
              ...(slotStartsAtIso
                ? { waitlistOfferSkippedSlotStartsAt: addSkippedOfferSlot(meta.whatsapp, slotStartsAtIso) }
                : {}),
            },
          } as any,
        },
        select: { id: true },
      });
    } catch {
      // ignore
    }

    try {
      await clearWaitlistOfferConversationState(companyId, phone);
    } catch {
      // ignore
    }

    return { handled: true, reply: `Essa oferta expirou. Se aparecer outra vaga, eu te aviso. ✅` };
  }

  // Still active, but user didn't reply yes/no: keep this flow and do not activate the AI attendant.
  if (!isYes(text) && !isNo(text)) {
    return {
      handled: true,
      reply: `Responda SIM para garantir a vaga ou NÃO para ignorar. (Você tem ${ttlMinutes} minutos para responder.)`,
    };
  }

  if (!offerStartsAt || Number.isNaN(offerStartsAt.getTime())) {
    return { handled: true, reply: 'Não encontrei os detalhes da vaga ofertada. Pode tentar novamente ou pedir ajuda a um atendente.' };
  }

  const nowIso = new Date().toISOString();

  if (isNo(text)) {
    try {
      await prisma.agendaWaitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: 'WAITING',
          metadata: {
            ...meta.root,
            offer: {
              ...(offer || {}),
              declinedAt: nowIso,
            },
            whatsapp: {
              ...meta.whatsapp,
              waitlistOfferDeclinedAt: nowIso,
            },
          } as any,
        },
        select: { id: true },
      });
    } catch {
      // ignore
    }

    try {
      await clearWaitlistOfferConversationState(companyId, phone);
    } catch {
      // ignore
    }
    return { handled: true, reply: 'Tudo certo — obrigado pela resposta. Vou liberar essa vaga para outra pessoa. ✅' };
  }

  // YES

  // YES
  // Try creating a booking for this slot.
  try {
    const customer = await prisma.customer.findUnique({ where: { id: entry.customerId }, select: { name: true } });

    const result = await createAgendaBooking({
      companyId,
      phone,
      startsAt: offerStartsAt,
      serviceKey: entry.serviceKey,
      professionalKey: offerProfessionalKey,
      customerName: String(customer?.name || '').trim() || null,
      origin: 'whatsapp_booking',
      metadata: {
        waitlist: {
          entryId: entry.id,
          acceptedAt: nowIso,
          offeredStartsAt: offerStartsAt.toISOString(),
        },
      },
    });

    if (!result.ok) {
      await prisma.agendaWaitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: 'WAITING',
          metadata: {
            ...meta.root,
            offer: {
              ...(offer || {}),
              acceptFailedAt: nowIso,
              acceptFailedReason: 'conflict',
            },
            whatsapp: {
              ...meta.whatsapp,
              waitlistOfferAcceptLastReason: 'conflict',
            },
          } as any,
        },
        select: { id: true },
      });

      try {
        await clearWaitlistOfferConversationState(companyId, phone);
      } catch {
        // ignore
      }

      return {
        handled: true,
        reply: 'Essa vaga não está mais disponível (alguém pegou antes). Se aparecer outra, eu te aviso. ✅',
      };
    }

    // Mark booking as CONFIRMED (this flow is a direct acceptance).
    let booking: any = null;
    try {
      booking = await prisma.agendaTotemBooking.update({
        where: { id: result.bookingId },
        data: { status: 'CONFIRMED' },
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
    } catch {
      booking = await prisma.agendaTotemBooking.findUnique({
        where: { id: result.bookingId },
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
    }

    await prisma.agendaWaitlistEntry.update({
      where: { id: entry.id },
      data: {
        status: 'ACCEPTED',
        metadata: {
          ...meta.root,
          offer: {
            ...(offer || {}),
            acceptedAt: nowIso,
            bookingId: result.bookingId,
          },
          whatsapp: {
            ...meta.whatsapp,
            waitlistOfferAcceptedAt: nowIso,
          },
        } as any,
      },
      select: { id: true },
    });

    // Send confirmation message (best-effort)
    try {
      if (booking) await sendBookingConfirmationWhatsApp(companyId, booking as any);
    } catch {
      // ignore
    }

    try {
      await clearWaitlistOfferConversationState(companyId, phone);
    } catch {
      // ignore
    }

    const parts = getPartsInAppTimeZone(offerStartsAt);
    const dateBr = formatDateBrFromParts(parts);
    const timeBr = formatTimeBrFromParts(parts);

    return { handled: true, reply: `Perfeito! ✅ Vaga confirmada para ${dateBr} às ${timeBr}.` };
  } catch (err) {
    try {
      await prisma.agendaWaitlistEntry.update({
        where: { id: entry.id },
        data: {
          status: 'WAITING',
          metadata: {
            ...meta.root,
            offer: {
              ...(offer || {}),
              acceptFailedAt: nowIso,
              acceptFailedReason: err instanceof Error ? err.message : String(err),
            },
            whatsapp: {
              ...meta.whatsapp,
              waitlistOfferAcceptLastReason: err instanceof Error ? err.message : String(err),
            },
          } as any,
        },
        select: { id: true },
      });
    } catch {
      // ignore
    }

    try {
      await clearWaitlistOfferConversationState(companyId, phone);
    } catch {
      // ignore
    }

    return {
      handled: true,
      reply: 'Tive um problema ao confirmar essa vaga. Pode tentar novamente ou pedir ajuda a um atendente.',
    };
  }
}
