import { cacheGetJson, cacheSetJson, cacheDel } from '../../infra/cache';
import { prisma } from '../../infra/prisma';
import { mergeInboxConversationMetadataByPhone } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';
import { hasActiveBookingByPhone, normalizePhone } from './agendaWhatsAppAgent.data';

export const REPLY_REPEAT_SUPPRESS_MS = 15 * 60 * 1000;
export const CONVERSATION_IDLE_RESET_MS = 30 * 60 * 1000;
export const HANDOFF_PAUSE_MINUTES = 30;
export function addMinutesIso(date: Date, minutes: number) {
  const ms = date.getTime() + Math.max(0, Math.round(Number(minutes) || 0)) * 60 * 1000;
  return new Date(ms).toISOString();
}
export function buildHandoffReply() {
  return 'Ok! Vou chamar um atendente humano. Você vai continuar sendo atendido por aqui mesmo.';
}
export function isHandoffExpired(state: AgendaWhatsAppConversationState, now = new Date()) {
  const until = state?.data?.handoffPausedUntil ? new Date(String(state.data.handoffPausedUntil)) : null;
  if (!until || Number.isNaN(until.getTime())) return true;
  return now.getTime() >= until.getTime();
}
export function enterHandoffState(state: AgendaWhatsAppConversationState, now = new Date()) {
  state.step = 'handoff';
  state.data.handoffPausedUntil = addMinutesIso(now, HANDOFF_PAUSE_MINUTES);
  state.data.handoffNotifiedAt = state.data.handoffNotifiedAt || now.toISOString();
  state.lastUpdatedAt = now.toISOString();
  return state;
}
export function shouldSuppressRepeatReply(state: AgendaWhatsAppConversationState, nextReply: string) {
  const prev = String(state.data.lastOutboundText || '');
  if (!prev) return false;
  if (prev !== String(nextReply || '')) return false;
  const at = state.data.lastOutboundAt ? new Date(String(state.data.lastOutboundAt)) : null;
  if (!at || Number.isNaN(at.getTime())) return false;
  return Date.now() - at.getTime() < REPLY_REPEAT_SUPPRESS_MS;
}
export function recordOutboundReply(state: AgendaWhatsAppConversationState, reply: string) {
  state.data.lastOutboundText = reply;
  state.data.lastOutboundAt = new Date().toISOString();
}
export function shouldResetConversationState(state: AgendaWhatsAppConversationState, now = new Date()) {
  const t1 = state?.lastUpdatedAt ? new Date(String(state.lastUpdatedAt)) : null;
  const t2 = state?.data?.lastOutboundAt ? new Date(String(state.data.lastOutboundAt)) : null;
  const ms1 = t1 && Number.isFinite(t1.getTime()) ? t1.getTime() : 0;
  const ms2 = t2 && Number.isFinite(t2.getTime()) ? t2.getTime() : 0;
  const last = Math.max(ms1, ms2);
  if (!last) return false;
  return now.getTime() - last > CONVERSATION_IDLE_RESET_MS;
}
export function conversationKey(companyId: string, phone: string) {
  return `agenda:whatsapp:state:${companyId}:${phone}`;
}
export async function loadState(companyId: string, phone: string): Promise<AgendaWhatsAppConversationState | null> {
  const key = conversationKey(companyId, phone);
  return cacheGetJson<AgendaWhatsAppConversationState>(key);
}
export async function saveState(companyId: string, phone: string, state: AgendaWhatsAppConversationState) {
  const key = conversationKey(companyId, phone);
  await cacheSetJson(key, state, { ttlSeconds: 12 * 60 * 60 });
}
export async function clearState(companyId: string, phone: string) {
  const key = conversationKey(companyId, phone);
  await cacheDel(key);
}
export async function clearAgendaWhatsAppConversationState(companyId: string, phone: string) {
  // O agente guarda o estado pelo telefone normalizado (sem 55); a conversa do inbox guarda com 55.
  await clearState(companyId, normalizePhone(phone));
  if (normalizePhone(phone) !== phone) await clearState(companyId, phone);
}
export function getBotFollowUp15mMinutes(): number {
  const rawGeneric = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_MINUTES || '').trim();
  const rawLegacy = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_15M_MINUTES || '').trim();
  const raw = rawGeneric || rawLegacy;

  const n = raw ? Number(raw) : 20;
  if (!Number.isFinite(n)) return 20;
  return Math.max(1, Math.round(n));
}
export function isBarberOrStudioSegment(segmentRaw: unknown): boolean {
  const s = String(segmentRaw || '').trim().toLowerCase();
  return s === 'barbearia' || s === 'barber' || s === 'studio' || s === 'tatuagem';
}
export function getWhatsappConvoMeta(metadata: any): { root: any; whatsapp: any } {
  const root = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const whatsapp =
    (root as any).whatsapp && typeof (root as any).whatsapp === 'object' && !Array.isArray((root as any).whatsapp)
      ? (root as any).whatsapp
      : {};
  return { root, whatsapp };
}
export async function armBotFollowUp15mIfNeeded(params: { companyId: string; phone: string }) {
  const companyId = String(params.companyId || '').trim();
  const phone = normalizePhone(params.phone);
  if (!companyId || !phone) return;

  // Restrict to barber/studio only.
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { active: true, segment: true } });
  if (!company?.active) return;
  if (!isBarberOrStudioSegment(company.segment)) return;

  // If a booking already exists, don't arm.
  try {
    const hasBooking = await hasActiveBookingByPhone(companyId, phone);
    if (hasBooking) {
      await mergeInboxConversationMetadataByPhone({
        companyId,
        phone,
        patch: {
          whatsapp: {
            botFollowUp15mSkippedAt: new Date().toISOString(),
            botFollowUp15mSkipReason: 'already_has_booking',
          },
        },
      });
      return;
    }
  } catch {
    // ignore
  }

  // Avoid re-arming.
  try {
    const existing = await prisma.agendaWhatsAppConversation.findUnique({
      where: { companyId_phone: { companyId, phone } },
      select: { metadata: true },
    });

    const meta = getWhatsappConvoMeta(existing?.metadata);
    if (meta.whatsapp?.botFollowUp15mArmedAt || meta.whatsapp?.botFollowUp15mSentAt || meta.whatsapp?.botFollowUp15mSkippedAt) {
      return;
    }
  } catch {
    // ignore
  }

  const now = new Date();
  const minutes = getBotFollowUp15mMinutes();
  const dueAt = new Date(now.getTime() + minutes * 60_000);

  await mergeInboxConversationMetadataByPhone({
    companyId,
    phone,
    patch: {
      whatsapp: {
        botInitialMessageSentAt: now.toISOString(),
        botFollowUp15mArmedAt: now.toISOString(),
        botFollowUp15mDueAt: dueAt.toISOString(),
      },
    },
  });
}
