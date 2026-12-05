import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, isMissingTableError, getSettingArray, BLOCKS_KEY, normalizeBlocks, blockSchema, saveSettingArray } from './agendaAttendance.routes.shared';
import { prisma } from '../../infra/prisma';
import { sendAgendaBookingConfirmations } from '../agenda-notifications/agendaBookingConfirmations.service';
import { appLogger } from '../../infra/logger';
import { AgendaBlock } from './agendaAttendance.routes.types';
import crypto from 'crypto';

export function registerBookings2Routes(router: Router) {
// POST /api/agenda/bookings/:bookingId/confirm
router.post('/bookings/:bookingId/confirm', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const bookingId = String(req.params.bookingId || '').trim();
    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId inválido.' });

    let booking: any;
    try {
      booking = await prisma.agendaTotemBooking.findFirst({
        where: { id: bookingId, companyId },
        select: {
          id: true,
          companyId: true,
          status: true,
          phone: true,
          customerName: true,
          startsAt: true,
          serviceKey: true,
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
    if (!booking) return res.status(404).json({ success: false, message: 'Agendamento não encontrado.' });

    // Always mark as CONFIRMED (idempotent)
    if (booking.status !== 'CONFIRMED') {
      try {
        await prisma.agendaTotemBooking.update({
          where: { id: booking.id },
          data: { status: 'CONFIRMED' },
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
        bookingId: booking.id,
        sendWhatsapp: true,
        sendEmail: true,
      });
    } catch (err) {
      appLogger.warn('[agenda] send confirmations failed (confirm booking)', {
        companyId,
        bookingId: booking.id,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return res.json({
      success: true,
      bookingId: booking.id,
      status: 'CONFIRMED',
      whatsappSent: !!notifications?.whatsappSent,
      whatsappReason: notifications?.whatsappReason,
      emailSent: !!notifications?.emailSent,
      emailReason: notifications?.emailReason,
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/blocks
router.get('/blocks', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const raw = await getSettingArray(companyId, BLOCKS_KEY);
    const blocks = normalizeBlocks(raw).sort((a, b) => (a.startsAt > b.startsAt ? 1 : -1));
    res.json({ success: true, blocks });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/blocks
router.post('/blocks', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = blockSchema.parse(req.body ?? {});
    const startsAt = new Date(String(payload.startsAt || ''));
    const endsAt = new Date(String(payload.endsAt || ''));
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'Datas inválidas.' });
    }
    if (endsAt <= startsAt) {
      return res.status(400).json({ success: false, message: 'Fim deve ser após o início.' });
    }

    const raw = await getSettingArray(companyId, BLOCKS_KEY);
    const blocks = normalizeBlocks(raw);

    const created: AgendaBlock = {
      id: crypto.randomUUID(),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      professionalKey: payload.professionalKey ? String(payload.professionalKey).trim() : null,
      reason: payload.reason ? String(payload.reason).trim() : null,
      createdAt: new Date().toISOString(),
      createdBy: String(req.user?.id || '').trim() || null,
    };

    const next = [created, ...blocks].slice(0, 5000);
    await saveSettingArray(companyId, BLOCKS_KEY, next as any);

    res.status(201).json({ success: true, block: created });
  } catch (error) {
    next(error);
  }
});
// DELETE /api/agenda/blocks/:blockId
router.delete('/blocks/:blockId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const blockId = String(req.params.blockId || '').trim();
    if (!blockId) return res.status(400).json({ success: false, message: 'blockId inválido.' });

    const raw = await getSettingArray(companyId, BLOCKS_KEY);
    const blocks = normalizeBlocks(raw);
    const next = blocks.filter((b) => b.id !== blockId);

    await saveSettingArray(companyId, BLOCKS_KEY, next as any);
    res.json({ success: true, removed: blocks.length - next.length });
  } catch (error) {
    next(error);
  }
});
}
