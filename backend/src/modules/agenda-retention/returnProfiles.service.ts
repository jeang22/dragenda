import { prisma } from '../../infra/prisma';
import { getPartsInAppTimeZone, makeDateInAppTimeZone } from '../../config/timezone';
import { buildReturnProfiles, type ReturnProfile, type VisitRow } from './returnInterval';

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKeyInAppTimeZone(d: Date): string {
  const p = getPartsInAppTimeZone(d);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Instante de uma hora do dia (fuso do app) para uma chave 'AAAA-MM-DD'. */
export function dayKeyAt(key: string, hour: number): Date {
  const [year, month, day] = key.split('-').map(Number);
  return makeDateInAppTimeZone({ year, month, day, hour, minute: 0 });
}

/** Mesmo formato de AgendaTotemBooking.phone / Customer.phoneNorm: dígitos, sem 55 quando sobra DDD+número. */
export function normalizeVisitPhone(raw: unknown): string | null {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits.length >= 10 ? digits : null;
}

/** Perfis de retorno a partir dos atendimentos fechados dos últimos 12 meses. */
export async function loadReturnProfiles(companyId: string, now: Date, fallbackDays: number): Promise<ReturnProfile[]> {
  const since = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const attendances = await prisma.agendaAttendance.findMany({
    where: { companyId, status: 'closed', startedAt: { gte: since }, phone: { not: null } },
    select: {
      phone: true,
      customerName: true,
      startedAt: true,
      endedAt: true,
      services: { select: { serviceKey: true, lineType: true }, orderBy: { createdAt: 'asc' } },
    },
  });
  const rows: VisitRow[] = [];
  for (const a of attendances) {
    const phone = normalizeVisitPhone(a.phone);
    if (!phone) continue;
    const base = a.services.find((s) => s.lineType === 'base') ?? a.services[0];
    rows.push({
      phone,
      dayKey: dayKeyInAppTimeZone(a.endedAt ?? a.startedAt),
      name: String(a.customerName || '').trim() || null,
      serviceKey: base?.serviceKey ?? null,
    });
  }
  return buildReturnProfiles(rows, fallbackDays);
}
