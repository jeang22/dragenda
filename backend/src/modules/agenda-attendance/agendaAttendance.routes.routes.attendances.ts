import type { Router } from 'express';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, startSchema, isMissingTableError } from './agendaAttendance.routes.shared';
import { prisma } from '../../infra/prisma';
import { listBarberServices } from '../agenda-config/barberRelationalCatalog.service';
import { listRelationalAttendances } from './agendaAttendance.routes.attendanceRowToRecord';
import { AttendanceServiceLine, AttendanceRecord } from './agendaAttendance.routes.types';
import { toNumber } from './agendaAttendance.routes.normalizeAttendances';
import crypto from 'crypto';

export function registerAttendancesRoutes(router: Router) {
// POST /api/agenda/attendances/start
router.post('/attendances/start', idempotencyMiddleware('agenda.attendance.start'), async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = startSchema.parse(req.body ?? {});
    let booking: any;
    try {
      booking = await prisma.agendaTotemBooking.findFirst({
        where: { id: payload.bookingId, companyId },
        select: { id: true, phone: true, customerName: true, startsAt: true, serviceKey: true, professionalKey: true },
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

    const [services, existing] = await Promise.all([listBarberServices(companyId), listRelationalAttendances(companyId)]);
    if (existing.some((a) => a.bookingId === booking.id && a.status === 'open')) {
      return res.status(409).json({ success: false, message: 'Atendimento já iniciado para este agendamento.' });
    }

    const serviceKey = booking.serviceKey ? String(booking.serviceKey).trim() : '';
    const service = serviceKey ? services.find((s: any) => String(s?.id || '').trim() === serviceKey) : null;
    const baseService: AttendanceServiceLine | null =
      serviceKey && service
        ? {
            serviceKey,
            name: String((service as any)?.name || (service as any)?.nome || serviceKey),
            unitPrice: Math.max(0, toNumber(service?.price, 0)),
            quantity: 1,
          }
        : serviceKey
          ? { serviceKey, name: serviceKey, unitPrice: 0, quantity: 1 }
          : null;

    const startedAt = new Date().toISOString();

    const record: AttendanceRecord = {
      id: crypto.randomUUID(),
      status: 'open',
      bookingId: booking.id,
      phone: booking.phone,
      customerName: booking.customerName,
      scheduledAt: booking.startsAt.toISOString(),
      startedAt,
      endedAt: null,
      baseService,
      professionalKey: booking.professionalKey,
      extraServices: [],
      extraProducts: [],
      total: baseService ? baseService.unitPrice * baseService.quantity : 0,
    };

    try {
      await prisma.$executeRaw`
        INSERT INTO agenda_attendances (
          id, company_id, legacy_id, booking_id, status, phone, customer_name,
          scheduled_at, started_at, professional_key, total, metadata
        )
        VALUES (
          ${record.id}::uuid, ${companyId}, ${record.id}, ${booking.id}, 'open', ${record.phone},
          ${record.customerName}, ${record.scheduledAt ? new Date(record.scheduledAt) : null},
          ${new Date(record.startedAt)}, ${record.professionalKey}, ${record.total}, '{}'::jsonb
        )
      `;
    } catch (err) {
      const code = String((err as any)?.code || '');
      const metaCode = String((err as any)?.meta?.code || '');
      if (code === 'P2002' || metaCode === '23505' || /duplicate key/i.test(String((err as any)?.message || ''))) {
        return res.status(409).json({ success: false, message: 'Atendimento já iniciado para este agendamento.' });
      }
      if (!isMissingTableError(err)) throw err;
    }

    res.status(201).json({ success: true, attendance: record });
  } catch (error) {
    next(error);
  }
});
}
