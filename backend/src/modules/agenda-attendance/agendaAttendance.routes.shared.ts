import { type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaSegment } from '../../utils/segment';
import { z } from 'zod';
import { AgendaBlock } from './agendaAttendance.routes.types';

export function normalizePhoneForCouponCompare(raw: unknown): string {
  const digits = String(raw ?? '')
    .replace(/\D+/g, '')
    .trim()
    .replace(/^0+/, '');

  // Compat BR: aceita com/sem DDI 55 quando o número está no formato 55 + (10 ou 11 dígitos)
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits.slice(2);

  return digits;
}
export const ATTENDANCES_KEY = 'agenda_attendances';
export const BLOCKS_KEY = 'agenda_blocks';
export function isMissingTableError(err: unknown) {
  const code = (err as any)?.code;
  const metaCode = (err as any)?.meta?.code;
  return code === 'P2021' || metaCode === '42P01';
}
export function bookingLockKey(companyId: string, startsAt: Date, endsAt: Date) {
  return `agenda-booking:${companyId}:${startsAt.toISOString().slice(0, 10)}:${endsAt.toISOString().slice(0, 10)}`;
}
export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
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
  ].includes(role);
}
export function normalizePhoneDigits(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function getMetaRoot(metadata: any): any {
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
}
export function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + Math.max(0, minutes) * 60000);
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
        reason: b?.reason != null ? String(b.reason).trim() || null : null,
        createdAt: b?.createdAt ? new Date(b.createdAt).toISOString() : new Date().toISOString(),
        createdBy: b?.createdBy != null ? String(b.createdBy).trim() || null : null,
      } satisfies AgendaBlock;
    })
    .filter(Boolean) as AgendaBlock[];
}
export async function getSettingArray(companyId: string, key: string): Promise<any[]> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: key } },
    select: { configValue: true },
  });
  return Array.isArray(row?.configValue) ? (row?.configValue as any[]) : [];
}
export async function saveSettingArray(companyId: string, key: string, value: any[]) {
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: key } },
    create: { companyId, settingKey: key, configValue: value as any },
    update: { configValue: value as any },
  });
}
export const bookingCreateSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  customerEmail: z.string().trim().email().optional().nullable(),
  startsAt: z.string().trim().min(1),
  serviceKey: z.string().trim().max(120).optional().nullable(),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  customerName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  confirm: z.boolean().optional().default(true),
  sendWhatsappConfirmation: z.boolean().optional().default(true),
  sendEmailConfirmation: z.boolean().optional().default(true),
});
export const bookingCancelSchema = z.object({
  reason: z.string().trim().max(200).optional().nullable(),
});
export const blockSchema = z.object({
  startsAt: z.string().trim().min(1),
  endsAt: z.string().trim().min(1),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  reason: z.string().trim().max(200).optional().nullable(),
});
export const rescheduleSchema = z.object({
  startsAt: z.string().trim().min(1),
  professionalKey: z.string().trim().max(120).optional().nullable(),
});
export const startSchema = z.object({
  bookingId: z.string().trim().min(1),
});
export const finishSchema = z.object({
  attendanceId: z.string().trim().min(1),
  baseServiceKey: z.string().trim().min(1).optional().nullable(),
  couponCode: z.string().trim().max(50).optional().nullable(),
  forceCouponPhoneMismatch: z.boolean().optional().default(false),
  useLoyaltyReward: z.boolean().optional().default(false),
  extraServices: z
    .array(
      z.object({
        serviceKey: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(50).optional().default(1),
      })
    )
    .optional()
    .default([]),
  extraProducts: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(999),
      })
    )
    .optional()
    .default([]),
});
