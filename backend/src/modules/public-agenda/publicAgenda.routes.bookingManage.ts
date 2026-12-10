import type { Router } from 'express';
import { publicAgendaWriteLimiter } from './publicAgenda.http';
import { ensureAgendaCompany, SERVICES_KEY, buildServiceDurationMap, BLOCKS_KEY, normalizeBlocks, hasBlockConflict } from './publicAgenda.catalog';
import { getCustomerFromRequest } from './publicAgenda.customer';
import { prisma } from '../../infra/prisma';
import { offerFreedSlot, validateBookable } from './publicAgenda.booking';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { z } from 'zod';
import { rescheduleAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { normalizeDurationMinutes, addMinutes } from './publicAgenda.format';
import { bookingDurationMinutes } from '../agenda-bookings/agendaBookings.service.helpers';

export function registerBookingManageRoutes(router: Router) {
// DELETE /api/public/agenda/:companyId/bookings/:id (cancel)
router.delete('/agenda/:companyId/bookings/:id', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    const id = String(req.params.id || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });
    if (!id) return res.status(400).json({ success: false, message: 'id inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const row = await prisma.agendaTotemBooking.findUnique({
      where: { id },
      select: { id: true, companyId: true, startsAt: true, status: true, serviceKey: true, professionalKey: true, metadata: true },
    });
    if (!row || row.companyId !== companyId) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }
    const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? (row.metadata as any) : {};
    const metaCustomerId = String(meta?.customerId || '').trim();
    if (!metaCustomerId || metaCustomerId !== customer.id) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }

    if (String(row.status || '').toUpperCase() === 'CANCELLED' || String(row.status || '').toUpperCase() === 'CANCELED') {
      return res.json({ success: true });
    }
    if (row.startsAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Não é possível cancelar um agendamento passado.' });
    }

    await prisma.agendaTotemBooking.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        metadata: {
          ...(meta as any),
          cancelledAt: new Date().toISOString(),
          cancelledBy: 'customer_site',
        } as any,
      },
      select: { id: true },
    });

    await offerFreedSlot(companyId, { startsAt: row.startsAt, serviceKey: row.serviceKey, professionalKey: row.professionalKey });

    return res.json({ success: true });
  } catch (error) {
    next(error);
  }
});
// PUT /api/public/agenda/:companyId/bookings/:id/reschedule
router.put('/agenda/:companyId/bookings/:id/reschedule', publicAgendaWriteLimiter, idempotencyMiddleware('public-agenda.booking.reschedule', (req) => req.params.companyId), async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    const id = String(req.params.id || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });
    if (!id) return res.status(400).json({ success: false, message: 'id inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const payload = z
      .object({
        startsAt: z.string().trim().min(1),
        professionalKey: z.string().trim().max(120).optional().nullable(),
      })
      .parse(req.body ?? {});

    const nextStartsAt = new Date(String(payload.startsAt));
    if (Number.isNaN(nextStartsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'startsAt inválido.' });
    }
    if (nextStartsAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Não é possível remarcar no passado.' });
    }

    const row = await prisma.agendaTotemBooking.findUnique({
      where: { id },
      select: {
        id: true,
        companyId: true,
        startsAt: true,
        status: true,
        serviceKey: true,
        professionalKey: true,
        metadata: true,
      },
    });
    if (!row || row.companyId !== companyId) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }
    const meta = row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata) ? (row.metadata as any) : {};
    const metaCustomerId = String(meta?.customerId || '').trim();
    if (!metaCustomerId || metaCustomerId !== customer.id) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }
    if (String(row.status || '').toUpperCase() === 'CANCELLED' || String(row.status || '').toUpperCase() === 'CANCELED') {
      return res.status(400).json({ success: false, message: 'Agendamento cancelado.' });
    }

    // "Manter o profissional" chega como vazio: mantém o atual em vez de apagar.
    const professionalKey = (payload.professionalKey != null ? String(payload.professionalKey).trim() : '') || row.professionalKey || null;

    {
      const invalid = await validateBookable(companyId, row.serviceKey, professionalKey, nextStartsAt);
      if (invalid) return res.status(400).json({ success: false, message: invalid });
    }

    const result = await rescheduleAgendaBooking({
      companyId,
      bookingId: id,
      startsAt: nextStartsAt,
      professionalKey,
      metadataPatch: {
        rescheduledAt: new Date().toISOString(),
        rescheduledBy: 'customer_site',
      },
    });

    if (!result.ok && 'notFound' in result) {
      return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });
    }
    if (!result.ok && 'conflict' in result) {
      return res.status(409).json({ success: false, message: 'Horário indisponível.' });
    }

    await offerFreedSlot(companyId, { startsAt: row.startsAt, serviceKey: row.serviceKey, professionalKey: row.professionalKey });

    return res.json({ success: true });

    const servicesRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SERVICES_KEY } },
      select: { configValue: true },
    });
    const durationMap = buildServiceDurationMap(servicesRow?.configValue);
    const durationMinutes = bookingDurationMinutes(row!, durationMap);
    const nextEndsAt = addMinutes(nextStartsAt, durationMinutes);

    const blocksRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: BLOCKS_KEY } },
      select: { configValue: true },
    });
    const blocks = normalizeBlocks(blocksRow?.configValue);
    if (hasBlockConflict(blocks, nextStartsAt, nextEndsAt, professionalKey)) {
      return res.status(409).json({ success: false, message: 'Horário indisponível.' });
    }

    const windowStart = new Date(nextStartsAt.getTime() - 24 * 60 * 60 * 1000);
    const windowEnd = new Date(nextEndsAt.getTime() + 24 * 60 * 60 * 1000);

    const existing = await prisma.agendaTotemBooking.findMany({
      where: {
        id: { not: id },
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

    const startMs = nextStartsAt.getTime();
    const endMs = nextEndsAt.getTime();
    for (const b of existing) {
      const bStartMs = b.startsAt.getTime();
      const bDuration = bookingDurationMinutes(b, durationMap);
      const bEndMs = bStartMs + bDuration * 60000;
      if (startMs < bEndMs && bStartMs < endMs) {
        return res.status(409).json({ success: false, message: 'Horário indisponível.' });
      }
    }

    await prisma.agendaTotemBooking.update({
      where: { id },
      data: {
        startsAt: nextStartsAt,
        professionalKey,
        metadata: {
          ...(meta as any),
          rescheduledAt: new Date().toISOString(),
          rescheduledBy: 'customer_site',
        } as any,
      },
      select: { id: true },
    });

    return res.json({ success: true });
  } catch (error) {
    next(error);
  }
});
}
