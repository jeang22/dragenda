import { prisma } from '../../infra/prisma';
import { listBarberServices, listBarberProfessionals } from '../agenda-config/barberRelationalCatalog.service';
import { tryOfferFreedBookingSlotToWaitlist } from '../agenda-waitlist/agendaWaitlistOffers.service';
import { rescheduleAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { ActiveBookingRow, AgendaProfessionalItem, AgendaServiceItem, CustomerByPhone } from './agendaWhatsAppAgent.types';
import { normalizeWorkingHourWithPause } from './agendaWhatsAppAgent.slots';
import { appLogger } from '../../infra/logger';
import { isInstagramKey } from '../channels/contactKey';

export function normalizePhone(raw: string) {
  if (isInstagramKey(raw)) return String(raw).trim();
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function buildPhoneCandidates(raw: unknown): string[] {
  if (isInstagramKey(raw)) return [];
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return [];

  const set = new Set<string>();
  const add = (v: string) => {
    const s = String(v || '').trim();
    if (s) set.add(s);
  };

  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;

  // base
  add(digits);
  add(local);
  if (local.length === 10 || local.length === 11) add(`55${local}`);

  // BR mobile variation: DDD (2) + 9 + 8 digits (11) vs DDD + 8 digits (10)
  const brVariants = new Set<string>();
  if (local.length === 11 && local[2] === '9') brVariants.add(local.slice(0, 2) + local.slice(3));
  if (local.length === 10) brVariants.add(local.slice(0, 2) + '9' + local.slice(2));
  for (const v of brVariants) {
    add(v);
    add(`55${v}`);
  }

  return Array.from(set);
}
export async function resolveAgendaCompanyId(explicitCompanyId?: string | null): Promise<string | null> {
  if (explicitCompanyId) return String(explicitCompanyId).trim();

  const envCompanyId = String(process.env.WHATSAPP_AGENDA_COMPANY_ID || '').trim();
  if (envCompanyId) return envCompanyId;

  const candidates = await prisma.company.findMany({
    where: { active: true, segment: { in: ['agenda', 'barbearia', 'studio', 'tatuagem'], mode: 'insensitive' } },
    select: { id: true },
    take: 2,
  });

  if (candidates.length === 1) return candidates[0].id;
  return null;
}
export function asAgendaServices(raw: unknown): AgendaServiceItem[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item: any) => {
      const id = String(item?.id || item?.key || '').trim();
      const name = String(item?.name || item?.nome || item?.title || '').trim();
      const durationMinutes = Number(item?.durationMinutes ?? item?.duracaoMinutos ?? item?.duration ?? 0);
      const price = Number(item?.price ?? item?.preco ?? item?.valor ?? 0);
      const enabledProfessionalIds = Array.isArray(item?.enabledProfessionalIds)
        ? item.enabledProfessionalIds.map((x: any) => String(x || '').trim()).filter(Boolean)
        : Array.isArray(item?.professionals)
          ? item.professionals.map((x: any) => String(x || '').trim()).filter(Boolean)
          : [];
      if (!id && !name) return null;
      return {
        id: id || name,
        name: name || id,
        durationMinutes: Number.isFinite(durationMinutes) ? Math.max(0, Math.round(durationMinutes)) : undefined,
        price: Number.isFinite(price) ? Math.max(0, price) : undefined,
        enabledProfessionalIds,
      } satisfies AgendaServiceItem;
    })
    .filter(Boolean) as AgendaServiceItem[];
}
export function asAgendaProfessionals(raw: unknown): AgendaProfessionalItem[] {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((item: any) => {
      const id = String(item?.id || item?.key || '').trim();
      const name = String(item?.name || item?.nome || item?.title || '').trim();
      const services = Array.isArray(item?.services) ? item.services.map((x: any) => String(x || '').trim()).filter(Boolean) : [];
      const workingHours = Array.isArray(item?.workingHours)
        ? (item.workingHours as any[])
            .flatMap((w: any) => normalizeWorkingHourWithPause(w))
            .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end)
        : [];
      if (!id && !name) return null;
      return {
        id: id || name,
        name: name || id,
        services,
        workingHours,
      } satisfies AgendaProfessionalItem;
    })
    .filter(Boolean) as AgendaProfessionalItem[];
}
export async function getAgendaServices(companyId: string): Promise<AgendaServiceItem[]> {
  const services = await listBarberServices(companyId);
  return asAgendaServices(services);
}
export async function getAgendaProfessionals(companyId: string): Promise<AgendaProfessionalItem[]> {
  const professionals = await listBarberProfessionals(companyId);
  return asAgendaProfessionals(professionals);
}
export async function getCustomerByPhone(companyId: string, phone: string): Promise<CustomerByPhone | null> {
  const phoneNorm = normalizePhone(phone);
  if (!phoneNorm) return null;
  return prisma.customer.findFirst({
    where: { companyId, phoneNorm },
    select: { id: true, name: true, phone: true, phoneNorm: true, email: true },
  });
}
export async function hasActiveBookingByPhone(companyId: string, phone: string): Promise<boolean> {
  const phoneNorm = normalizePhone(phone);
  if (!phoneNorm) return false;

  const since = new Date();
  since.setDate(since.getDate() - 1);

  const booking = await prisma.agendaTotemBooking.findFirst({
    where: {
      companyId,
      phone: phoneNorm,
      startsAt: { gte: since },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
    },
    select: { id: true },
  });

  return Boolean(booking);
}
export async function ensureCustomerAccount(params: { companyId: string; phone: string; name: string; password: string }) {
  const bcrypt = await import('bcrypt');
  const phoneNorm = String(params.phone || '').replace(/\D+/g, '');
  if (!phoneNorm) return null;

  const existing = await prisma.customer.findFirst({
    where: { companyId: params.companyId, phoneNorm } as any,
    select: { id: true },
  });
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(String(params.password || '').trim(), 10);
  return prisma.customer.create({
    data: {
      companyId: params.companyId,
      name: params.name,
      phone: params.phone,
      phoneNorm,
      passwordHash,
    } as any,
    select: { id: true },
  });
}
export async function getActiveBookingsByPhone(companyId: string, phone: string): Promise<ActiveBookingRow[]> {
  const phoneCandidates = buildPhoneCandidates(phone);

  const now = new Date();
  const start = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const rows = await prisma.agendaTotemBooking.findMany({
    where: {
      companyId,
      phone: { in: phoneCandidates },
      startsAt: { gte: start },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
    },
    orderBy: { startsAt: 'asc' },
    take: 5,
    select: {
      id: true,
      startsAt: true,
      serviceKey: true,
      professionalKey: true,
      customerName: true,
      status: true,
    },
  });
  return rows as unknown as ActiveBookingRow[];
}
export async function cancelBookingById(params: { companyId: string; phone: string; bookingId: string }) {
  const phoneCandidates = buildPhoneCandidates(params.phone);

  const row = await prisma.agendaTotemBooking.findFirst({
    where: {
      id: params.bookingId,
      companyId: params.companyId,
      phone: { in: phoneCandidates },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
    },
    select: { id: true, startsAt: true, serviceKey: true, professionalKey: true },
  });
  if (!row) return { ok: false as const, notFound: true as const };

  await prisma.agendaTotemBooking.update({
    where: { id: row.id },
    data: { status: 'CANCELLED' },
    select: { id: true },
  });

  try {
    if (row?.startsAt && row?.serviceKey) {
      await tryOfferFreedBookingSlotToWaitlist({
        companyId: params.companyId,
        startsAt: row.startsAt as any,
        serviceKey: String(row.serviceKey || '').trim() || null,
        professionalKey: row.professionalKey != null ? String(row.professionalKey || '').trim() || null : null,
      });
    }
  } catch (err) {
    appLogger.warn('[agenda-whatsapp] waitlist offer failed (cancel)', {
      companyId: params.companyId,
      bookingId: params.bookingId,
      err: err instanceof Error ? err.message : String(err),
    });
  }
  return { ok: true as const };
}
export async function rescheduleBookingById(params: {
  companyId: string;
  phone: string;
  bookingId: string;
  startsAt: Date;
  professionalKey: string | null;
  serviceKey: string | null;
}) {
  const phoneCandidates = buildPhoneCandidates(params.phone);

  const result = await rescheduleAgendaBooking({
    companyId: params.companyId,
    bookingId: params.bookingId,
    startsAt: params.startsAt,
    professionalKey: params.professionalKey ?? undefined,
    serviceKey: params.serviceKey,
    expectedPhones: phoneCandidates,
  });

  if (!result.ok && 'notFound' in result) return { ok: false as const, notFound: true as const };
  if (!result.ok && 'conflict' in result) return { ok: false as const, conflict: true as const };
  return { ok: true as const };
}
