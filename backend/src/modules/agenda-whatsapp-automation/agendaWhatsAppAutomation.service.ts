import { prisma } from '../../infra/prisma';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import type { WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { enqueueWhatsAppMessage, type OutboxRow } from '../whatsapp-outbox/whatsappOutbox.service';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import { appendInboxMessage, mergeInboxConversationMetadataByPhone } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { buildAgendaWhatsAppBotFollowUp15mMessage } from '../agenda-whatsapp-bot/agendaWhatsAppBot.service';
import { appLogger } from '../../infra/logger';
import { BookingRow } from './agendaWhatsAppAutomation.service.types';
import { getAgendaServicesMap, isAutoTemplateEnabled } from './agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp';
import { buildBookingVars, getWhatsappMeta, hasActiveBookingByPhone, runAgendaWhatsAppInactiveNoBookingTick } from './agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { getBotFollowUp15mMinutes, getReminderWindow, isBarberOrStudioSegment, parseIsoDate } from './agendaWhatsAppAutomation.service.shared';
import { getAgendaWhatsAppMode } from '../agenda-whatsapp-mode/agendaWhatsAppMode.service';
import { getOpenQuote } from '../agenda-quotes/agendaQuotes.service';
export { sendBookingConfirmationWhatsApp } from './agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
export { sendReviewLinkWhatsApp } from './agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp.part3';

let reminderTickRunning = false;

export async function runAgendaWhatsAppRemindersTick(): Promise<void> {
  if (reminderTickRunning) return;
  reminderTickRunning = true;

  try {
    const companies = await prisma.company.findMany({
      where: {
        active: true,
        OR: [
          { segment: { equals: 'agenda', mode: 'insensitive' } },
          { segment: { equals: 'avaliacao', mode: 'insensitive' } },
          { segment: { equals: 'barbearia', mode: 'insensitive' } },
          { segment: { equals: 'barber', mode: 'insensitive' } },
          { segment: { equals: 'studio', mode: 'insensitive' } },
          { segment: { equals: 'tatuagem', mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });

    const now = new Date();

    for (const c of companies) {
      await runAgendaWhatsAppInactiveNoBookingTick(c.id, now);

      const cfg = await getAgendaWhatsAppTemplates(c.id);

      if (!isAutoTemplateEnabled(cfg, 'bookingReminder')) continue;
      const minutesBefore = Math.max(1, Math.round(cfg.bookingReminderMinutesBefore || 60));

      const { windowStart, windowEnd } = getReminderWindow(now, minutesBefore);

      const [serviceNameByKey, companyDisplayName, rows] = await Promise.all([
        getAgendaServicesMap(c.id),
        getAgendaCompanyDisplayName(c.id),
        prisma.agendaTotemBooking.findMany({
          where: {
            companyId: c.id,
            status: { notIn: ['CANCELLED', 'CANCELED'] },
            startsAt: { gte: windowStart, lt: windowEnd },
          },
          select: {
            id: true,
            companyId: true,
            phone: true,
            customerName: true,
            startsAt: true,
            serviceKey: true,
            professionalKey: true,
            metadata: true,
          },
        }),
      ]);

      for (const booking of rows as BookingRow[]) {
        const meta = getWhatsappMeta(booking.metadata);
        if (meta.whatsapp?.reminderSentAt || meta.whatsapp?.reminderQueuedAt) continue;

        const vars = await buildBookingVars(c.id, companyDisplayName, booking, serviceNameByKey);
        const text = renderWhatsAppTemplate(cfg.templates.bookingReminder, vars);

        try {
          // Vai pela fila; reminderSentAt é gravado por applyReminderOutboxResult quando sair.
          const q = await enqueueWhatsAppMessage({
            companyId: c.id,
            to: booking.phone,
            text,
            priority: 1,
            kind: 'reminder',
            dedupeKey: `reminder:${booking.id}`,
            // Lembrete depois do horário do agendamento não serve.
            expiresAt: new Date(booking.startsAt),
            metadata: { bookingId: booking.id },
          });
          await prisma.agendaTotemBooking.update({
            where: { id: booking.id },
            data: {
              metadata: {
                ...meta.root,
                whatsapp: { ...meta.whatsapp, reminderQueuedAt: new Date().toISOString(), reminderOutboxId: q.id },
              } as any,
            },
          });
        } catch (err) {
          appLogger.warn('[agenda-whatsapp-reminder] enqueue failed', {
            bookingId: booking.id,
            companyId: c.id,
            err: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }
  } catch (error) {
    appLogger.error('[agenda-whatsapp-reminder] tick error', error);
  } finally {
    reminderTickRunning = false;
  }
}

let botFollowUpTickRunning = false;

export async function runAgendaWhatsAppBotFollowUpsTick(): Promise<void> {
  if (botFollowUpTickRunning) return;
  botFollowUpTickRunning = true;

  try {
    const companies = await prisma.company.findMany({
      where: { active: true },
      select: { id: true, segment: true },
    });

    const now = new Date();
    const windowStart = new Date(now.getTime() - 6 * 60 * 60 * 1000);
    const followUpMinutes = getBotFollowUp15mMinutes();

    for (const c of companies) {
      if (!isBarberOrStudioSegment((c as any).segment)) continue;

      const rows = await prisma.agendaWhatsAppConversation.findMany({
        where: {
          companyId: c.id,
          status: 'open',
          lastMessageAt: { gte: windowStart },
        },
        orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
        take: 200,
        select: {
          id: true,
          companyId: true,
          phone: true,
          status: true,
          metadata: true,
          lastMessageAt: true,
          lastCustomerMessageAt: true,
        },
      });

      // Pass 1: reset follow-up state after +15min without customer response.
      for (const convo of rows as any[]) {
        const meta = getWhatsappMeta(convo.metadata);
        const sentAt = parseIsoDate(meta.whatsapp?.botFollowUp15mSentAt);
        if (!sentAt) continue;
        if (meta.whatsapp?.botFollowUp15mResetAt) continue;

        const resetDueAt =
          parseIsoDate(meta.whatsapp?.botFollowUp15mResetDueAt) || new Date(sentAt.getTime() + followUpMinutes * 60_000);
        if (resetDueAt.getTime() > now.getTime()) continue;

        const lastCustomerAt = convo.lastCustomerMessageAt instanceof Date ? convo.lastCustomerMessageAt : null;
        if (lastCustomerAt && lastCustomerAt.getTime() > sentAt.getTime()) {
          // Customer replied: finalize state, no reset.
          try {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone: convo.phone,
              patch: {
                whatsapp: {
                  botFollowUp15mResetDueAt: null,
                  botFollowUp15mCompletedAt: new Date().toISOString(),
                  botFollowUp15mCompletedReason: 'customer_replied',
                },
              },
            });
          } catch {
            // ignore
          }
          continue;
        }

        // If a booking exists, don't reset: mark as completed.
        try {
          const hasBooking = await hasActiveBookingByPhone(c.id, convo.phone);
          if (hasBooking) {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone: convo.phone,
              patch: {
                whatsapp: {
                  botFollowUp15mResetDueAt: null,
                  botFollowUp15mCompletedAt: new Date().toISOString(),
                  botFollowUp15mCompletedReason: 'has_booking',
                },
              },
            });
            continue;
          }
        } catch {
          // ignore
        }

        // Reset follow-up state (so it can be armed again in the future).
        try {
          await mergeInboxConversationMetadataByPhone({
            companyId: c.id,
            phone: convo.phone,
            patch: {
              whatsapp: {
                botFollowUp15mArmedAt: null,
                botFollowUp15mDueAt: null,
                botFollowUp15mSentAt: null,
                botFollowUp15mResetDueAt: null,
                botFollowUp15mAttempts: null,
                botFollowUp15mLastAttemptAt: null,
                botFollowUp15mLastAttemptReason: null,
                botFollowUp15mResetAt: new Date().toISOString(),
                botFollowUp15mResetReason: 'no_customer_reply',
              },
            },
          });
        } catch {
          // ignore
        }
      }

      const due = rows.filter((row: any) => {
        const meta = getWhatsappMeta(row.metadata);
        const dueAt = parseIsoDate(meta.whatsapp?.botFollowUp15mDueAt);
        if (!dueAt) return false;
        if (dueAt.getTime() > now.getTime()) return false;
        if (meta.whatsapp?.botFollowUp15mSentAt) return false;
        if (meta.whatsapp?.botFollowUp15mSkippedAt) return false;

        const attempts = Number(meta.whatsapp?.botFollowUp15mAttempts || 0);
        if (attempts >= 3) return false;

        const lastAttemptAt = parseIsoDate(meta.whatsapp?.botFollowUp15mLastAttemptAt);
        if (lastAttemptAt && now.getTime() - lastAttemptAt.getTime() < 2 * 60 * 1000) return false;

        return true;
      });

      for (const convo of due) {
        const phone = String((convo as any).phone || '').trim();
        if (!phone) continue;

        // If customer already replied after arming, skip follow-up.
        try {
          const meta = getWhatsappMeta((convo as any).metadata);
          const armedAt = parseIsoDate(meta.whatsapp?.botFollowUp15mArmedAt);
          const lastCustomerAt = (convo as any).lastCustomerMessageAt instanceof Date ? (convo as any).lastCustomerMessageAt : null;
          if (armedAt && lastCustomerAt && lastCustomerAt.getTime() > armedAt.getTime()) {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone,
              patch: {
                whatsapp: {
                  botFollowUp15mSkippedAt: new Date().toISOString(),
                  botFollowUp15mSkipReason: 'customer_replied_before_due',
                },
              },
            });
            continue;
          }
        } catch {
          // ignore
        }

        // Skip if a booking exists.
        try {
          const hasBooking = await hasActiveBookingByPhone(c.id, phone);
          if (hasBooking) {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone,
              patch: {
                whatsapp: {
                  botFollowUp15mSkippedAt: new Date().toISOString(),
                  botFollowUp15mSkipReason: 'has_booking',
                },
              },
            });
            continue;
          }
        } catch {
          // ignore
        }

        // O lembrete é do modo bot; com o agente ativo ou orçamento em andamento ele atrapalha a conversa.
        try {
          const skipReason = (await getAgendaWhatsAppMode(c.id)) === 'agent'
            ? 'agent_mode'
            : (await getOpenQuote(c.id, phone)) ? 'open_quote' : null;
          if (skipReason) {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone,
              patch: { whatsapp: { botFollowUp15mSkippedAt: new Date().toISOString(), botFollowUp15mSkipReason: skipReason } },
            });
            continue;
          }
        } catch {
          // ignore
        }

        // Mark attempt (best-effort) before sending.
        try {
          const meta = getWhatsappMeta((convo as any).metadata);
          const attempts = Number(meta.whatsapp?.botFollowUp15mAttempts || 0) + 1;
          await mergeInboxConversationMetadataByPhone({
            companyId: c.id,
            phone,
            patch: {
              whatsapp: {
                botFollowUp15mAttempts: attempts,
                botFollowUp15mLastAttemptAt: new Date().toISOString(),
              },
            },
          });
        } catch {
          // ignore
        }

        const text = await buildAgendaWhatsAppBotFollowUp15mMessage(c.id, phone);

        try {
          await whatsappManager.sendText(c.id, phone, text);
          try {
            await appendInboxMessage({
              companyId: c.id,
              phone,
              direction: 'out',
              source: 'bot',
              text,
              statusAfter: undefined,
              lastCustomer: false,
            });
          } catch {
            // ignore
          }

          const resetDueAt = new Date(Date.now() + followUpMinutes * 60_000);
          await mergeInboxConversationMetadataByPhone({
            companyId: c.id,
            phone,
            patch: {
              whatsapp: {
                botFollowUp15mSentAt: new Date().toISOString(),
                botFollowUp15mResetDueAt: resetDueAt.toISOString(),
              },
            },
          });
        } catch (err) {
          appLogger.warn('[agenda-whatsapp-bot-followup] send failed', {
            companyId: c.id,
            phone,
            err: err instanceof Error ? err.message : String(err),
          });

          try {
            await mergeInboxConversationMetadataByPhone({
              companyId: c.id,
              phone,
              patch: {
                whatsapp: {
                  botFollowUp15mLastAttemptReason: err instanceof Error ? err.message : String(err),
                },
              },
            });
          } catch {
            // ignore
          }
        }
      }
    }
  } catch (error) {
    appLogger.error('[agenda-whatsapp-bot-followup] tick error', error);
  } finally {
    botFollowUpTickRunning = false;
  }
}

