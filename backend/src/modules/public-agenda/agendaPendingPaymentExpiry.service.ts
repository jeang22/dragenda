import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';

const DEFAULT_TTL_MINUTES = 20;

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
    const shouldExpire = createdOk ? createdOk.getTime() <= cutoff.getTime() : row.createdAt.getTime() <= cutoff.getTime();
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
    await prisma.agendaTotemBooking.updateMany({
      where: { id: row.id, status: 'PENDING_PAYMENT' },
      data: { status: 'CANCELLED', metadata: nextMeta },
    });

    expired += 1;
  }

  if (expired) {
    appLogger.log('[agenda] expired pending payments', { expired, ttlMinutes });
  }

  return { expired, ttlMinutes };
}
