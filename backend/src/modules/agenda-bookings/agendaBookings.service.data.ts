import { runDbTransaction } from '../../infra/dbRetry';
import { incrementMetric } from '../../infra/observability';
import { Prisma } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { upsertAgendaClient } from '../agenda-crm/agendaCrm';
import { appLogger } from '../../infra/logger';
import { CreateAgendaBookingParams, CreateAgendaBookingResult } from './agendaBookings.service.types';
import { addMinutes, bookingDurationMinutes, buildServiceDurationMapForCompany, countRetry, hasBlockConflict, lockBookingWindow, normalizeBlocks, normalizeDurationMinutes, normalizeOrigin, normalizePhoneDigits } from './agendaBookings.service.helpers';
import { BOOKING_SERIALIZABLE_MAX_ATTEMPTS } from './agendaBookings.service.schemas';

export async function createAgendaBooking(params: CreateAgendaBookingParams): Promise<CreateAgendaBookingResult> {
  const companyId = String(params.companyId || '').trim();
  if (!companyId) throw new Error('companyId inválido.');

  const phone = normalizePhoneDigits(params.phone);
  if (!phone || phone.length < 8 || phone.length > 15) {
    throw new Error('Telefone inválido.');
  }

  const startsAt = params.startsAt instanceof Date ? params.startsAt : new Date(String(params.startsAt || ''));
  if (Number.isNaN(startsAt.getTime())) throw new Error('startsAt inválido.');

  const serviceKey = params.serviceKey ? String(params.serviceKey).trim() : null;
  const professionalKey = params.professionalKey ? String(params.professionalKey).trim() : null;
  const customerName = params.customerName ? String(params.customerName).trim() : null;
  const notes = params.notes ? String(params.notes).trim() : null;
  const totemId = params.totemId ? String(params.totemId).trim() : null;
  const metadata = params.metadata && typeof params.metadata === 'object' ? params.metadata : undefined;
  const overrideRaw = Number(params.durationMinutesOverride);
  const durationOverride = Number.isInteger(overrideRaw) && overrideRaw >= 5 && overrideRaw <= 720 ? overrideRaw : null;

  const origin = normalizeOrigin(params.origin);
  const status = params.statusOverride != null && String(params.statusOverride).trim()
    ? String(params.statusOverride).trim()
    : ['site', 'whatsapp', 'ai'].includes(origin.bookingOrigin) ? 'CONFIRMED' : 'PENDING'; // o cliente já confirmou na conversa/no site; só o totem aguarda a equipe

  const result = await runDbTransaction(
    'agenda_booking_create',
    async (tx) => {
      await lockBookingWindow(tx, companyId, startsAt, startsAt);

        const serviceDurationMap = await buildServiceDurationMapForCompany(tx, companyId);
        const durationMinutes = bookingDurationMinutes({ serviceKey, metadata: durationOverride ? { durationMinutes: durationOverride } : null }, serviceDurationMap);
        const endsAt = addMinutes(startsAt, durationMinutes);

        await lockBookingWindow(tx, companyId, startsAt, endsAt);

        const blocksRow = await tx.companySetting.findUnique({
          where: { companyId_settingKey: { companyId, settingKey: 'agenda_blocks' } },
          select: { configValue: true },
        });
        const blocks = normalizeBlocks(blocksRow?.configValue);
        if (hasBlockConflict(blocks, startsAt, endsAt, professionalKey)) {
          incrementMetric('agenda_booking_conflicts', { companyId, reason: 'block' });
          return { ok: false, conflict: true } satisfies CreateAgendaBookingResult;
        }

        // Conflict check must consider time overlap based on service duration.
        // We fetch a nearby window and do overlap in-memory because end-time is derived from service settings.
        const windowStart = new Date(startsAt.getTime() - 24 * 60 * 60 * 1000);
        const windowEnd = new Date(endsAt.getTime() + 24 * 60 * 60 * 1000);

        const existing = await tx.agendaTotemBooking.findMany({
          where: {
            companyId,
            status: { notIn: ['CANCELLED', 'CANCELED'] },
            startsAt: { gte: windowStart, lt: windowEnd },
            ...(professionalKey
              ? {
                  OR: [{ professionalKey }, { professionalKey: null }],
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
            incrementMetric('agenda_booking_conflicts', { companyId, reason: 'overlap' });
            return { ok: false, conflict: true } satisfies CreateAgendaBookingResult;
          }
        }

        const booking = await tx.agendaTotemBooking.create({
          data: {
            companyId,
            totemId,
            phone,
            serviceKey,
            professionalKey,
            startsAt,
            status,
            customerName,
            notes,
            metadata: {
              ...(metadata || {}),
              ...(durationOverride ? { durationMinutes: durationOverride } : {}),
              origin: origin.bookingOrigin,
            },
          },
          select: { id: true },
        });

      return { ok: true, bookingId: booking.id } satisfies CreateAgendaBookingResult;
    },
    {
      companyId,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxAttempts: BOOKING_SERIALIZABLE_MAX_ATTEMPTS,
      onRetry: () => countRetry('create'),
    }
  );

  try {
    await prisma.$transaction(async (tx) => {
      await upsertAgendaClient(tx, {
        companyId,
        phone,
        name: customerName,
        origin: origin.clientOrigin,
        serviceKey,
        professionalKey,
        visitAt: startsAt,
      });
    });
  } catch (err) {
    appLogger.error('[AGENDA_CRM] Falha ao atualizar cliente (booking):', err);
  }

  return result;
}
