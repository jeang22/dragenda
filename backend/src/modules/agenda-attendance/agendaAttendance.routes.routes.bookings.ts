import type { Router } from 'express';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, bookingCreateSchema, normalizePhoneDigits, isMissingTableError, bookingCancelSchema, getMetaRoot } from './agendaAttendance.routes.shared';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { prisma } from '../../infra/prisma';
import { sendAgendaBookingConfirmations } from '../agenda-notifications/agendaBookingConfirmations.service';
import { appLogger } from '../../infra/logger';
import { tryOfferFreedBookingSlotToWaitlist } from '../agenda-waitlist/agendaWaitlistOffers.service';

export function registerBookingsRoutes(router: Router) {
// POST /api/agenda/bookings (admin)
router.post('/bookings', idempotencyMiddleware('agenda.booking.create'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = bookingCreateSchema.parse(req.body ?? {});
    const phone = normalizePhoneDigits(payload.phone);
    if (!phone || phone.length < 8 || phone.length > 15) {
      return res.status(400).json({ success: false, message: 'Telefone inválido.' });
    }

    const startsAt = new Date(String(payload.startsAt || ''));
    if (Number.isNaN(startsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'startsAt inválido.' });
    }
    if (startsAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Não é possível agendar no passado.' });
    }

    const result = await createAgendaBooking({
      companyId,
      phone,
      startsAt,
      serviceKey: payload.serviceKey ?? null,
      professionalKey: payload.professionalKey ?? null,
      customerName: payload.customerName ?? null,
      notes: payload.notes ?? null,
      origin: 'manual_booking',
      metadata: {
        origin: 'admin',
        createdByUserId: String(req.user?.id || '').trim() || null,
      },
    });

    if (!result.ok && result.conflict) {
      return res.status(409).json({ success: false, message: 'Horário indisponível.' });
    }

    const bookingId = result.ok ? result.bookingId : null;
    if (!bookingId) return res.status(500).json({ success: false, message: 'Falha ao criar agendamento.' });

    if (payload.confirm) {
      try {
        await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { status: 'CONFIRMED' } });
      } catch (err) {
        if (isMissingTableError(err)) {
          return res.status(503).json({
            success: false,
            message: 'Agendamentos ainda não estão disponíveis (tabela ausente). Rode as migrações do Prisma no banco.',
          });
        }
        throw err;
      }
    }

    let booking: any;
    try {
      booking = await prisma.agendaTotemBooking.findFirst({
        where: { id: bookingId, companyId },
        select: {
          id: true,
          phone: true,
          customerName: true,
          startsAt: true,
          serviceKey: true,
          professionalKey: true,
          status: true,
          notes: true,
          createdAt: true,
          metadata: true,
        },
      });
    } catch (err) {
      if (isMissingTableError(err)) {
        return res.status(503).json({
          success: false,
          message: 'Agendamentos ainda não estão disponíveis (tabela ausente). Rode as migrações do Prisma no banco.',
        });
      }
      throw err;
    }

    let notifications:
      | {
          whatsappSent: boolean;
          whatsappReason?: string;
          emailSent: boolean;
          emailReason?: string;
        }
      | null = null;

    try {
      notifications = await sendAgendaBookingConfirmations({
        companyId,
        bookingId,
        customerEmail: payload.customerEmail ?? null,
        sendWhatsapp: payload.sendWhatsappConfirmation,
        sendEmail: (payload as any).sendEmailConfirmation,
      });
    } catch (err) {
      appLogger.warn('[agenda] send confirmations failed (admin booking)', {
        companyId,
        bookingId,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return res.status(201).json({
      success: true,
      booking: booking
        ? {
            id: booking.id,
            phone: booking.phone,
            customerName: booking.customerName,
            startsAt: booking.startsAt.toISOString(),
            serviceKey: booking.serviceKey,
            professionalKey: booking.professionalKey,
            status: booking.status,
            notes: booking.notes,
            createdAt: booking.createdAt.toISOString(),
          }
        : null,
      bookingId,
      notifications,
    });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/bookings/:bookingId/cancel (admin)
router.post('/bookings/:bookingId/cancel', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const bookingId = String(req.params.bookingId || '').trim();
    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId inválido.' });

    const payload = bookingCancelSchema.parse(req.body ?? {});

    let booking: any;
    try {
      booking = await prisma.agendaTotemBooking.findFirst({
        where: { id: bookingId, companyId },
        select: {
          id: true,
          status: true,
          metadata: true,
          startsAt: true,
          serviceKey: true,
          professionalKey: true,
        },
      });
    } catch (err) {
      if (isMissingTableError(err)) {
        return res.status(503).json({
          success: false,
          message: 'Agendamentos ainda não estão disponíveis (tabela ausente). Rode as migrações do Prisma no banco.',
        });
      }
      throw err;
    }
    if (!booking) return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });

    if (String(booking.status || '').toUpperCase() === 'CANCELLED' || String(booking.status || '').toUpperCase() === 'CANCELED') {
      return res.json({ success: true, bookingId, status: booking.status });
    }

    // Atendimento já encerrado (cobrado): cancelar a reserva deixaria receita sem agendamento.
    const closedAttendance = await prisma.agendaAttendance.findFirst({ where: { companyId, bookingId, status: 'closed' }, select: { id: true } });
    if (closedAttendance) {
      return res.status(409).json({ success: false, message: 'Este agendamento já foi atendido e não pode ser cancelado.' });
    }

    const root = getMetaRoot(booking.metadata);
    const nextMeta = {
      ...root,
      cancellation: {
        at: new Date().toISOString(),
        reason: payload.reason ? String(payload.reason).trim() : null,
        byUserId: String(req.user?.id || '').trim() || null,
        origin: 'admin',
      },
    };

    try {
      await prisma.agendaTotemBooking.update({
        where: { id: booking.id },
        data: { status: 'CANCELLED', metadata: nextMeta as any },
      });
    } catch (err) {
      if (isMissingTableError(err)) {
        return res.status(503).json({
          success: false,
          message: 'Agendamentos ainda não estão disponíveis (tabela ausente). Rode as migrações do Prisma no banco.',
        });
      }
      throw err;
    }

    // Best-effort: if this cancellation frees a slot, offer it to the waitlist.
    try {
      if (booking?.startsAt && booking?.serviceKey) {
        await tryOfferFreedBookingSlotToWaitlist({
          companyId,
          startsAt: booking.startsAt,
          serviceKey: String(booking.serviceKey || '').trim() || null,
          professionalKey: booking.professionalKey != null ? String(booking.professionalKey || '').trim() || null : null,
        });
      }
    } catch (err) {
      appLogger.warn('[agenda] waitlist offer failed (cancel)', {
        companyId,
        bookingId,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return res.json({ success: true, bookingId, status: 'CANCELLED' });
  } catch (error) {
    next(error);
  }
});
}
