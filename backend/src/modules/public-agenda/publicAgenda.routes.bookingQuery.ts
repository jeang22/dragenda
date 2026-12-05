import type { Router } from 'express';
import { publicAgendaWriteLimiter, setNoStore } from './publicAgenda.http';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { ensureAgendaCompany } from './publicAgenda.catalog';
import { getCustomerFromRequest, normalizeProfiles, getBookingRowForCustomer, normalizeBookingForCustomer } from './publicAgenda.customer';
import { bookingBatchSchema, validateBookable, sendPublicAgendaBookingConfirmations } from './publicAgenda.booking';
import { normalizePhone, normalizeBirthDate, normalizeEmail } from './publicAgenda.format';
import { randomUUID } from 'crypto';
import { prisma } from '../../infra/prisma';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { sendAgendaBookingConfirmationsBatch } from '../agenda-notifications/agendaBookingConfirmations.service';
import { paymentService } from '../payments/payments.service';

export function registerBookingQueryRoutes(router: Router) {
// POST /api/public/agenda/:companyId/bookings/batch
router.post('/agenda/:companyId/bookings/batch', publicAgendaWriteLimiter, idempotencyMiddleware('public-agenda.booking.batch', (req) => req.params.companyId), async (req, res, next) => {
  try {
    setNoStore(res);
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login para agendar.' });
    }

    const payload = bookingBatchSchema.parse(req.body ?? {});

    const normalizedPhone =
      normalizePhone(customer.phoneNorm) ||
      normalizePhone(payload.phone) ||
      normalizePhone((customer as any)?.phone) ||
      payload.phone;

    const details = (customer as any)?.details && typeof (customer as any).details === 'object' ? (customer as any).details : {};
    const profiles = normalizeProfiles(details?.profiles);

    const batchId = randomUUID();

    const bookingIds: string[] = [];

    for (let i = 0; i < payload.items.length; i++) {
      const it = payload.items[i];
      const startsAt = new Date(String(it.startsAt));
      if (Number.isNaN(startsAt.getTime())) {
        return res.status(400).json({ success: false, message: 'startsAt inválido.', index: i });
      }
      if (startsAt.getTime() < Date.now()) {
        return res.status(400).json({ success: false, message: 'Não é possível agendar no passado.', index: i });
      }
      {
        const invalid = await validateBookable(companyId, it.serviceKey, it.professionalKey, startsAt);
        if (invalid) {
          if (bookingIds.length) {
            await prisma.agendaTotemBooking.updateMany({ where: { id: { in: bookingIds }, companyId }, data: { status: 'CANCELLED' } }).catch(() => null);
          }
          return res.status(400).json({ success: false, message: invalid, index: i });
        }
      }

      const attendeeProfileId = it.attendeeProfileId != null ? String(it.attendeeProfileId).trim() || null : null;
      let attendeeName: string | null = null;
      let attendeeBirthDate: string | null = null;
      let attendeeKind: 'self' | 'profile' = 'self';

      if (!attendeeProfileId || attendeeProfileId === 'self') {
        attendeeKind = 'self';
        attendeeName = payload.customerName || (customer as any)?.name || null;
        attendeeBirthDate = details?.birthDate ? normalizeBirthDate(details.birthDate) : null;
      } else {
        const found = profiles.find((p) => p.id === attendeeProfileId) || null;
        if (!found) return res.status(400).json({ success: false, message: 'Pessoa atendida inválida.', index: i });
        attendeeKind = 'profile';
        attendeeName = found.name;
        attendeeBirthDate = found.birthDate ? normalizeBirthDate(found.birthDate) : null;
      }

      const result = await createAgendaBooking({
        companyId,
        phone: normalizedPhone,
        startsAt,
        serviceKey: it.serviceKey || null,
        professionalKey: it.professionalKey || null,
        customerName: attendeeName || null,
        notes: (it.notes ?? payload.notes) || null,
        origin: 'site_booking',
        metadata: {
          channel: 'site',
          unit: (it.unit ?? payload.unit) || null,
          customerId: customer.id,
          batch: {
            id: batchId,
            index: i,
            total: payload.items.length,
          },
          attendee: {
            kind: attendeeKind,
            profileId: attendeeProfileId && attendeeProfileId !== 'self' ? attendeeProfileId : null,
            name: attendeeName,
            birthDate: attendeeBirthDate,
          },
        },
      });

      if (!result.ok && result.conflict) {
        // best-effort rollback: cancel already created bookings
        try {
          if (bookingIds.length) {
            await prisma.agendaTotemBooking.updateMany({
              where: { id: { in: bookingIds }, companyId },
              data: { status: 'CANCELLED' },
            });
          }
        } catch {
          // ignore
        }
        return res.status(409).json({ success: false, message: 'Horário indisponível.', index: i });
      }

      if (result.ok) bookingIds.push(result.bookingId);
    }

    const customerEmail = normalizeEmail((customer as any)?.emailNorm || (customer as any)?.email);
    const notifications = await sendAgendaBookingConfirmationsBatch({
      companyId,
      bookingIds,
      customerEmail,
    });

    return res.status(201).json({ success: true, bookingIds, bookingStatus: 'CONFIRMED', notifications });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/bookings/:id/payment/status
router.get('/agenda/:companyId/bookings/:id/payment/status', async (req, res, next) => {
  try {
    setNoStore(res);
    const companyId = String(req.params.companyId || '').trim();
    const id = String(req.params.id || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });
    if (!id) return res.status(400).json({ success: false, message: 'id inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const found = await getBookingRowForCustomer({ companyId, bookingId: id, customerId: customer.id });
    if (!found) return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });

    const paymentMeta = found.meta?.payment && typeof found.meta.payment === 'object' ? found.meta.payment : null;
    const provider = String(paymentMeta?.provider || '').trim();
    const paymentId = String(paymentMeta?.paymentId || '').trim();
    if (!provider || !paymentId) {
      return res.status(404).json({ success: false, message: 'Pagamento não encontrado para este agendamento.' });
    }

    const status = await paymentService.getPaymentStatus(paymentId, provider as any, companyId);
    const bookingStatus = String(found.row.status || '').trim();

    // Atualiza metadata.payment.status
    const nextMeta: any = {
      ...found.meta,
      payment: {
        ...(paymentMeta || {}),
        status,
        checkedAt: new Date().toISOString(),
      },
    };

    let confirmedNow = false;
    let notifications: any = null;

    if (status === 'approved' && bookingStatus !== 'CONFIRMED') {
      await prisma.agendaTotemBooking.update({
        where: { id },
        data: {
          status: 'CONFIRMED',
          metadata: {
            ...(nextMeta as any),
            payment: {
              ...(nextMeta.payment || {}),
              confirmedAt: (nextMeta.payment || {}).confirmedAt || new Date().toISOString(),
            },
          } as any,
        },
        select: { id: true },
      });

      const customerEmail = normalizeEmail((customer as any)?.email) ? String((customer as any).email).trim() : null;
      notifications = await sendPublicAgendaBookingConfirmations({ companyId, bookingId: id, customerEmail });
      confirmedNow = true;
    } else {
      await prisma.agendaTotemBooking.update({ where: { id }, data: { metadata: nextMeta as any }, select: { id: true } });
    }

    return res.json({
      success: true,
      payment: {
        provider,
        paymentId,
        status,
        amount: paymentMeta?.amount ?? null,
        method: paymentMeta?.method ?? null,
        mode: paymentMeta?.mode ?? null,
      },
      bookingStatus: confirmedNow ? 'CONFIRMED' : bookingStatus,
      confirmedNow,
      notifications,
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/bookings/me?scope=upcoming|past|all
router.get('/agenda/:companyId/bookings/me', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const scope = String(req.query.scope || '').trim().toLowerCase();
    const now = new Date();

    const where: any = {
      companyId,
      status: { notIn: ['CANCELLED', 'CANCELED'] },
      metadata: {
        path: ['customerId'],
        equals: customer.id,
      },
    };

    if (scope === 'past') {
      where.OR = [
        { startsAt: { lt: now } },
        { status: { in: ['CANCELLED', 'CANCELED'] } },
      ];
      delete where.status;
    } else if (scope === 'all') {
      delete where.status;
    } else {
      // upcoming (default)
      where.startsAt = { gte: now };
    }

    const rows = await prisma.agendaTotemBooking.findMany({
      where,
      orderBy: { startsAt: scope === 'past' ? 'desc' : 'asc' },
      select: {
        id: true,
        startsAt: true,
        status: true,
        serviceKey: true,
        professionalKey: true,
        customerName: true,
        createdAt: true,
        metadata: true,
      },
      take: 200,
    });

    return res.json({ success: true, bookings: rows.map((r) => normalizeBookingForCustomer(r as any)) });
  } catch (error) {
    next(error);
  }
});
}
