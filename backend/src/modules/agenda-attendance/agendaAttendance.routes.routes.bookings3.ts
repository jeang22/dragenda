import type { Router } from 'express';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, rescheduleSchema, addMinutes, bookingLockKey, BLOCKS_KEY, normalizeBlocks, isMissingTableError } from './agendaAttendance.routes.shared';
import { prisma } from '../../infra/prisma';
import { rescheduleAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { tryOfferFreedBookingSlotToWaitlist } from '../agenda-waitlist/agendaWaitlistOffers.service';
import { appLogger } from '../../infra/logger';
import { withSerializableRetry } from './agendaAttendance.routes.withSerializableRetry';
import { buildServiceDurationMap, normalizeDurationMinutes } from './agendaAttendance.routes.normalizeAttendances';
import { hasBlockConflictInterval } from './agendaAttendance.routes.hasBlockConflictInterval';
import { Prisma } from '@prisma/client';
import { bookingDurationMinutes } from '../agenda-bookings/agendaBookings.service.helpers';

export function registerBookings3Routes(router: Router) {
// PATCH /api/agenda/bookings/:bookingId
router.patch('/bookings/:bookingId', idempotencyMiddleware('agenda.booking.reschedule'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const bookingId = String(req.params.bookingId || '').trim();
    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId inválido.' });

    const payload = rescheduleSchema.parse(req.body ?? {});
    const startsAt = new Date(String(payload.startsAt || ''));
    if (Number.isNaN(startsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'startsAt inválido.' });
    }
    if (startsAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Não é possível agendar no passado.' });
    }

    // Horário antigo: ao remarcar ele vaga e pode ser oferecido à fila de espera.
    const before = await prisma.agendaTotemBooking.findFirst({
      where: { id: bookingId, companyId },
      select: { startsAt: true, serviceKey: true, professionalKey: true },
    });

    const result = await rescheduleAgendaBooking({
      companyId,
      bookingId,
      startsAt,
      professionalKey: payload.professionalKey ?? undefined,
    });

    if (!result.ok && 'notFound' in result) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }
    if (!result.ok && 'conflict' in result) {
      return res.status(409).json({ success: false, message: 'Horário indisponível.' });
    }

    try {
      if (before?.serviceKey) {
        await tryOfferFreedBookingSlotToWaitlist({
          companyId,
          startsAt: before.startsAt,
          serviceKey: String(before.serviceKey).trim() || null,
          professionalKey: before.professionalKey != null ? String(before.professionalKey).trim() || null : null,
        });
      }
    } catch (err) {
      appLogger.warn('[agenda] waitlist offer failed (reschedule)', { companyId, bookingId, err: err instanceof Error ? err.message : String(err) });
    }

    return res.json({ success: true, booking: result.booking });

    try {
      const updated = await withSerializableRetry(() =>
        prisma.$transaction(
          async (tx) => {
          const booking = await tx.agendaTotemBooking.findFirst({
            where: { id: bookingId, companyId },
            select: {
              id: true,
              phone: true,
              customerName: true,
              startsAt: true,
              serviceKey: true,
              professionalKey: true,
              notes: true,
              createdAt: true,
              status: true,
              metadata: true,
            },
          });

          if (!booking) {
            const err = new Error('Agendamento não encontrado.');
            (err as any).statusCode = 404;
            throw err;
          }

          const nextProfessionalKey = payload.professionalKey ?? booking.professionalKey ?? null;

          const servicesRow = await tx.companySetting.findUnique({
            where: { companyId_settingKey: { companyId, settingKey: 'agenda_services' } },
            select: { configValue: true },
          });
          const durationMap = buildServiceDurationMap(servicesRow?.configValue);
          const durationMinutes = bookingDurationMinutes(booking, durationMap);
          const endsAt = addMinutes(startsAt, durationMinutes);

          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${bookingLockKey(companyId, startsAt, endsAt)}, 0))`;

          const blocksRow = await tx.companySetting.findUnique({
            where: { companyId_settingKey: { companyId, settingKey: BLOCKS_KEY } },
            select: { configValue: true },
          });
          const blocks = normalizeBlocks(blocksRow?.configValue);
          if (hasBlockConflictInterval(blocks, startsAt, endsAt, nextProfessionalKey)) {
            const err = new Error('Horário indisponível (bloqueio).');
            (err as any).statusCode = 409;
            throw err;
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
            const bDuration = bookingDurationMinutes(b, durationMap);
            const bEndMs = bStartMs + bDuration * 60000;
            if (startMs < bEndMs && bStartMs < endMs) {
              const err = new Error('Horário indisponível.');
              (err as any).statusCode = 409;
              throw err;
            }
          }

          return tx.agendaTotemBooking.update({
            where: { id: booking.id },
            data: { startsAt, professionalKey: nextProfessionalKey },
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
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
        )
      );

      return res.json({
        success: true,
        booking: {
          ...updated,
          startsAt: updated.startsAt.toISOString(),
          createdAt: updated.createdAt.toISOString(),
        },
      });
    } catch (err) {
      if (isMissingTableError(err)) {
        return res.status(503).json({
          success: false,
          message: 'Agendamentos ainda não estão disponíveis (tabela ausente). Rode as migrações do Prisma no banco.',
        });
      }

      const statusCode = Number((err as any)?.statusCode || 0);
      const message = (err as any)?.message;
      if (statusCode === 404 || statusCode === 409) {
        return res.status(statusCode).json({ success: false, message: String(message || 'Erro') });
      }

      // Prisma may throw write conflicts / deadlocks under SERIALIZABLE. Surface as a conflict.
      const prismaCode = String((err as any)?.code || '');
      if (prismaCode === 'P2034') {
        return res.status(409).json({ success: false, message: 'Horário indisponível.' });
      }

      throw err;
    }
  } catch (error) {
    next(error);
  }
});
}
