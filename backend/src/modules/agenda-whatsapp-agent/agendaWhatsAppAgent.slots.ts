import { prisma } from '../../infra/prisma';
import { makeDateInAppTimeZone, getPartsInAppTimeZone } from '../../config/timezone';
import { AgendaBlock, AgendaProfessionalItem, AgendaServiceItem } from './agendaWhatsAppAgent.types';

export function timeToMinutes(t: string) {
  const [h, m] = String(t || '').split(':').map((v) => Number(v));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}
export function minutesToTimeStr(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export function filterSlotsByPicks(params: {
  slots: string[];
  date: string; // DD/MM/YYYY
  serviceDurationMinutes: number;
  picks: Array<{ date: string; time: string; durationMinutes: number }>;
}) {
  const slots = Array.isArray(params.slots) ? params.slots : [];
  const targetDate = params.date;
  const duration = Math.max(1, Number(params.serviceDurationMinutes) || 60);
  const dayPicks = (params.picks || []).filter((p) => p.date === targetDate);
  if (!dayPicks.length) return slots;

  const pickIntervals = dayPicks
    .map((p) => {
      const start = timeToMinutes(p.time);
      if (start == null) return null;
      const dur = Math.max(1, Number(p.durationMinutes) || 60);
      return { start, end: start + dur };
    })
    .filter(Boolean) as Array<{ start: number; end: number }>;

  return slots.filter((t) => {
    const start = timeToMinutes(t);
    if (start == null) return false;
    const end = start + duration;
    return !pickIntervals.some((p) => start < p.end && p.start < end);
  });
}
export function intervalsOverlap(aStart: number, aDur: number, bStart: number, bDur: number) {
  const aEnd = aStart + Math.max(1, aDur);
  const bEnd = bStart + Math.max(1, bDur);
  return aStart < bEnd && bStart < aEnd;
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
export function hasBlockConflict(blocks: AgendaBlock[], startsAt: Date, professionalKey: string | null) {
  const startMs = startsAt.getTime();
  for (const b of blocks) {
    if (b.professionalKey && professionalKey && b.professionalKey !== professionalKey) continue;
    if (b.professionalKey && !professionalKey) continue;
    const bStart = new Date(b.startsAt).getTime();
    const bEnd = new Date(b.endsAt).getTime();
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) continue;
    if (startMs >= bStart && startMs < bEnd) return true;
  }
  return false;
}
export async function getAgendaCompanyWorkingHours(companyId: string) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: 'agenda_site' } },
    select: { configValue: true },
  });
  const raw = (row?.configValue as any)?.workingHours;
  if (!Array.isArray(raw)) return [] as Array<{ weekday: number; start: string; end: string }>;
  return (raw as any[])
    .flatMap((w: any) => normalizeWorkingHourWithPause(w))
    .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end);
}
export function parseHHMMToMinutesLocal(raw: unknown): number | null {
  const v = String(raw ?? '').trim();
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(v);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}
export function normalizeWorkingHourWithPause(w: any): Array<{ weekday: number; start: string; end: string }> {
  const weekday = Number(w?.weekday);
  const start = String(w?.start || '').trim();
  const end = String(w?.end || '').trim();
  if (!Number.isFinite(weekday) || weekday < 0 || weekday > 6) return [];
  if (!start || !end) return [];

  const startMin = parseHHMMToMinutesLocal(start);
  const endMin = parseHHMMToMinutesLocal(end);
  if (startMin == null || endMin == null) return [];
  if (endMin <= startMin) return [];

  const pauseStart = String(w?.pauseStart ?? w?.breakStart ?? w?.pausaInicio ?? w?.inicioPausa ?? w?.almocoInicio ?? '').trim() || null;
  const pauseEnd = String(w?.pauseEnd ?? w?.breakEnd ?? w?.pausaFim ?? w?.fimPausa ?? w?.almocoFim ?? '').trim() || null;
  const pauseStartMin = pauseStart ? parseHHMMToMinutesLocal(pauseStart) : null;
  const pauseEndMin = pauseEnd ? parseHHMMToMinutesLocal(pauseEnd) : null;

  if (
    pauseStartMin != null &&
    pauseEndMin != null &&
    startMin < pauseStartMin &&
    pauseStartMin < pauseEndMin &&
    pauseEndMin < endMin
  ) {
    const out: Array<{ weekday: number; start: string; end: string }> = [];
    if (pauseStartMin > startMin) out.push({ weekday, start, end: minutesToTime(pauseStartMin) });
    if (pauseEndMin < endMin) out.push({ weekday, start: minutesToTime(pauseEndMin), end });
    return out;
  }

  return [{ weekday, start, end }];
}
export async function getAgendaBlocks(companyId: string): Promise<AgendaBlock[]> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: 'agenda_blocks' } },
    select: { configValue: true },
  });
  const raw = Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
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
export function minutesOf(time: string) {
  const [h, m] = String(time || '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}
export function minutesToTime(minutes: number) {
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = Math.floor(minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}
export async function getAvailableSlots(params: {
  companyId: string;
  service: AgendaServiceItem;
  professional: AgendaProfessionalItem;
  date: { day: number; month: number; year: number };
  services: AgendaServiceItem[];
}) {
  const { companyId, service, professional, date, services } = params;
  const weekday = new Date(date.year, date.month - 1, date.day).getDay();
  const companyHours = await getAgendaCompanyWorkingHours(companyId);
  const professionalHours = professional.workingHours || [];

  const profRanges = professionalHours.filter((w) => w.weekday === weekday);
  const compRanges = companyHours.filter((w) => w.weekday === weekday);

  let ranges: Array<{ start: string; end: string }> = [];
  if (profRanges.length && compRanges.length) {
    for (const p of profRanges) {
      for (const c of compRanges) {
        const start = Math.max(minutesOf(p.start), minutesOf(c.start));
        const end = Math.min(minutesOf(p.end), minutesOf(c.end));
        if (end > start) ranges.push({ start: minutesToTime(start), end: minutesToTime(end) });
      }
    }
  } else if (profRanges.length) {
    ranges = profRanges.map((r) => ({ start: r.start, end: r.end }));
  } else if (compRanges.length) {
    ranges = compRanges.map((r) => ({ start: r.start, end: r.end }));
  }

  const duration = Math.max(0, service.durationMinutes || 30);
  const step = 30;

  const dayStart = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 0, minute: 0, second: 0 });
  const dayEnd = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 23, minute: 59, second: 59 });

  const bookings = await prisma.agendaTotemBooking.findMany({
    where: {
      companyId,
      startsAt: { gte: dayStart, lte: dayEnd },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
      OR: [{ professionalKey: professional.id }, { professionalKey: null }],
    },
    select: { startsAt: true, serviceKey: true, metadata: true },
  });

  const blocks = await getAgendaBlocks(companyId);
  const blocksForDay = blocks
    .filter((b) => {
      if (b.professionalKey && b.professionalKey !== professional.id) return false;
      const bStart = new Date(b.startsAt);
      const bEnd = new Date(b.endsAt);
      const dayStart = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 0, minute: 0, second: 0 });
      const dayEnd = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 23, minute: 59, second: 59 });
      return bEnd >= dayStart && bStart <= dayEnd;
    })
    .map((b) => {
      const partsStart = getPartsInAppTimeZone(new Date(b.startsAt));
      const partsEnd = getPartsInAppTimeZone(new Date(b.endsAt));
      const start = partsStart.hour * 60 + partsStart.minute;
      const end = partsEnd.hour * 60 + partsEnd.minute;
      return { start, end };
    })
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start);

  const serviceMap = new Map<string, AgendaServiceItem>();
  for (const s of services) serviceMap.set(s.id, s);

  const occupied = bookings.map((b) => {
    const parts = getPartsInAppTimeZone(b.startsAt);
    const start = parts.hour * 60 + parts.minute;
    const svc = b.serviceKey && serviceMap.get(String(b.serviceKey)) ? serviceMap.get(String(b.serviceKey)) : undefined;
    const override = Number((b.metadata as { durationMinutes?: unknown } | null)?.durationMinutes);
    const dur = Number.isInteger(override) && override >= 5 && override <= 720 ? override : Math.max(0, svc?.durationMinutes || duration || 30);
    return { start, end: start + dur };
  });

  const nowParts = getPartsInAppTimeZone(new Date());
  const isToday = nowParts.day === date.day && nowParts.month === date.month && nowParts.year === date.year;
  const nowMinutes = nowParts.hour * 60 + nowParts.minute;

  const slots: string[] = [];
  if (!ranges.length) {
    const fallback = ['09:00','09:30','10:00','10:30','11:00','11:30','14:00','14:30','15:00','15:30','16:00','16:30','17:00','17:30'];
    return fallback.filter((t) => !isToday || minutesOf(t) >= nowMinutes);
  }

  for (const r of ranges) {
    const start = minutesOf(r.start);
    const end = minutesOf(r.end);
    // Business rule: end time is inclusive for booking start times (ex: 08:00–20:00 allows 20:00).
    for (let t = start; t <= end; t += step) {
      if (isToday && t < nowMinutes) continue;
      const overlaps = occupied.some((o) => t < o.end && t + duration > o.start);
      const blocked = blocksForDay.some((o) => t < o.end && t + duration > o.start);
      if (!overlaps && !blocked) slots.push(minutesToTime(t));
    }
  }

  return Array.from(new Set(slots));
}
export async function pickLeastBusyProfessional(params: {
  companyId: string;
  professionals: AgendaProfessionalItem[];
  date: { day: number; month: number; year: number };
}) {
  const { companyId, professionals, date } = params;
  if (professionals.length <= 1) return professionals[0] || null;

  const dayStart = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 0, minute: 0, second: 0 });
  const dayEnd = makeDateInAppTimeZone({ year: date.year, month: date.month, day: date.day, hour: 23, minute: 59, second: 59 });

  const bookings = await prisma.agendaTotemBooking.findMany({
    where: {
      companyId,
      startsAt: { gte: dayStart, lte: dayEnd },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
      professionalKey: { not: null },
    },
    select: { professionalKey: true },
  });

  const counts = new Map<string, number>();
  for (const p of professionals) counts.set(p.id, 0);
  for (const b of bookings) {
    const key = String(b.professionalKey || '');
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  let best = professionals[0];
  let bestCount = counts.get(best.id) ?? 0;
  for (const p of professionals) {
    const c = counts.get(p.id) ?? 0;
    if (c < bestCount) {
      best = p;
      bestCount = c;
    }
  }
  return best;
}
export async function getProfessionalsAvailabilityForDate(params: {
  companyId: string;
  service: AgendaServiceItem;
  professionals: AgendaProfessionalItem[];
  date: { day: number; month: number; year: number };
  services: AgendaServiceItem[];
}) {
  const availability: Array<{ professional: AgendaProfessionalItem; slots: string[] }> = [];
  for (const p of params.professionals) {
    const slots = await getAvailableSlots({
      companyId: params.companyId,
      service: params.service,
      professional: p,
      date: params.date,
      services: params.services,
    });
    if (slots.length) availability.push({ professional: p, slots });
  }
  return availability;
}
