import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import { paymentService } from '../payments/payments.service';
import { afterQuoteBookingReleased, confirmQuoteDeposit } from '../agenda-quotes/agendaQuotes.deposit';
import { sendPublicAgendaBookingConfirmations } from './publicAgenda.booking';

const DEFAULT_TTL_MINUTES = 20;
/** Sinal de orçamento: a vaga cai só depois do Pix vencer (31 min), para não haver pagamento sem horário. */
const QUOTE_TTL_MINUTES = 35;

function asObject(value: any): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export async function expirePendingAgendaPaymentsTick(opts?: { ttlMinutes?: number; limit?: number }) {
  const ttlMinutes = Math.max(10, Math.min(30, Math.round(Number(opts?.ttlMinutes ?? DEFAULT_TTL_MINUTES) || DEFAULT_TTL_MINUTES)));
  const limit = Math.max(10, Math.min(500, Math.round(Number(opts?.limit ?? 100) || 100)));

  const cutoff = new Date(Date.now() - ttlMinutes * 60_000);

  // NOTE: metadata.payment.createdAt is stored as ISO string.
  // We filter by createdAt (field exists on model) to keep query bounded,
  // then do exact cutoff check in code (based on payment.createdAt when present).
  const rows = await prisma.agendaTotemBooking.findMany({
    where: {
      status: 'PENDING_PAYMENT',
      createdAt: { lt: cutoff },
    },
    take: limit,
    select: { id: true, companyId: true, status: true, metadata: true, createdAt: true },
  });

  let expired = 0;
  for (const row of rows) {
    const meta = asObject(row.metadata);
    const payment = asObject(meta.payment);
    const paymentStatus = String(payment.status || '').trim().toLowerCase();

    // Never cancel if payment was approved/confirmed.
    if (paymentStatus === 'approved') continue;

    const createdAtRaw = String(payment.createdAt || '').trim();
    const createdAt = createdAtRaw ? new Date(createdAtRaw) : null;
    const createdOk = createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt : null;

    // If payment.createdAt is missing, fall back to booking.createdAt cutoff.
    const effectiveCutoff = meta.quoteId ? Date.now() - Math.max(ttlMinutes, QUOTE_TTL_MINUTES) * 60_000 : cutoff.getTime();
    const shouldExpire = createdOk ? createdOk.getTime() <= effectiveCutoff : row.createdAt.getTime() <= effectiveCutoff;
    if (!shouldExpire) continue;

    const nextMeta: any = {
      ...meta,
      cancellation: {
        at: new Date().toISOString(),
        reason: 'payment_timeout',
        origin: 'system',
      },
      payment: {
        ...payment,
        status: paymentStatus || 'pending',
        expiredAt: new Date().toISOString(),
      },
    };

    // Idempotent safety: only cancel if it is still pending payment.
    const r = await prisma.agendaTotemBooking.updateMany({
      where: { id: row.id, status: 'PENDING_PAYMENT' },
      data: { status: 'CANCELLED', metadata: nextMeta },
    });
    if (r.count && meta.quoteId) {
      await afterQuoteBookingReleased(row.companyId, row.id).catch((err) =>
        appLogger.warn('[agenda] quote release after payment timeout failed', { bookingId: row.id, err: String(err?.message || err) }),
      );
    }

    expired += 1;
  }

  if (expired) {
    appLogger.log('[agenda] expired pending payments', { expired, ttlMinutes });
  }

  return { expired, ttlMinutes };
}

/**
 * Confirma agendamentos cujo Pix já caiu, consultando o gateway da própria empresa.
 * (O webhook do MP só processa pagamentos da conta da plataforma.)
 */
export async function confirmPaidPendingBookingsTick(opts?: { limit?: number }) {
  const rows = await prisma.agendaTotemBooking.findMany({
    where: { status: 'PENDING_PAYMENT' },
    take: Math.max(1, Math.min(200, opts?.limit ?? 100)),
    orderBy: { createdAt: 'desc' },
    select: { id: true, companyId: true, metadata: true },
  });

  let confirmed = 0;
  for (const row of rows) {
    const meta = asObject(row.metadata);
    const payment = asObject(meta.payment);
    if (!payment.paymentId || !payment.provider) continue;
    try {
      const status = await paymentService.getPaymentStatus(String(payment.paymentId), payment.provider, row.companyId);
      if (status !== 'approved') continue;
      if (meta.quoteId) {
        await confirmQuoteDeposit({ companyId: row.companyId, bookingId: row.id, origin: 'webhook' });
      } else {
        const r = await prisma.agendaTotemBooking.updateMany({
          where: { id: row.id, status: 'PENDING_PAYMENT' },
          data: { status: 'CONFIRMED', metadata: { ...meta, payment: { ...payment, status: 'approved', approvedAt: new Date().toISOString() } } },
        });
        if (r.count) await sendPublicAgendaBookingConfirmations({ companyId: row.companyId, bookingId: row.id, customerEmail: null });
      }
      confirmed += 1;
    } catch (err: any) {
      appLogger.warn('[agenda] pending payment status check failed', { bookingId: row.id, err: String(err?.message || err) });
    }
  }
  return { confirmed };
}
