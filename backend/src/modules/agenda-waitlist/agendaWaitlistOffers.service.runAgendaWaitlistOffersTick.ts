import { startOfDayInAppTimeZone, getPartsInAppTimeZone } from '../../config/timezone';
import { prisma } from '../../infra/prisma';
import { WAITLIST_EXPIRE_TICK_LIMIT, isExpiredByExpiresAt, isOfferExpired } from './agendaWaitlistOffers.service.shared';
import { getWaitlistMetaRoot, parseTtlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES, normalizePhoneDigits, clearWaitlistOfferConversationState, normalizePhoneForWhatsapp, formatDateBrFromParts, formatTimeBrFromParts, getAgendaServiceName, getAgendaProfessionalName, addSkippedOfferSlot } from './agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { tryOfferFreedBookingSlotToWaitlist } from './agendaWaitlistOffers.service.tryOfferFreedBookingSlotToWaitlist.part2';
import { appLogger } from '../../infra/logger';

export let waitlistOfferTickRunning = false;
export async function runAgendaWaitlistOffersTick(): Promise<void> {
  if (waitlistOfferTickRunning) return;
  waitlistOfferTickRunning = true;

  try {
    const now = new Date();
    const cutoff = new Date(now.getTime() - 60_000);

    // Hygiene: expire WAITING entries whose target day has already passed (app timezone).
    // This prevents accumulation of stale waitlist rows that should never be offered anymore.
    try {
      const todayStart = startOfDayInAppTimeZone(now);
      const staleWaiting = await prisma.agendaWaitlistEntry.findMany({
        where: {
          status: 'WAITING',
          day: { lt: todayStart },
        },
        orderBy: { day: 'asc' },
        take: WAITLIST_EXPIRE_TICK_LIMIT,
        select: { id: true, metadata: true },
      });

      for (const e of staleWaiting as any[]) {
        const meta = getWaitlistMetaRoot(e.metadata);
        try {
          await prisma.agendaWaitlistEntry.update({
            where: { id: String(e.id) },
            data: {
              status: 'EXPIRED',
              metadata: {
                ...meta.root,
                expiredAt: now.toISOString(),
                expiredReason: 'day_passed',
                whatsapp: {
                  ...meta.whatsapp,
                  waitlistExpiredAt: now.toISOString(),
                  waitlistExpiredReason: 'day_passed',
                },
              } as any,
            },
            select: { id: true },
          });
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }

    // We use updatedAt as a reliable queryable cutoff for offers that were created/updated when OFFERED.
    const expired = await prisma.agendaWaitlistEntry.findMany({
      where: {
        status: 'OFFERED',
        updatedAt: { lt: cutoff },
      },
      orderBy: { updatedAt: 'asc' },
      take: WAITLIST_EXPIRE_TICK_LIMIT,
      select: {
        id: true,
        companyId: true,
        customerId: true,
        phone: true,
        phoneNorm: true,
        serviceKey: true,
        metadata: true,
      },
    });

    for (const e of expired as any[]) {
      const meta = getWaitlistMetaRoot(e.metadata);
      const offer = (meta.root as any)?.offer || null;
      const offerCreatedAtIso = offer?.createdAt ? String(offer.createdAt) : null;
      const ttlMinutes = parseTtlMinutes((offer as any)?.ttlMinutes, DEFAULT_WAITLIST_OFFER_TTL_MINUTES);
      // Oferta ainda na fila de envio: quem resolve é o tratador da fila (SENT reinicia o prazo;
      // FAILED/EXPIRED passa a vaga adiante). A folga de 10 min cobre um tratador que não rodou
      // (processo reiniciado); passado isso, vale a expiração normal abaixo.
      const neverSent = !!meta.whatsapp?.waitlistOfferDedupeKey && !meta.whatsapp?.waitlistOfferSentAt;
      const queuedAtMs = Date.parse(String(meta.whatsapp?.waitlistOfferQueuedAt || ''));
      if (neverSent && Number.isFinite(queuedAtMs) && queuedAtMs + (ttlMinutes + 10) * 60_000 > now.getTime()) continue;

      const isTrulyExpired = isExpiredByExpiresAt((offer as any)?.expiresAt, now) || isOfferExpired(offerCreatedAtIso, now, ttlMinutes);

      if (!isTrulyExpired) continue;

      // Clear conversation state for this offer (best-effort) to unblock IA after TTL.
      try {
        const wPhone = normalizePhoneDigits(meta.whatsapp?.waitlistOfferLastToPhone || '');
        const p = normalizePhoneDigits(wPhone || e.phoneNorm || e.phone || '');
        if (p) await clearWaitlistOfferConversationState(String(e.companyId), p);
      } catch {
        // ignore
      }

      const offerStartsAtIso = String(offer?.startsAt || '').trim();
      const offerStartsAt = offerStartsAtIso ? new Date(offerStartsAtIso) : null;
      const offerProfessionalKey = offer?.professionalKey != null ? String(offer.professionalKey || '').trim() || null : null;

      const to =
        normalizePhoneForWhatsapp(e.phoneNorm) ||
        normalizePhoneForWhatsapp(e.phone) ||
        (e.phoneNorm ? normalizePhoneForWhatsapp(`55${e.phoneNorm}`) : null) ||
        null;

      // Notify user that the offer was released due to no reply (best-effort, only once).
      // Quem nunca recebeu a oferta não recebe "não tivemos sua resposta"; nem o cliente "na época"
      // que o sistema pôs na lista sem ele pedir (o aviso promete avisar de novas vagas).
      const autoEntry = (meta.root as any)?.source === 'auto_return_due';
      if (to && !neverSent && !autoEntry && !meta.whatsapp?.waitlistOfferNoReplySentAt) {
        try {
          const cfg = await getAgendaWhatsAppTemplates(String(e.companyId));
          const ttlFromCfg = parseTtlMinutes((cfg as any)?.waitlistOfferTtlMinutes, ttlMinutes);

          const parts = offerStartsAt && Number.isFinite(offerStartsAt.getTime()) ? getPartsInAppTimeZone(offerStartsAt) : null;
          const dateBr = parts ? formatDateBrFromParts(parts) : '';
          const timeBr = parts ? formatTimeBrFromParts(parts) : '';

          const [company, serviceName, proName, customer] = await Promise.all([
            prisma.company.findUnique({ where: { id: String(e.companyId) }, select: { name: true } }),
            getAgendaServiceName(String(e.companyId), String(e.serviceKey || '').trim() || null),
            offerProfessionalKey ? getAgendaProfessionalName(String(e.companyId), offerProfessionalKey) : Promise.resolve(''),
            e.customerId ? prisma.customer.findUnique({ where: { id: String(e.customerId) }, select: { name: true } }) : Promise.resolve(null),
          ]);

          const companyName = String(company?.name || '').trim() || 'Agenda';
          const profLabel = offerProfessionalKey ? (proName || offerProfessionalKey) : 'Qualquer profissional';
          const vars = {
            nome: String(customer?.name || '').trim(),
            empresa: companyName,
            servico: serviceName ? serviceName : String(e.serviceKey || '').trim(),
            data: dateBr,
            hora: timeBr,
            profissional: profLabel,
            ttl_minutos: String(ttlFromCfg),
          };

          const msg =
            String(cfg?.templates?.waitlistOfferNoReply || '').trim().length > 0
              ? renderWhatsAppTemplate(cfg.templates.waitlistOfferNoReply, vars)
              : `Como não recebemos sua resposta em ${ttlFromCfg} minutos, precisamos ofertar essa vaga para outra pessoa. Se aparecer outra vaga, eu te aviso. ✅`;

          const q = await enqueueWhatsAppMessage({
            companyId: String(e.companyId),
            to,
            text: msg,
            priority: 1,
            kind: 'waitlist_offer_no_reply',
            dedupeKey: `noreply:${String(e.id)}:${String(offer?.startsAt || '')}`,
          });

          // Mark notice as dispatched to the outbox (best-effort, only once).
          try {
            await prisma.agendaWaitlistEntry.update({
              where: { id: String(e.id) },
              data: {
                metadata: {
                  ...meta.root,
                  whatsapp: {
                    ...meta.whatsapp,
                    waitlistOfferNoReplySentAt: now.toISOString(),
                    waitlistOfferNoReplyOutboxId: q.id,
                    waitlistOfferNoReplyLastReason: q.status === 'CANCELLED' ? q.reason : undefined,
                  },
                } as any,
              },
              select: { id: true },
            });
          } catch {
            // ignore
          }
        } catch {
          // ignore
        }
      }

      if (!offerStartsAt || Number.isNaN(offerStartsAt.getTime())) {
        // Nothing we can re-offer.
        try {
          await prisma.agendaWaitlistEntry.update({
            where: { id: String(e.id) },
            data: {
              status: 'WAITING',
              metadata: {
                ...meta.root,
                offer: {
                  ...(offer || {}),
                  expiredAt: now.toISOString(),
                  createdAt: null,
                  expiresAt: null,
                },
                whatsapp: {
                  ...meta.whatsapp,
                  waitlistOfferExpiredAt: now.toISOString(),
                },
              } as any,
            },
            select: { id: true },
          });
        } catch {
          // ignore
        }
        continue;
      }

      // If the offered slot is already in the past, just expire and do not re-offer.
      if (offerStartsAt.getTime() < now.getTime() - 60_000) {
        try {
          await prisma.agendaWaitlistEntry.update({
            where: { id: String(e.id) },
            data: {
              status: 'WAITING',
              metadata: {
                ...meta.root,
                offer: {
                  ...(offer || {}),
                  expiredAt: now.toISOString(),
                  createdAt: null,
                  expiresAt: null,
                },
                whatsapp: {
                  ...meta.whatsapp,
                  waitlistOfferExpiredAt: now.toISOString(),
                  ...(offerStartsAtIso ? { waitlistOfferSkippedSlotStartsAt: addSkippedOfferSlot(meta.whatsapp, offerStartsAtIso) } : {}),
                },
              } as any,
            },
            select: { id: true },
          });
        } catch {
          // ignore
        }
        continue;
      }

      // Release the offer (put the entry back in WAITING) and mark this slot as skipped to avoid looping.
      try {
        await prisma.agendaWaitlistEntry.update({
          where: { id: String(e.id) },
          data: {
            status: 'WAITING',
            metadata: {
              ...meta.root,
              offer: {
                ...(offer || {}),
                expiredAt: now.toISOString(),
                createdAt: null,
                expiresAt: null,
              },
              whatsapp: {
                ...meta.whatsapp,
                waitlistOfferExpiredAt: now.toISOString(),
                waitlistOfferSkippedSlotStartsAt: addSkippedOfferSlot(meta.whatsapp, offerStartsAtIso),
              },
            } as any,
          },
          select: { id: true },
        });
      } catch {
        // ignore
      }

      // Offer to the next eligible customer for this exact freed slot.
      try {
        await tryOfferFreedBookingSlotToWaitlist({
          companyId: String(e.companyId),
          startsAt: offerStartsAt,
          serviceKey: String(e.serviceKey || '').trim() || null,
          professionalKey: offerProfessionalKey,
        });
      } catch {
        // ignore
      }
    }
  } catch (error) {
    appLogger.warn('[agenda-waitlist] offers tick failed', {
      err: error instanceof Error ? error.message : String(error),
    });
  } finally {
    waitlistOfferTickRunning = false;
  }
}
