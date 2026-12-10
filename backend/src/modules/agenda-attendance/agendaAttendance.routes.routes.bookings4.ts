import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, isMissingTableError, getSettingArray, ATTENDANCES_KEY } from './agendaAttendance.routes.shared';
import { makeDateInAppTimeZone, startOfDayInAppTimeZone, endOfDayInAppTimeZone, getPartsInAppTimeZone } from '../../config/timezone';
import { prisma } from '../../infra/prisma';
import { listRelationalAttendances } from './agendaAttendance.routes.attendanceRowToRecord';
import { normalizeAttendances } from './agendaAttendance.routes.normalizeAttendances';

/** Sessão de orçamento: sem serviço, duração e nome vêm do agendamento (só esses dois campos do metadata). */
function bookingSessionFields(metadata: any) {
  return {
    durationMinutes: Number.isInteger(metadata?.durationMinutes) ? metadata.durationMinutes : null,
    serviceLabel: typeof metadata?.serviceLabel === 'string' ? metadata.serviceLabel : null,
  };
}

export function registerBookings4Routes(router: Router) {
// GET /api/agenda/bookings?date=YYYY-MM-DD
router.get('/bookings', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const includeCancelled = String(req.query.includeCancelled || '').trim() === '1';

    const date = String(req.query.date || '').trim();
    let start: Date;
    let end: Date;
    let dateKey: string;
    if (date) {
      const [yy, mm, dd] = date.split('-').map((v) => Number(v));
      start = makeDateInAppTimeZone({ year: yy, month: mm, day: dd, hour: 0, minute: 0, second: 0 });
      end = makeDateInAppTimeZone({ year: yy, month: mm, day: dd, hour: 23, minute: 59, second: 59 });
      end.setMilliseconds(999);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return res.status(400).json({ success: false, message: 'date inválida.' });
      }
      dateKey = date;
    } else {
      const now = new Date();
      start = startOfDayInAppTimeZone(now);
      end = endOfDayInAppTimeZone(now);
      const p = getPartsInAppTimeZone(now);
      dateKey = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    }

    let rows: any[];
    try {
      rows = await prisma.agendaTotemBooking.findMany({
        where: {
          companyId,
          startsAt: { gte: start, lte: end },
          ...(includeCancelled ? {} : { status: { notIn: ['CANCELLED', 'CANCELED'] } }),
        },
        orderBy: { startsAt: 'asc' },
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
        return res.json({
          success: true,
          date: dateKey,
          bookings: [],
        });
      }
      throw err;
    }

    res.json({
      success: true,
      date: dateKey,
      bookings: rows.map((b) => ({
        id: b.id,
        phone: b.phone,
        customerName: b.customerName,
        startsAt: b.startsAt.toISOString(),
        serviceKey: b.serviceKey,
        professionalKey: b.professionalKey,
        ...bookingSessionFields(b.metadata),
        status: b.status,
        notes: b.notes,
        createdAt: b.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/bookings/range?start=YYYY-MM-DD&end=YYYY-MM-DD&professionalKey=...
router.get('/bookings/range', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const includeCancelled = String(req.query.includeCancelled || '').trim() === '1';

    const startStr = String(req.query.start || '').trim();
    const endStr = String(req.query.end || '').trim();
    const professionalKey = String(req.query.professionalKey || '').trim() || null;
    if (!startStr || !endStr) return res.status(400).json({ success: false, message: 'start/end são obrigatórios.' });

    const [sy, sm, sd] = startStr.split('-').map((v) => Number(v));
    const [ey, em, ed] = endStr.split('-').map((v) => Number(v));
    const start = makeDateInAppTimeZone({ year: sy, month: sm, day: sd, hour: 0, minute: 0, second: 0 });
    const end = makeDateInAppTimeZone({ year: ey, month: em, day: ed, hour: 23, minute: 59, second: 59 });
    end.setMilliseconds(999);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ success: false, message: 'start/end inválidos.' });
    }

    const where: any = { companyId, startsAt: { gte: start, lte: end } };
    // When filtering by professional, also include bookings without professionalKey.
    // Those are treated as blocking for everyone and should appear in the agenda view.
    if (professionalKey) where.OR = [{ professionalKey }, { professionalKey: null }];
    if (!includeCancelled) where.status = { notIn: ['CANCELLED', 'CANCELED'] };

    let rows: any[];
    try {
      rows = await prisma.agendaTotemBooking.findMany({
        where,
        orderBy: { startsAt: 'asc' },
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
        return res.json({
          success: true,
          start: startStr,
          end: endStr,
          professionalKey,
          bookings: [],
        });
      }
      throw err;
    }

    res.json({
      success: true,
      start: startStr,
      end: endStr,
      professionalKey,
      bookings: rows.map((b) => ({
        id: b.id,
        phone: b.phone,
        customerName: b.customerName,
        startsAt: b.startsAt.toISOString(),
        serviceKey: b.serviceKey,
        professionalKey: b.professionalKey,
        ...bookingSessionFields(b.metadata),
        status: b.status,
        notes: b.notes,
        createdAt: b.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/attendances
router.get('/attendances', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    let attendances = await listRelationalAttendances(companyId);
    if (!attendances.length) {
      const raw = await getSettingArray(companyId, ATTENDANCES_KEY);
      attendances = normalizeAttendances(raw).sort((a, b) => (a.startedAt > b.startedAt ? -1 : 1));
    }
    res.json({ success: true, attendances });
  } catch (error) {
    next(error);
  }
});
}