/** Tratador da fila para 'reminder': grava o resultado no metadata do agendamento. */
export async function applyReminderOutboxResult(msg: OutboxRow, r: WhatsAppDispatchResult | null): Promise<void> {
  const bookingId = String((msg.metadata as any)?.bookingId || '');
  if (!bookingId) return;
  const booking = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
  if (!booking) return;
  const meta = getWhatsappMeta(booking.metadata);
  const sent = msg.status === 'SENT';
  const whatsapp: Record<string, unknown> = {
    ...meta.whatsapp,
    reminderAttempts: Number(meta.whatsapp?.reminderAttempts || 0) + 1,
    reminderLastAttemptAt: new Date().toISOString(),
    reminderLastProvider: r?.provider,
    reminderLastMessageId: r?.messageId,
    reminderLastReason: sent ? undefined : msg.lastError || r?.reason || 'send_failed',
  };
  if (sent) {
    whatsapp.reminderSentAt = (msg.sentAt ?? new Date()).toISOString();
    whatsapp.reminderExpectReply = true;
  } else {
    appLogger.warn('[agenda-whatsapp-reminder] send failed', { bookingId, companyId: msg.companyId, reason: whatsapp.reminderLastReason });
  }
  await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { metadata: { ...meta.root, whatsapp } as any } });
}
