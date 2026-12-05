import type { Router } from 'express';
import { publicAgendaWriteLimiter, setNoStore } from './publicAgenda.http';
import { idempotencyMiddleware } from '../../middlewares/idempotency';
import { ensureAgendaCompany, SERVICES_KEY, findRawServiceByKey } from './publicAgenda.catalog';
import { getCustomerFromRequest, normalizeProfiles } from './publicAgenda.customer';
import { bookingSchema, validateBookable, computeDepositAmount, sendPublicAgendaBookingConfirmations } from './publicAgenda.booking';
import { normalizePhone, normalizeBirthDate, toFiniteNumber, formatDateBR, formatTimeBR, normalizeEmail } from './publicAgenda.format';
import { prisma } from '../../infra/prisma';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { randomUUID } from 'crypto';
import { paymentService } from '../payments/payments.service';

export function registerBookingCreateRoutes(router: Router) {
// POST /api/public/agenda/:companyId/bookings
router.post('/agenda/:companyId/bookings', publicAgendaWriteLimiter, idempotencyMiddleware('public-agenda.booking.create', (req) => req.params.companyId), async (req, res, next) => {
  try {
    setNoStore(res);
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login para agendar.' });
    }

    const payload = bookingSchema.parse(req.body ?? {});
    const startsAt = new Date(String(payload.startsAt));
    if (Number.isNaN(startsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'startsAt inválido.' });
    }
    if (startsAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Não é possível agendar no passado.' });
    }
    {
      const invalid = await validateBookable(companyId, payload.serviceKey, payload.professionalKey, startsAt);
      if (invalid) return res.status(400).json({ success: false, message: invalid });
    }

    const normalizedPhone =
      normalizePhone(customer.phoneNorm) ||
      normalizePhone(payload.phone) ||
      normalizePhone((customer as any)?.phone) ||
      payload.phone;
    const details = (customer as any)?.details && typeof (customer as any).details === 'object' ? (customer as any).details : {};
    const profiles = normalizeProfiles(details?.profiles);

    const attendeeProfileId = payload.attendeeProfileId != null ? String(payload.attendeeProfileId).trim() || null : null;
    let attendeeName: string | null = null;
    let attendeeBirthDate: string | null = null;
    let attendeeKind: 'self' | 'profile' = 'self';

    if (!attendeeProfileId || attendeeProfileId === 'self') {
      attendeeKind = 'self';
      attendeeName = payload.customerName || customer.name;
      attendeeBirthDate = details?.birthDate ? normalizeBirthDate(details.birthDate) : null;
    } else {
      const found = profiles.find((p) => p.id === attendeeProfileId) || null;
      if (!found) return res.status(400).json({ success: false, message: 'Pessoa atendida inválida.' });
      attendeeKind = 'profile';
      attendeeName = found.name;
      attendeeBirthDate = found.birthDate ? normalizeBirthDate(found.birthDate) : null;
    }

    const customerName = attendeeName;

    const paymentRequested = payload.payment && payload.payment.method ? true : false;
    const paymentMethod = paymentRequested ? String(payload.payment?.method || '').trim().toLowerCase() : '';
    const paymentMode = paymentRequested ? (String(payload.payment?.mode || '').trim().toLowerCase() === 'full' ? 'full' : 'deposit') : null;

    let paymentAmount = 0;
    let servicePrice = 0;
    let serviceDeposit: any = null;
    let serviceNameForPayment = '';

    if (paymentRequested) {
      const serviceKey = String(payload.serviceKey || '').trim();
      if (!serviceKey) {
        return res.status(400).json({ success: false, message: 'Selecione um serviço para realizar pagamento.' });
      }

      const servicesRow = await prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey: SERVICES_KEY } },
        select: { configValue: true },
      });
      const rawService = findRawServiceByKey(servicesRow?.configValue, serviceKey);
      if (!rawService) {
        return res.status(400).json({ success: false, message: 'Serviço inválido para pagamento.' });
      }

      servicePrice = toFiniteNumber(rawService?.price ?? rawService?.preco, 0);
      serviceDeposit = rawService?.deposit || null;
      serviceNameForPayment = String(rawService?.name || rawService?.nome || '').trim() || serviceKey;

      if (paymentMode === 'full') {
        paymentAmount = Math.max(0, servicePrice);
      } else {
        paymentAmount = computeDepositAmount(servicePrice, serviceDeposit);
      }

      if (!(paymentAmount > 0)) {
        return res.status(400).json({
          success: false,
          message: 'Pagamento indisponível para este serviço.',
          code: 'PAYMENT_NOT_AVAILABLE',
        });
      }

      if (paymentMethod !== 'pix' && paymentMethod !== 'card') {
        return res.status(400).json({ success: false, message: 'Método de pagamento inválido.' });
      }

      if (paymentMethod === 'card') {
        const payerEmail = String(payload.payment?.payerEmail || '').trim();
        const cardToken = String(payload.payment?.cardToken || '').trim();
        if (!payerEmail) {
          return res.status(400).json({ success: false, message: 'Informe seu e-mail para pagar com cartão.', code: 'EMAIL_REQUIRED' });
        }
        if (!cardToken) {
          return res.status(400).json({ success: false, message: 'Informe os dados do cartão para pagar.', code: 'CARD_REQUIRED' });
        }
      }
    }

    const result = await createAgendaBooking({
      companyId,
      phone: normalizedPhone,
      startsAt,
      serviceKey: payload.serviceKey || null,
      professionalKey: payload.professionalKey || null,
      customerName: customerName || null,
      notes: payload.notes || null,
      origin: 'site_booking',
      statusOverride: paymentRequested ? 'PENDING_PAYMENT' : null,
      metadata: {
        channel: 'site',
        unit: payload.unit || null,
        customerId: customer.id,
        attendee: {
          kind: attendeeKind,
          profileId: attendeeProfileId && attendeeProfileId !== 'self' ? attendeeProfileId : null,
          name: attendeeName,
          birthDate: attendeeBirthDate,
        },
      },
    });

    if (!result.ok && result.conflict) {
      return res.status(409).json({ success: false, message: 'Horário indisponível.' });
    }

    const bookingId = result.ok ? result.bookingId : undefined;
    if (!bookingId) {
      return res.status(201).json({ success: true, bookingId });
    }

    // Se houver pagamento, cria cobrança e retorna instruções (sem enviar confirmação ainda)
    if (paymentRequested) {
      const payerEmail = String(payload.payment?.payerEmail || (customer as any)?.emailNorm || (customer as any)?.email || '').trim() || undefined;
      const cardToken = String(payload.payment?.cardToken || '').trim() || undefined;
      const transactionId = randomUUID();

      const payment = await paymentService.createPayment({
        companyId,
        transactionId,
        amount: Number(paymentAmount.toFixed(2)),
        type: paymentMethod === 'card' ? 'credit_card' : 'pix',
        segment: 'service',
        customer: {
          name: customerName || String((customer as any)?.name || '').trim() || 'Cliente',
          email: payerEmail,
          phone: normalizedPhone || undefined,
        },
        description: `Agendamento - ${serviceNameForPayment} (${formatDateBR(startsAt)} ${formatTimeBR(startsAt)})`,
        items: [
          {
            id: 'agenda_booking',
            title: `Agendamento - ${serviceNameForPayment}`,
            description: paymentMode === 'full' ? 'Pagamento total' : 'Pagamento de sinal',
            quantity: 1,
            unit_price: Number(paymentAmount.toFixed(2)),
          },
        ],
        ...(paymentMethod === 'card' ? { cardToken, installments: 1 } : {}),
        metadata: {
          kind: 'agenda_booking',
          bookingId,
          serviceKey: payload.serviceKey || null,
          professionalKey: payload.professionalKey || null,
          paymentMode,
          servicePrice,
          deposit: serviceDeposit || null,
        },
      });

      // Salva referência do pagamento no booking
      try {
        const bookingRow = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
        const existingMeta = bookingRow?.metadata && typeof bookingRow.metadata === 'object' && !Array.isArray(bookingRow.metadata) ? (bookingRow.metadata as any) : {};
        const nextMeta: any = {
          ...existingMeta,
          payment: {
            provider: payment.provider,
            paymentId: payment.paymentId,
            status: payment.status,
            amount: payment.amount,
            method: paymentMethod,
            mode: paymentMode,
            transactionId,
            createdAt: new Date().toISOString(),
          },
        };
        await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { metadata: nextMeta } });
      } catch {
        // best-effort
      }

      // Se cartão já aprovou, confirma o agendamento e envia confirmação
      if (String(payment.status || '').toLowerCase() === 'approved') {
        await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { status: 'CONFIRMED' }, select: { id: true } });

        const customerEmail = normalizeEmail((customer as any)?.email) ? String((customer as any).email).trim() : null;
        const notify = await sendPublicAgendaBookingConfirmations({ companyId, bookingId, customerEmail });
        return res.status(201).json({ success: true, bookingId, payment, bookingStatus: 'CONFIRMED', notifications: notify });
      }

      return res.status(201).json({ success: true, bookingId, payment, bookingStatus: 'PENDING_PAYMENT' });
    }

    const customerEmail = normalizeEmail((customer as any)?.email) ? String((customer as any).email).trim() : null;
    const notify = await sendPublicAgendaBookingConfirmations({
      companyId,
      bookingId,
      customerEmail,
    });

    return res.status(201).json({ success: true, bookingId, bookingStatus: 'CONFIRMED', notifications: notify });
  } catch (error) {
    next(error);
  }
});
}
