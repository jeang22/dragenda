import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { prisma } from '../../infra/prisma';
import { z } from 'zod';
import { normalizeBirthDate } from './publicAgenda.format';

export const CUSTOMER_TOKEN_ISSUER = 'agenda_customer';
export type CustomerProfile = {
  id: string;
  name: string;
  birthDate?: string | null;
  createdAt?: string;
};
export function normalizeProfiles(raw: unknown): CustomerProfile[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomerProfile[] = [];
  for (const item of raw) {
    const id = String((item as any)?.id || '').trim();
    const name = String((item as any)?.name || '').trim();
    if (!id || !name) continue;
    const birthDate = normalizeBirthDate((item as any)?.birthDate);
    const createdAt = String((item as any)?.createdAt || '').trim();
    out.push({ id, name, birthDate, createdAt: createdAt || undefined });
  }
  // stable order by createdAt when present, otherwise insertion
  return out.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}
export function signCustomerToken(payload: { customerId: string; companyId: string }) {
  return jwt.sign(
    {
      sub: payload.customerId,
      customer_id: payload.customerId,
      company_id: payload.companyId,
      iss: CUSTOMER_TOKEN_ISSUER,
      role: 'agenda_customer',
    },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: '30d' }
  );
}
export async function getCustomerFromRequest(req: { headers: Record<string, unknown> }, companyId: string) {
  const authHeader = String(req.headers?.authorization || '').trim();
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as any;
    if (decoded?.iss !== CUSTOMER_TOKEN_ISSUER) return null;
    if (String(decoded?.company_id || '') !== companyId) return null;
    const customerId = String(decoded?.customer_id || decoded?.sub || '').trim();
    if (!customerId) return null;
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, phone: true, phoneNorm: true, email: true, emailNorm: true, active: true, details: true },
    });
    if (!customer || customer.active === false) return null;
    return customer;
  } catch (_err) {
    return null;
  }
}
export function normalizeBookingForCustomer(row: {
  id: string;
  startsAt: Date;
  status: string;
  serviceKey: string | null;
  professionalKey: string | null;
  customerName: string | null;
  createdAt: Date;
  metadata: any;
}) {
  const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? row.metadata : {};
  const attendeeName = String(meta?.attendee?.name || '').trim() || null;
  return {
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    status: String(row.status || '').trim() || 'PENDING',
    serviceKey: row.serviceKey,
    professionalKey: row.professionalKey,
    customerName: row.customerName,
    attendeeName,
    createdAt: row.createdAt.toISOString(),
  };
}
export async function getBookingRowForCustomer(params: { companyId: string; bookingId: string; customerId: string }) {
  const row = await prisma.agendaTotemBooking.findUnique({
    where: { id: params.bookingId },
    select: { id: true, companyId: true, status: true, metadata: true, startsAt: true, serviceKey: true, professionalKey: true },
  });
  if (!row || row.companyId !== params.companyId) return null;
  const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? (row.metadata as any) : {};
  const metaCustomerId = String(meta?.customerId || '').trim();
  if (!metaCustomerId || metaCustomerId !== params.customerId) return null;
  return { row, meta };
}
export const profileCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  birthDate: z.string().trim().min(4).max(20).optional().nullable(),
});
export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(20),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(120),
  birthDate: z.string().trim().min(4).max(20).optional().nullable(),
});
export const loginCustomerSchema = z.object({
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(1).max(120),
});
