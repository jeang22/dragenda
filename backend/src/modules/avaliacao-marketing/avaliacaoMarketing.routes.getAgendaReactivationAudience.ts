import { prisma } from '../../infra/prisma';
import { AgendaReactivationAudienceItem } from './avaliacaoMarketing.routes.types';

export const AGENDA_ATTENDANCES_KEY = 'agenda_attendances';
export function normalizePhoneForAudience(raw: unknown) {
  const digits = String(raw ?? '')
    .replace(/\D+/g, '')
    .trim();
  if (!digits) return null;
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export async function getAgendaReactivationAudience(companyId: string, opts: { inactiveDays: number }) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: AGENDA_ATTENDANCES_KEY } },
    select: { configValue: true },
  });

  const raw = row?.configValue;
  const list = Array.isArray(raw) ? raw : [];
  const byPhone = new Map<string, { phoneNorm: string; phone: string; name: string | null; lastAt: Date }>();

  for (const a of list as any[]) {
    const phoneNorm = normalizePhoneForAudience(a?.phone);
    if (!phoneNorm) continue;

    const startedAtRaw = a?.startedAt != null ? String(a.startedAt).trim() : '';
    if (!startedAtRaw) continue;
    const startedAt = new Date(startedAtRaw);
    if (Number.isNaN(startedAt.getTime())) continue;

    const nameRaw = a?.customerName != null ? String(a.customerName).trim() : a?.name != null ? String(a.name).trim() : '';
    const name = nameRaw ? nameRaw : null;

    const existing = byPhone.get(phoneNorm);
    if (!existing || startedAt > existing.lastAt) {
      byPhone.set(phoneNorm, { phoneNorm, phone: phoneNorm, name, lastAt: startedAt });
    } else if (!existing.name && name) {
      existing.name = name;
    }
  }

  const now = Date.now();
  const inactiveDays = Math.max(0, Math.floor(Number(opts.inactiveDays) || 0));

  const items: AgendaReactivationAudienceItem[] = [];
  for (const v of byPhone.values()) {
    const daysInactive = Math.floor((now - v.lastAt.getTime()) / (24 * 60 * 60 * 1000));
    if (inactiveDays > 0 && daysInactive < inactiveDays) continue;
    items.push({ ...v, daysInactive });
  }

  items.sort((a, b) => {
    if (b.daysInactive !== a.daysInactive) return b.daysInactive - a.daysInactive;
    return a.lastAt.getTime() - b.lastAt.getTime();
  });

  return items;
}
