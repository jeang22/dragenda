import { prisma } from '../../infra/prisma';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';
import { minutesToHHMM, normalizeDurationMinutes, parseHHMMToMinutes } from './publicAgenda.format';

export const PROFESSIONALS_KEY = 'agenda_professionals';
export const SERVICES_KEY = 'agenda_services';
export const UI_KEY = 'agenda_ui';
export const SITE_KEY = 'agenda_site';
export const BLOCKS_KEY = 'agenda_blocks';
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
export function normalizeBlocks(raw: any): Array<{ id: string; startsAt: string; endsAt: string; professionalKey: string | null }> {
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
      };
    })
    .filter(Boolean) as any;
}
export function hasBlockConflict(
  blocks: Array<{ id: string; startsAt: string; endsAt: string; professionalKey: string | null }>,
  startsAt: Date,
  endsAt: Date,
  professionalKey: string | null
) {
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return false;
  for (const b of blocks) {
    if (b.professionalKey && professionalKey && b.professionalKey !== professionalKey) continue;
    if (b.professionalKey && !professionalKey) continue;
    const bStart = new Date(b.startsAt).getTime();
    const bEnd = new Date(b.endsAt).getTime();
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) continue;
    if (startMs < bEnd && bStart < endMs) return true;
  }
  return false;
}
export async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, segment: true, active: true },
  });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  const segment = String(company.segment || '').trim().toLowerCase();
  if (!isAgendaOrAvaliacaoSegment(segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}
export function normalizeProfessionals(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const out: any[] = [];
  for (const p of raw) {
    const id = String((p as any)?.id || '').trim();
    const name = String((p as any)?.name || (p as any)?.nome || '').trim();
    const photoUrl = String((p as any)?.photoUrl || (p as any)?.foto || (p as any)?.avatarUrl || '').trim();
    const specialty = String((p as any)?.specialty || (p as any)?.especialidade || '').trim();
    const active = typeof (p as any)?.active === 'boolean' ? (p as any).active : true;
    const services = Array.isArray((p as any)?.services)
      ? (p as any).services.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [];
    const workingHours = normalizeWorkingHours((p as any)?.workingHours);

    if (!id || !name) continue;
    out.push({ id, name, photoUrl: photoUrl || null, specialty: specialty || null, active, services, workingHours });
  }
  return out;
}
export function normalizeWorkingHours(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ weekday: number; start: string; end: string }> = [];

  const getPause = (w: any) => {
    const pauseStart = String(
      w?.pauseStart ?? w?.breakStart ?? w?.pausaInicio ?? w?.inicioPausa ?? w?.almocoInicio ?? ''
    ).trim();
    const pauseEnd = String(
      w?.pauseEnd ?? w?.breakEnd ?? w?.pausaFim ?? w?.fimPausa ?? w?.almocoFim ?? ''
    ).trim();
    return { pauseStart: pauseStart || null, pauseEnd: pauseEnd || null };
  };

  for (const w of raw as any[]) {
    const weekday = Number((w as any)?.weekday);
    const start = String((w as any)?.start || '').trim();
    const end = String((w as any)?.end || '').trim();

    if (!Number.isFinite(weekday) || weekday < 0 || weekday > 6) continue;
    if (!start || !end) continue;

    const startMin = parseHHMMToMinutes(start);
    const endMin = parseHHMMToMinutes(end);
    if (startMin == null || endMin == null) continue;
    if (endMin <= startMin) continue;

    const { pauseStart, pauseEnd } = getPause(w);
    const pauseStartMin = pauseStart ? parseHHMMToMinutes(pauseStart) : null;
    const pauseEndMin = pauseEnd ? parseHHMMToMinutes(pauseEnd) : null;

    // If there's a valid pause inside the interval, split into two ranges.
    if (
      pauseStartMin != null &&
      pauseEndMin != null &&
      startMin < pauseStartMin &&
      pauseStartMin < pauseEndMin &&
      pauseEndMin < endMin
    ) {
      if (pauseStartMin > startMin) out.push({ weekday, start, end: minutesToHHMM(pauseStartMin) });
      if (pauseEndMin < endMin) out.push({ weekday, start: minutesToHHMM(pauseEndMin), end });
      continue;
    }

    out.push({ weekday, start, end });
  }

  return out;
}
export function normalizeServices(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const out: any[] = [];
  for (const s of raw) {
    const id = String((s as any)?.id || '').trim();
    const name = String((s as any)?.name || (s as any)?.nome || '').trim();
    if (!id || !name) continue;

    const imageUrl = String((s as any)?.imageUrl || (s as any)?.imagemUrl || (s as any)?.photoUrl || '').trim();
    const description = String((s as any)?.description || (s as any)?.descricao || '').trim();

    const category = String((s as any)?.category || (s as any)?.categoria || '').trim();
    const durationMinutes = Number((s as any)?.durationMinutes ?? (s as any)?.duracaoMinutos ?? (s as any)?.duration ?? 0);
    const price = Number((s as any)?.price ?? (s as any)?.preco ?? 0);
    const active = typeof (s as any)?.active === 'boolean' ? (s as any).active : true;

    const channels = {
      site: typeof (s as any)?.channels?.site === 'boolean' ? (s as any).channels.site : true,
      totem: typeof (s as any)?.channels?.totem === 'boolean' ? (s as any).channels.totem : true,
      ai: typeof (s as any)?.channels?.ai === 'boolean' ? (s as any).channels.ai : true,
    };

    const enabledProfessionalIds = Array.isArray((s as any)?.enabledProfessionalIds)
      ? (s as any).enabledProfessionalIds.map((x: any) => String(x || '').trim()).filter(Boolean)
      : Array.isArray((s as any)?.professionals)
        ? (s as any).professionals.map((x: any) => String(x || '').trim()).filter(Boolean)
        : [];

    const depEnabled = Boolean((s as any)?.deposit?.enabled);
    const depType = (s as any)?.deposit?.type === 'fixed' ? 'fixed' : 'percent';
    const depValue = Number((s as any)?.deposit?.value ?? 0);
    const deposit = depEnabled
      ? { enabled: true, type: depType, value: Number.isFinite(depValue) ? Math.max(0, depValue) : 0 }
      : { enabled: false };

    out.push({
      id,
      name,
      description: description || null,
      imageUrl: imageUrl || null,
      category: category || null,
      durationMinutes: Number.isFinite(durationMinutes) ? Math.max(0, Math.round(durationMinutes)) : 0,
      price: Number.isFinite(price) ? Math.max(0, price) : 0,
      enabledProfessionalIds,
      deposit,
      channels,
      active,
    });
  }
  return out;
}
export function findRawServiceByKey(raw: unknown, serviceKey: string) {
  const key = String(serviceKey || '').trim();
  if (!key) return null;
  const list = Array.isArray(raw) ? (raw as any[]) : [];
  return list.find((s) => String(s?.id || '').trim() === key) || null;
}
