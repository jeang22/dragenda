import { cacheSetJson, cacheDel } from '../../infra/cache';
import { prisma } from '../../infra/prisma';

export const PROFESSIONALS_KEY = 'agenda_professionals';
export const SERVICES_KEY = 'agenda_services';
export const DEFAULT_WAITLIST_OFFER_TTL_MINUTES = 15;
export const WAITLIST_OFFER_BATCH_LIMIT = 10;
export function conversationKey(companyId: string, phone: string) {
  return `agenda:whatsapp:state:${companyId}:${phone}`;
}
export function extractDigitsFromJid(jid: unknown) {
  const raw = String(jid || '').trim();
  if (!raw) return '';
  const left = raw.split('@')[0] || '';
  const main = left.includes(':') ? left.split(':')[0] : left;
  return String(main || '').replace(/\D+/g, '').trim();
}
export async function setWaitlistOfferConversationState(params: {
  companyId: string;
  phone: string;
  entryId: string;
  expiresAtIso?: string | null;
}) {
  const companyId = String(params.companyId || '').trim();
  const phone = normalizePhoneDigits(params.phone);
  const entryId = String(params.entryId || '').trim();
  if (!companyId || !phone || !entryId) return;

  const nowIso = new Date().toISOString();
  const state = {
    step: 'collecting',
    data: {
      awaitingField: 'waitlist_offer',
      waitlistOfferEntryId: entryId,
      waitlistOfferExpiresAt: params.expiresAtIso || null,
      lastOutboundAt: nowIso,
      lastOutboundText: 'waitlist_offer',
    },
    lastUpdatedAt: nowIso,
  };

  // TTL intentionally longer than offer TTL. The agent has its own 30min idle reset.
  await cacheSetJson(conversationKey(companyId, phone), state, { ttlSeconds: 12 * 60 * 60 });
}
export async function clearWaitlistOfferConversationState(companyId: string, phone: string) {
  const cid = String(companyId || '').trim();
  const p = normalizePhoneDigits(phone);
  if (!cid || !p) return;
  await cacheDel(conversationKey(cid, p));
}
export function normalizePhoneDigits(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function normalizePhoneForWhatsapp(raw: unknown): string | null {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return null;

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}
export function formatDateBrFromParts(p: { year: number; month: number; day: number }) {
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  const yy = String(p.year).padStart(4, '0');
  return `${dd}/${mm}/${yy}`;
}
export function formatTimeBrFromParts(p: { hour: number; minute: number }) {
  const hh = String(p.hour).padStart(2, '0');
  const mm = String(p.minute).padStart(2, '0');
  return `${hh}:${mm}`;
}
export async function getAgendaServiceName(companyId: string, serviceKey: string | null | undefined): Promise<string> {
  const key = String(serviceKey || '').trim();
  if (!key) return '';

  try {
    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SERVICES_KEY } },
      select: { configValue: true },
    });
    const services = Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
    const found = services.find((s) => String(s?.id || '').trim() === key) || null;
    const name = String(found?.name || found?.nome || '').trim();
    return name || key;
  } catch {
    return key;
  }
}
export async function getAgendaProfessionalName(companyId: string, professionalKey: string | null | undefined): Promise<string> {
  const key = String(professionalKey || '').trim();
  if (!key) return '';

  try {
    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: PROFESSIONALS_KEY } },
      select: { configValue: true },
    });
    const list = Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
    const found = list.find((p) => String(p?.id || '').trim() === key) || null;
    const name = String(found?.name || found?.nome || '').trim();
    return name || key;
  } catch {
    return key;
  }
}
export function getWaitlistMetaRoot(metadata: any) {
  const root = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const whatsapp = (root as any).whatsapp && typeof (root as any).whatsapp === 'object' && !Array.isArray((root as any).whatsapp)
    ? (root as any).whatsapp
    : {};
  return { root, whatsapp };
}
export function getIsoAfterMinutes(iso: string, minutes: number) {
  const d = new Date(String(iso || ''));
  if (!Number.isFinite(d.getTime())) return null;
  return new Date(d.getTime() + minutes * 60_000).toISOString();
}
export function getOfferExpiresAtIso(offerCreatedAtIso: string | null | undefined, ttlMinutes: number) {
  if (!offerCreatedAtIso) return null;
  return getIsoAfterMinutes(offerCreatedAtIso, ttlMinutes);
}
export function parseTtlMinutes(raw: unknown, fallback: number) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.round(n));
}
export function getSkippedOfferSlots(whatsappMeta: any): string[] {
  const v = whatsappMeta?.waitlistOfferSkippedSlotStartsAt;
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => String(x || '').trim()).filter(Boolean);
  return [String(v || '').trim()].filter(Boolean);
}
export function addSkippedOfferSlot(whatsappMeta: any, slotStartsAtIso: string) {
  const existing = getSkippedOfferSlots(whatsappMeta);
  if (existing.includes(slotStartsAtIso)) return existing;
  return [...existing.slice(-20), slotStartsAtIso];
}
