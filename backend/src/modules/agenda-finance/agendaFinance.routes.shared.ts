import { type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaSegment } from '../../utils/segment';
import { getPartsInAppTimeZone, makeDateInAppTimeZone } from '../../config/timezone';

export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}
export async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  if (!isAgendaSegment(company.segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}
export function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
    'clinic_admin',
    'super_admin',
    'superadmin',
    'master_admin',
    'franchise_admin',
    'company_manager',
  ].includes(String(role || ''));
}
export async function upsertCompanySettingValue(companyId: string, settingKey: string, value: any) {
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey } },
    create: { companyId, settingKey, configValue: value },
    update: { configValue: value },
  });
}
export function newId() {
  // UUID v4 simple
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
export function addMonthsClampedUtc(base: Date, addMonths: number) {
  const baseYear = base.getUTCFullYear();
  const baseMonth = base.getUTCMonth();
  const baseDay = base.getUTCDate();
  const hh = base.getUTCHours();
  const mm = base.getUTCMinutes();
  const ss = base.getUTCSeconds();
  const ms = base.getUTCMilliseconds();

  const totalMonths = baseMonth + addMonths;
  const year = baseYear + Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0, hh, mm, ss, ms)).getUTCDate();
  const day = Math.min(baseDay, lastDay);
  return new Date(Date.UTC(year, month, day, hh, mm, ss, ms));
}
export function computeInstallmentAmounts(totalOrPer: number, count: number, amountMode: 'per' | 'total') {
  if (amountMode === 'per') return Array.from({ length: count }, () => totalOrPer);

  const totalCents = Math.round(totalOrPer * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;

  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const cents = baseCents + (i < remainder ? 1 : 0);
    out.push(cents / 100);
  }
  return out;
}
export function parseMonthYear(q: any) {
  const rawMonth = Math.floor(Number(q.month || 0) || 0);
  const rawYear = Math.floor(Number(q.year || 0) || 0);
  if (rawMonth < 1 || rawMonth > 12 || rawYear < 2000 || rawYear > 2100) {
    const now = getPartsInAppTimeZone(new Date());
    return { month: now.month, year: now.year };
  }
  return { month: rawMonth, year: rawYear };
}
export function parseYear(q: any) {
  const year = Math.min(Math.max(Math.floor(Number(q.year || 0) || 0), 2000), 2100);
  return year || new Date().getFullYear();
}
export function getMonthStartEnd(month: number, year: number) {
  // Mês no fuso do negócio (America/Sao_Paulo), não no do servidor.
  const start = makeDateInAppTimeZone({ year, month, day: 1, hour: 0, minute: 0, second: 0 });
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const end = new Date(makeDateInAppTimeZone({ ...nextMonth, day: 1, hour: 0, minute: 0, second: 0 }).getTime() - 1);
  return { start, end };
}
