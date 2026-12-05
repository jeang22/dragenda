import { type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaSegment } from '../../utils/segment';
import crypto from 'crypto';
import { z } from 'zod';

export const COUPON_AFTER_REVIEW_SETTING_KEY = 'agenda_coupon_after_review';
export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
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
  ].includes(role);
}
export function normalizeCode(raw: unknown) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9_-]+/g, '');
}
export function normalizePhoneForCouponCompare(raw: unknown): string {
  const digits = String(raw ?? '')
    .replace(/\D+/g, '')
    .trim()
    .replace(/^0+/, '');

  // Compat BR: aceita com/sem DDI 55 quando o número está no formato 55 + (10 ou 11 dígitos)
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits.slice(2);

  return digits;
}
export function randomCode() {
  // 8 chars (base32-ish) to avoid ambiguous chars.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
export function pickString(obj: any, key: string): string | null {
  try {
    const v = obj && typeof obj === 'object' ? obj[key] : null;
    const s = String(v ?? '').trim();
    return s || null;
  } catch {
    return null;
  }
}
export function normalizeDigits(raw: unknown) {
  return String(raw ?? '').replace(/\D+/g, '').trim();
}
export const upsertCouponAfterReviewSchema = z.object({
  enabled: z.coerce.boolean().optional().default(false),
  percent: z.coerce.number().int().min(1).max(95).optional().default(10),
});
export const createSchema = z.object({
  code: z.string().trim().min(0).max(50).optional().nullable(),
  percent: z.number().int().min(1).max(95),
  maxRedemptions: z.number().int().min(1).max(100000).optional().nullable(),
  active: z.boolean().optional().default(true),
  source: z.enum(['manual', 'campaign']).optional().nullable(),
  campaignId: z.string().trim().max(120).optional().nullable(),
});
export const validateSchema = z.object({
  code: z.string().trim().min(1).max(50),
  total: z.number().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
});
export const updateSchema = z.object({
  active: z.boolean().optional(),
  maxRedemptions: z.number().int().min(1).max(100000).optional().nullable(),
});
