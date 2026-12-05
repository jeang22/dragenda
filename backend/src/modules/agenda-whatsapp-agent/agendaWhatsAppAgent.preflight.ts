import { tryHandleWaitlistOfferReply } from '../agenda-waitlist/agendaWaitlistOffers.service';
import { tryHandleBookingReminderReply } from '../agenda-whatsapp-automation/agendaWhatsAppReminderReplies.service';
import { saveState, buildHandoffReply, enterHandoffState, recordOutboundReply } from './agendaWhatsAppAgent.state';
import { AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';
import { notifyAdminWhatsAppHandoffRequested } from '../whatsapp/whatsappSessionHealth.service';
import { upsertInboxConversation } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import type { AgendaWhatsAppAgentResult } from './agendaWhatsAppAgent.types';
import { appLogger } from '../../infra/logger';

export async function handleWaitlistOfferReply({ companyId, phone, text, waitlistEntryIdHint, logOutgoing }: { companyId: string; phone: string; text: string; waitlistEntryIdHint: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    try {
    const r = await tryHandleWaitlistOfferReply({
      companyId,
      fromPhone: phone,
      text,
      entryIdHint: waitlistEntryIdHint || null,
    });
    if (r.handled) {
      if (r.reply) logOutgoing(companyId, r.reply, 'agent');
      return { handled: true, companyId, reply: r.reply || '' };
    }
  } catch (err) {
    appLogger.warn('[agenda-whatsapp] waitlist offer reply failed', {
      companyId,
      phone,
      err: err instanceof Error ? err.message : String(err),
    });
  }
  return null;
}

export async function handleBookingReminderReply({ companyId, phone, text, logOutgoing }: { companyId: string; phone: string; text: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    try {
    const r = await tryHandleBookingReminderReply({ companyId, fromPhone: phone, text });
    if (r.handled) {
      if (r.nextConversationState) {
        try {
          await saveState(companyId, phone, r.nextConversationState as any);
        } catch {
          // ignore
        }
      }
      if (r.reply) logOutgoing(companyId, r.reply, 'agent');
      return { handled: true, companyId, reply: r.reply || '' };
    }
  } catch (err) {
    appLogger.warn('[agenda-whatsapp] reminder reply failed', {
      companyId,
      phone,
      err: err instanceof Error ? err.message : String(err),
    });
  }
  return null;
}

export async function handleHandoffRequest({ preState, companyId, phone, text, logOutgoing }: { preState: import("./agendaWhatsAppAgent.types").AgendaWhatsAppConversationState | null; companyId: string; phone: string; text: string; logOutgoing: (companyId: string, reply: string, mode: "bot" | "agent") => void }): Promise<AgendaWhatsAppAgentResult | null> {
    const now = new Date();
    const reply = buildHandoffReply();
    const baseState: AgendaWhatsAppConversationState = preState || {
      step: 'collecting',
      data: {},
      lastUpdatedAt: now.toISOString(),
    };
    const nextState = enterHandoffState(baseState, now);
    recordOutboundReply(nextState, reply);

    const shouldNotifyAdmin = !nextState.data.handoffAdminNotifiedAt;
    if (shouldNotifyAdmin) {
      nextState.data.handoffAdminNotifiedAt = now.toISOString();
      notifyAdminWhatsAppHandoffRequested(companyId, { customerPhone: phone, customerText: text })
        .then((result) => {
          if (!result?.attempted) {
            appLogger.info('[agenda-whatsapp] handoff:admin_notify:skipped', { companyId, reason: result?.reason });
            return;
          }
          if (!result?.sent) {
            appLogger.warn('[agenda-whatsapp] handoff:admin_notify:failed', {
              companyId,
              reason: result?.reason,
              fallbackReason: (result as any)?.fallbackReason,
            });
            return;
          }
          appLogger.info('[agenda-whatsapp] handoff:admin_notify:sent', {
            companyId,
            method: (result as any)?.method,
            fallbackFrom: (result as any)?.fallbackFrom,
          });
        })
        .catch((err) => {
          appLogger.warn('[agenda-whatsapp] handoff:admin_notify:error', { companyId, message: String(err?.message || err) });
        });
    }

    await saveState(companyId, phone, nextState);
    logOutgoing(companyId, reply, 'agent');
    // Best-effort: marca a conversa em handoff no inbox.
    upsertInboxConversation({ companyId, phone, status: 'handoff' }).catch(() => undefined);
    return { handled: true, companyId, reply, handoffActive: true, handoffEntered: true };
  return null;
}
