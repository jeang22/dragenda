import { Prisma } from '@prisma/client';
import { runDbTransaction } from '../../infra/dbRetry';
import { incrementMetric } from '../../infra/observability';
import { RescheduleAgendaBookingParams, RescheduleAgendaBookingResult } from './agendaBookings.service.types';
import { BOOKING_SERIALIZABLE_MAX_ATTEMPTS } from './agendaBookings.service.schemas';
import { addMinutes, bookingDurationMinutes, buildServiceDurationMapForCompany, countRetry, hasBlockConflict, lockBookingResource, lockBookingWindow, normalizeBlocks, normalizeDurationMinutes, normalizePhoneDigits } from './agendaBookings.service.helpers';
export type { AgendaBookingOrigin, CreateAgendaBookingParams, CreateAgendaBookingResult, RescheduleAgendaBookingParams, RescheduleAgendaBookingResult } from './agendaBookings.service.types';
export { agendaBookingHardeningSmokeStats } from './agendaBookings.service.helpers';
export { createAgendaBooking } from './agendaBookings.service.data';

export async function rescheduleAgendaBooking(params: RescheduleAgendaBookingParams): Promise<RescheduleAgendaBookingResult> {
  const companyId = String(params.companyId || '').trim();
  const bookingId = String(params.bookingId || '').trim();
  if (!companyId) throw new Error('companyId inválido.');
  if (!bookingId) throw new Error('bookingId inválido.');

  const startsAt = params.startsAt instanceof Date ? params.startsAt : new Date(String(params.startsAt || ''));
  if (Number.isNaN(startsAt.getTime())) throw new Error('startsAt inválido.');

  const expectedPhones = Array.isArray(params.expectedPhones)
    ? params.expectedPhones.map(normalizePhoneDigits).filter((p) => p.length >= 8 && p.length <= 15)
    : [];
  const hasProfessionalOverride = Object.prototype.hasOwnProperty.call(params, 'professionalKey');
  const hasServiceOverride = Object.prototype.hasOwnProperty.call(params, 'serviceKey');
  const metadataPatch = params.metadataPatch && typeof params.metadataPatch === 'object' ? params.metadataPatch : null;

  return runDbTransaction(
    'agenda_booking_reschedule',
    async (tx) => {
        await lockBookingWindow(tx, companyId, startsAt, startsAt);

        const booking = await tx.agendaTotemBooking.findFirst({
          where: {
            id: bookingId,
            companyId,
            status: { notIn: ['CANCELLED', 'CANCELED'] },
            ...(expectedPhones.length ? { phone: { in: expectedPhones } } : {}),
          },
          select: {
            id: true,
            phone: true,
            customerName: true,
            startsAt: true,
            serviceKey: true,
            professionalKey: true,
            notes: true,
            createdAt: true,
            metadata: true,
          },
        });

        if (!booking) return { ok: false, notFound: true } satisfies RescheduleAgendaBookingResult;

        const nextProfessionalKey = hasProfessionalOverride
          ? params.professionalKey != null
            ? String(params.professionalKey).trim() || null
            : null
          : booking.professionalKey != null
            ? String(booking.professionalKey).trim() || null
            : null;

        const nextServiceKey = hasServiceOverride
          ? params.serviceKey != null
            ? String(params.serviceKey).trim() || null
            : null
          : booking.serviceKey != null
            ? String(booking.serviceKey).trim() || null
            : null;

        const serviceDurationMap = await buildServiceDurationMapForCompany(tx, companyId);
        // Reagendar mantém a duração da sessão de orçamento (metadata.durationMinutes) se houver.
        const durationMinutes = bookingDurationMinutes({ serviceKey: nextServiceKey, metadata: booking.metadata }, serviceDurationMap);
        const endsAt = addMinutes(startsAt, durationMinutes);

        await lockBookingResource(tx, companyId, nextProfessionalKey, startsAt, endsAt);

        const blocksRow = await tx.companySetting.findUnique({
          where: { companyId_settingKey: { companyId, settingKey: 'agenda_blocks' } },
          select: { configValue: true },
        });
        const blocks = normalizeBlocks(blocksRow?.configValue);
        if (hasBlockConflict(blocks, startsAt, endsAt, nextProfessionalKey)) {
          incrementMetric('agenda_booking_conflicts', { companyId, reason: 'reschedule_block' });
          return { ok: false, conflict: true } satisfies RescheduleAgendaBookingResult;
        }

        const windowStart = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
        const windowEnd = new Date(endsAt.getTime() + 24 * 60 * 60 * 1000);

        const existing = await tx.agendaTotemBooking.findMany({
          where: {
            id: { not: booking.id },
            companyId,
            status: { notIn: ['CANCELLED', 'CANCELED'] },
            startsAt: { gte: windowStart, lt: windowEnd },
            ...(nextProfessionalKey
              ? {
                  OR: [{ professionalKey: nextProfessionalKey }, { professionalKey: null }],
                }
              : {}),
          },
          select: { id: true, startsAt: true, serviceKey: true, professionalKey: true, metadata: true },
        });

        const startMs = startsAt.getTime();
        const endMs = endsAt.getTime();
        for (const b of existing) {
          const bStartMs = b.startsAt.getTime();
          const bDuration = bookingDurationMinutes(b, serviceDurationMap);
          const bEndMs = bStartMs + bDuration * 60000;
          if (startMs < bEndMs && bStartMs < endMs) {
            incrementMetric('agenda_booking_conflicts', { companyId, reason: 'reschedule_overlap' });
            return { ok: false, conflict: true } satisfies RescheduleAgendaBookingResult;
          }
        }

        const root = booking.metadata && typeof booking.metadata === 'object' && !Array.isArray(booking.metadata) ? (booking.metadata as any) : {};
        const updated = await tx.agendaTotemBooking.update({
          where: { id: booking.id },
          data: {
            startsAt,
            professionalKey: nextProfessionalKey,
            serviceKey: nextServiceKey,
            ...(metadataPatch ? { metadata: { ...root, ...metadataPatch } as any } : {}),
          },
          select: {
            id: true,
            phone: true,
            customerName: true,
            startsAt: true,
            serviceKey: true,
            professionalKey: true,
            notes: true,
            createdAt: true,
          },
        });

        return {
          ok: true,
          booking: {
            id: updated.id,
            phone: updated.phone,
            customerName: updated.customerName,
            startsAt: updated.startsAt.toISOString(),
            serviceKey: updated.serviceKey,
            professionalKey: updated.professionalKey,
            notes: updated.notes,
            createdAt: updated.createdAt.toISOString(),
          },
      } satisfies RescheduleAgendaBookingResult;
    },
    {
      companyId,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxAttempts: BOOKING_SERIALIZABLE_MAX_ATTEMPTS,
      onRetry: () => countRetry('reschedule'),
    }
  );
}
