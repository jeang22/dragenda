import { sendAgendaBookingConfirmations } from '../agenda-notifications/agendaBookingConfirmations.service';
import { tryOfferFreedBookingSlotToWaitlist } from '../agenda-waitlist/agendaWaitlistOffers.service';
import { listBarberServices, listBarberProfessionals } from '../agenda-config/barberRelationalCatalog.service';
import { prisma } from '../../infra/prisma';
import { getPartsInAppTimeZone } from '../../config/timezone';
import { z } from 'zod';
import { SITE_KEY, normalizeWorkingHours } from './publicAgenda.catalog';
import { parseHHMMToMinutes, toFiniteNumber } from './publicAgenda.format';
import { appLogger } from '../../infra/logger';

export async function sendPublicAgendaBookingConfirmations(params: {
  companyId: string;
  bookingId: string;
  customerEmail: string | null;
}): Promise<{ whatsappSent: boolean; whatsappReason?: string; emailSent: boolean; emailReason?: string }> {
  return sendAgendaBookingConfirmations({
    companyId: params.companyId,
    bookingId: params.bookingId,
    customerEmail: params.customerEmail,
    sendWhatsapp: true,
    sendEmail: true,
  });
}
/** Horário que vagou (cancelamento ou remarcação): oferece à fila de espera, sem nunca falhar a requisição. */
export async function offerFreedSlot(companyId: string, slot: { startsAt: Date; serviceKey: string | null; professionalKey: string | null }) {
  try {
    await tryOfferFreedBookingSlotToWaitlist({
      companyId,
      startsAt: slot.startsAt,
      serviceKey: slot.serviceKey ? String(slot.serviceKey).trim() || null : null,
      professionalKey: slot.professionalKey ? String(slot.professionalKey).trim() || null : null,
    });
  } catch (err) {
    appLogger.warn('[public-agenda] waitlist offer failed', { companyId, err: err instanceof Error ? err.message : String(err) });
  }
}
/**
 * Regras do site público no servidor (o front só esconde o que não pode, não é barreira):
 * serviço e profissional existentes e ativos, profissional habilitado para o serviço e horário
 * inteiro dentro do expediente (profissional ∩ empresa, como o site calcula).
 * Retorna a mensagem de erro, ou null quando pode agendar.
 */
export async function validateBookable(
  companyId: string,
  serviceKey: string | null | undefined,
  professionalKey: string | null | undefined,
  startsAt: Date,
  opts: { openIfNoHours?: boolean } = {}
): Promise<string | null> {
  const sKey = String(serviceKey || '').trim();
  const pKey = String(professionalKey || '').trim();

  const [services, professionals, siteRow] = await Promise.all([
    sKey ? listBarberServices(companyId) : Promise.resolve([] as any[]),
    listBarberProfessionals(companyId),
    prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true },
    }),
  ]);

  const service: any = sKey ? (services as any[]).find((x) => String(x.id) === sKey) : null;
  if (sKey && (!service || service.active === false || service.channels?.site === false)) return 'Serviço indisponível.';

  const pro: any = pKey ? (professionals as any[]).find((x) => String(x.id) === pKey) : null;
  if (pKey && (!pro || pro.active === false)) return 'Profissional indisponível.';

  const allowed: string[] = Array.isArray(service?.enabledProfessionalIds) ? service.enabledProfessionalIds : [];
  if (pKey && allowed.length > 0 && !allowed.includes(pKey)) return 'Este serviço não é realizado por este profissional.';

  const parts = getPartsInAppTimeZone(startsAt);
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const startMin = parts.hour * 60 + parts.minute;
  const endMin = startMin + Math.max(0, Math.round(Number(service?.durationMinutes) || 0));

  const rangesOf = (raw: unknown) =>
    normalizeWorkingHours(raw)
      .filter((w: any) => w.weekday === weekday)
      .map((w: any) => ({ s: parseHHMMToMinutes(w.start), e: parseHHMMToMinutes(w.end) }))
      .filter((r: any) => r.s != null && r.e != null && r.e > r.s) as Array<{ s: number; e: number }>;

  const companyRanges = rangesOf((siteRow?.configValue as any)?.workingHours);
  const proRanges = rangesOf(pro?.workingHours);
  let ranges = companyRanges;
  if (proRanges.length && companyRanges.length) {
    ranges = proRanges.flatMap((a) => companyRanges.map((b) => ({ s: Math.max(a.s, b.s), e: Math.min(a.e, b.e) }))).filter((r) => r.e > r.s);
  } else if (proRanges.length) {
    ranges = proRanges;
  }
  // Fila por ordem de chegada: sem nenhum expediente cadastrado, considera aberto.
  if (opts.openIfNoHours && companyRanges.length === 0 && proRanges.length === 0 && normalizeWorkingHours((siteRow?.configValue as any)?.workingHours).length === 0 && normalizeWorkingHours(pro?.workingHours).length === 0) return null;
  if (!ranges.some((r) => startMin >= r.s && endMin <= r.e)) return 'Horário fora do expediente.';
  return null;
}
export const bookingSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  startsAt: z.string().trim().min(1),
  serviceKey: z.string().trim().max(120).optional().nullable(),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  unit: z.string().trim().max(120).optional().nullable(),
  customerName: z.string().trim().max(120).optional().nullable(),
  attendeeProfileId: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  payment: z
    .object({
      mode: z.enum(['deposit', 'full']).optional().nullable(),
      method: z.enum(['pix', 'card']).optional().nullable(),
      payerEmail: z.string().trim().email().max(160).optional().nullable(),
      cardToken: z.string().trim().max(300).optional().nullable(),
    })
    .optional()
    .nullable(),
});
export const bookingBatchSchema = z.object({
  phone: z.string().trim().min(8).max(20),
  customerName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  unit: z.string().trim().max(120).optional().nullable(),
  items: z
    .array(
      z.object({
        startsAt: z.string().trim().min(1),
        serviceKey: z.string().trim().min(1).max(120),
        professionalKey: z.string().trim().max(120).optional().nullable(),
        attendeeProfileId: z.string().trim().max(80).optional().nullable(),
        notes: z.string().trim().max(2000).optional().nullable(),
        unit: z.string().trim().max(120).optional().nullable(),
      })
    )
    .min(1)
    .max(20),
});
export function computeDepositAmount(servicePrice: number, deposit: any): number {
  const price = toFiniteNumber(servicePrice, 0);
  const enabled = Boolean(deposit?.enabled);
  if (!enabled || price <= 0) return 0;

  const type = String(deposit?.type || '').trim() === 'fixed' ? 'fixed' : 'percent';
  const value = toFiniteNumber(deposit?.value, 0);
  if (value <= 0) return 0;

  if (type === 'fixed') return Math.max(0, Math.min(price, value));
  // percent
  return Math.max(0, Math.min(price, (price * value) / 100));
}
export const waitlistCreateSchema = z.object({
  date: z.string().trim().min(10).max(10), // YYYY-MM-DD
  serviceKey: z.string().trim().min(1).max(120),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  windowStart: z.string().trim().min(4).max(5), // HH:MM
  windowEnd: z.string().trim().min(4).max(5),
  notes: z.string().trim().max(2000).optional().nullable(),
});
