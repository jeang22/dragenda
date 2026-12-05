import crypto from 'crypto';
import { prisma } from '../../infra/prisma';
import { env } from '../../config/env';
import { listBarberServices, listBarberProfessionals } from '../agenda-config/barberRelationalCatalog.service';
import { normalizePhone } from './agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { ClientRow, ClientServiceEvent, InactiveDispatchLogEntry } from './agendaWhatsAppAutomation.service.types';

export const REVIEW_LINK_SETTING_KEY = 'agenda_review_link';
export const AGENDA_REVIEW_CAMPAIGN_KIND = 'agenda_review';
export const AGENDA_CLIENTS_SETTING_KEY = 'agenda_clients';
export const AGENDA_INACTIVE_LOG_SETTING_KEY = 'agenda_whatsapp_inactive_no_booking_log';
export function appendQueryParams(url: string, params: Record<string, string | undefined | null>): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const entries = Object.entries(params).filter(([, v]) => v != null && String(v).trim());
  if (!entries.length) return raw;

  try {
    const u = new URL(raw);
    for (const [k, v] of entries) u.searchParams.set(k, String(v).trim());
    return u.toString();
  } catch {
    // Fallback simples para URLs não parseáveis.
    let out = raw;
    for (const [k, v] of entries) {
      const sep = out.includes('?') ? '&' : '?';
      out = `${out}${sep}${encodeURIComponent(k)}=${encodeURIComponent(String(v).trim())}`;
    }
    return out;
  }
}
export function randomInviteToken(): string {
  // url-safe, reasonably short, high entropy
  return crypto.randomBytes(18).toString('base64url');
}
export async function getActiveAgendaReviewCampaignId(companyId: string): Promise<string | null> {
  const rows = await prisma.avaliacaoCampaign.findMany({
    where: { companyId, status: 'active' },
    orderBy: [{ updatedAt: 'desc' }],
    take: 10,
    select: { id: true, filters: true },
  });
  for (const r of rows) {
    const filters = r.filters && typeof r.filters === 'object' && !Array.isArray(r.filters) ? (r.filters as any) : {};
    if (String(filters?.kind || '').trim() === AGENDA_REVIEW_CAMPAIGN_KIND) return r.id;
  }
  return null;
}
export async function getReviewLink(
  companyId: string,
  opts?: { bookingId?: string | null; campaignId?: string | null; inviteToken?: string | null }
): Promise<string> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: REVIEW_LINK_SETTING_KEY } },
    select: { configValue: true },
  });

  const configValue = row?.configValue;
  const customLink = typeof configValue === 'string' ? configValue : String((configValue as any)?.link || '').trim();
  if (customLink) return String(customLink).trim();

  const base = String(process.env.AGENDA_REVIEW_LINK_BASE || env.vitePublicUrl || '').trim();
  if (!base) return '';
  const normalizedBase = base.replace(/\/+$/, '');
  const link = `${normalizedBase}/agenda-review/${encodeURIComponent(companyId)}/avaliar`;
  const campaignId = opts?.campaignId != null ? opts.campaignId : await getActiveAgendaReviewCampaignId(companyId);
  return appendQueryParams(link, {
    campaignId,
    bookingId: opts?.bookingId || null,
    token: opts?.inviteToken || null,
  });
}
export function formatDateBR(date: Date): string {
  try {
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
export function formatTimeBR(date: Date): string {
  try {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString().slice(11, 16);
  }
}
export async function getAgendaServicesMap(companyId: string): Promise<Map<string, string>> {
  const services = (await listBarberServices(companyId)) as any[];
  const map = new Map<string, string>();
  for (const s of services) {
    const id = String(s?.id || '').trim();
    if (!id) continue;
    const name = String(s?.name || s?.nome || id).trim();
    map.set(id, name || id);
  }
  return map;
}
export async function getAgendaProfessionalsMap(companyId: string): Promise<Map<string, string>> {
  const list = (await listBarberProfessionals(companyId)) as any[];
  const map = new Map<string, string>();
  for (const p of list) {
    const id = String(p?.id || '').trim();
    if (!id) continue;
    const name = String(p?.name || p?.nome || id).trim();
    map.set(id, name || id);
  }
  return map;
}
export function isAutoTemplateEnabled(
  cfg: any,
  key: 'couponAfterReview' | 'reviewLink' | 'bookingConfirmation' | 'bookingReminder' | 'inactiveNoBooking' | 'waitlistAutoReturnOffer'
): boolean {
  if (cfg?.autoMessagesEnabled === false) return false;
  const map = cfg?.autoMessagesEnabledByKey;
  if (map && typeof map === 'object' && !Array.isArray(map) && typeof (map as any)[key] === 'boolean') {
    return Boolean((map as any)[key]);
  }
  return true;
}
export function parseDateSafe(raw: unknown): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}
export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}
export function diffInCalendarDays(now: Date, past: Date): number {
  const a = startOfLocalDay(now).getTime();
  const b = startOfLocalDay(past).getTime();
  return Math.floor((a - b) / 86_400_000);
}
export function normalizeClientPhone(raw: unknown): string {
  return normalizePhone(raw);
}
export function normalizeClients(raw: unknown): ClientRow[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientRow[] = [];
  for (const item of raw) {
    const phone = normalizeClientPhone((item as any)?.phone);
    if (!phone) continue;
    const name = (item as any)?.name != null ? String((item as any).name).trim() : null;
    const lastVisitAt = (item as any)?.lastVisitAt != null ? String((item as any).lastVisitAt).trim() : null;
    const serviceHistory = Array.isArray((item as any)?.serviceHistory)
      ? (item as any).serviceHistory
          .map((e: any) => {
            const at = String(e?.at || '').trim();
            const serviceKey = e?.serviceKey != null ? String(e.serviceKey).trim() : null;
            if (!at) return null;
            return { at, serviceKey: serviceKey || null } as ClientServiceEvent;
          })
          .filter(Boolean)
      : [];

    out.push({
      phone,
      name: name || null,
      lastVisitAt: lastVisitAt || null,
      serviceHistory,
    });
  }
  return out;
}
export function normalizeInactiveDispatchLog(raw: unknown): InactiveDispatchLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: InactiveDispatchLogEntry[] = [];
  for (const item of raw) {
    const phone = normalizeClientPhone((item as any)?.phone);
    const days = Number((item as any)?.days);
    const lastVisitAt = String((item as any)?.lastVisitAt || '').trim();
    const sentAt = String((item as any)?.sentAt || '').trim();
    if (!phone || !Number.isFinite(days) || days < 1 || !lastVisitAt || !sentAt) continue;
    out.push({
      phone,
      days: Math.round(days),
      lastVisitAt,
      sentAt,
    });
  }
  return out;
}
export async function loadInactiveDispatchLog(companyId: string): Promise<InactiveDispatchLogEntry[]> {
  const row = await prisma.companySetting.findUnique({
    where: {
      companyId_settingKey: { companyId, settingKey: AGENDA_INACTIVE_LOG_SETTING_KEY },
    },
    select: { configValue: true },
  });

  return normalizeInactiveDispatchLog(row?.configValue);
}
export async function saveInactiveDispatchLog(companyId: string, entries: InactiveDispatchLogEntry[]): Promise<void> {
  await prisma.companySetting.upsert({
    where: {
      companyId_settingKey: { companyId, settingKey: AGENDA_INACTIVE_LOG_SETTING_KEY },
    },
    create: {
      companyId,
      settingKey: AGENDA_INACTIVE_LOG_SETTING_KEY,
      configValue: entries as any,
    },
    update: {
      configValue: entries as any,
    },
  });
}
export function getLastClientServiceEvent(client: ClientRow): ClientServiceEvent | null {
  const list = Array.isArray(client.serviceHistory) ? client.serviceHistory : [];
  if (!list.length) return null;
  return list[list.length - 1] || null;
}
