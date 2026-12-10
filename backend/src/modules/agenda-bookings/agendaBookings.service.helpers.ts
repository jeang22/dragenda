import { incrementMetric } from '../../infra/observability';
import { type AgendaClientOrigin } from '../agenda-crm/agendaCrm';
import { AgendaBlock, AgendaBookingOrigin, Tx } from './agendaBookings.service.types';

export const agendaBookingHardeningSmokeStats = {
  createRetries: 0,
  rescheduleRetries: 0,
  reset() {
    this.createRetries = 0;
    this.rescheduleRetries = 0;
  },
};
export function countRetry(operation: 'create' | 'reschedule') {
  if (operation === 'create') agendaBookingHardeningSmokeStats.createRetries += 1;
  else agendaBookingHardeningSmokeStats.rescheduleRetries += 1;
  incrementMetric('agenda_booking_serialization_retries', { operation });
}
export function bookingLockKey(companyId: string, startsAt: Date, endsAt: Date) {
  // Coarse per-company/day lock. It is intentionally conservative because bookings with
  // professionalKey=null block every professional and service duration is dynamic.
  const first = startsAt.toISOString().slice(0, 10);
  const last = endsAt.toISOString().slice(0, 10);
  return `agenda-booking:${companyId}:${first}:${last}`;
}
export async function lockBookingWindow(tx: Tx, companyId: string, startsAt: Date, endsAt: Date) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bookingLockKey(companyId, startsAt, endsAt)}, 0))`;
}
export function bookingResourceLockKey(companyId: string, professionalKey: string | null, startsAt: Date, endsAt: Date) {
  const first = startsAt.toISOString().slice(0, 10);
  const last = endsAt.toISOString().slice(0, 10);
  const resource = professionalKey ? professionalKey : '__any_professional__';
  return `agenda-booking-resource:${companyId}:${resource}:${first}:${last}`;
}
export async function lockBookingResource(tx: Tx, companyId: string, professionalKey: string | null, startsAt: Date, endsAt: Date) {
  // Take a coarse tenant/day lock plus a resource lock. The coarse lock protects
  // bookings with professionalKey=null, which semantically block every professional.
  await lockBookingWindow(tx, companyId, startsAt, endsAt);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bookingResourceLockKey(companyId, professionalKey, startsAt, endsAt)}, 0))`;
}
export function toNumber(raw: unknown, fallback = 0) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
export function normalizeDurationMinutes(raw: unknown): number {
  const n = Math.round(toNumber(raw, 0));
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.max(5, n);
}
/** Duração de um agendamento: `metadata.durationMinutes` (sessão de orçamento) vence a duração do serviço. */
export function bookingDurationMinutes(
  row: { serviceKey?: string | null; metadata?: unknown },
  serviceDurationMap: Map<string, number>,
  fallback = 30,
): number {
  const override = Number((row.metadata as { durationMinutes?: unknown } | null | undefined)?.durationMinutes);
  if (Number.isInteger(override) && override >= 5 && override <= 720) return override;
  const key = row.serviceKey ? String(row.serviceKey).trim() : '';
  const fromService = key ? serviceDurationMap.get(key) : undefined;
  return fromService ?? normalizeDurationMinutes(fallback);
}

export function buildServiceDurationMap(raw: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const list = Array.isArray(raw) ? (raw as any[]) : [];
  for (const s of list) {
    const id = String(s?.id || '').trim();
    if (!id) continue;
    const duration = normalizeDurationMinutes(s?.durationMinutes ?? s?.duracaoMinutos ?? s?.duration);
    out.set(id, duration);
  }
  return out;
}
export async function buildServiceDurationMapForCompany(tx: Tx, companyId: string): Promise<Map<string, number>> {
  const relational = new Map<string, number>();
  try {
    const rows = await tx.barberService.findMany({
      where: { companyId },
      select: { legacyId: true, durationMinutes: true },
    });
    for (const row of rows) {
      const id = String(row.legacyId || '').trim();
      if (id) relational.set(id, normalizeDurationMinutes(row.durationMinutes));
    }
  } catch {
    // Older deployments may not have barber_services yet.
  }
  if (relational.size > 0) return relational;

  const servicesRow = await tx.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: 'agenda_services' } },
    select: { configValue: true },
  });
  return buildServiceDurationMap(servicesRow?.configValue);
}
export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + Math.max(0, minutes) * 60000);
}
export function normalizePhoneDigits(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  // BR: aceitar com ou sem DDI 55 (ex: 5585... == 85...)
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function normalizeOrigin(origin?: AgendaBookingOrigin): { bookingOrigin: string; clientOrigin: AgendaClientOrigin } {
  const raw = String(origin || '').trim().toLowerCase();
  if (raw === 'whatsapp_booking') return { bookingOrigin: 'whatsapp', clientOrigin: 'ai_booking' };
  if (raw === 'manual_booking') return { bookingOrigin: 'manual', clientOrigin: 'site_booking' };
  if (raw === 'site_booking') return { bookingOrigin: 'site', clientOrigin: 'site_booking' };
  if (raw === 'ai_booking') return { bookingOrigin: 'ai', clientOrigin: 'ai_booking' };
  return { bookingOrigin: 'totem', clientOrigin: 'totem_booking' };
}
export function normalizeBlocks(raw: any): AgendaBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((b: any) => {
      const id = String(b?.id || '').trim();
      const startsAt = String(b?.startsAt || '').trim();
      const endsAt = String(b?.endsAt || '').trim();
      if (!id || !startsAt || !endsAt) return null;
      const startDate = new Date(startsAt);
      const endDate = new Date(endsAt);
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
      if (endDate <= startDate) return null;
      return {
        id,
        startsAt: startDate.toISOString(),
        endsAt: endDate.toISOString(),
        professionalKey: b?.professionalKey != null ? String(b.professionalKey).trim() || null : null,
      } satisfies AgendaBlock;
    })
    .filter(Boolean) as AgendaBlock[];
}
export function hasBlockConflict(blocks: AgendaBlock[], startsAt: Date, endsAt: Date, professionalKey: string | null) {
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return false;
  for (const b of blocks) {
    if (b.professionalKey && professionalKey && b.professionalKey !== professionalKey) continue;
    if (b.professionalKey && !professionalKey) continue;
    const bStart = new Date(b.startsAt).getTime();
    const bEnd = new Date(b.endsAt).getTime();
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) continue;
    // overlap check: [start,end) vs [bStart,bEnd)
    if (startMs < bEnd && bStart < endMs) return true;
  }
  return false;
}
