import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  rows: [] as any[],
  status: {} as Record<string, string>,
  paid: {} as Record<string, string>,
  confirmedQuote: [] as string[],
  released: [] as string[],
  siteConfirmations: [] as string[],
}));

vi.mock('../../infra/prisma', () => ({
  prisma: {
    agendaTotemBooking: {
      findMany: async () => db.rows.filter((r) => db.status[r.id] === 'PENDING_PAYMENT'),
      updateMany: async ({ where, data }: any) => {
        if (db.status[where.id] !== where.status) return { count: 0 };
        db.status[where.id] = data.status;
        return { count: 1 };
      },
    },
  },
}));
vi.mock('../payments/payments.service', () => ({
  paymentService: { getPaymentStatus: async (paymentId: string) => db.paid[paymentId] ?? 'pending' },
}));
vi.mock('../agenda-quotes/agendaQuotes.deposit', () => ({
  confirmQuoteDeposit: async ({ bookingId }: any) => { db.confirmedQuote.push(bookingId); db.status[bookingId] = 'CONFIRMED'; return { changed: true }; },
  afterQuoteBookingReleased: async (_c: string, bookingId: string) => { db.released.push(bookingId); },
}));
vi.mock('./publicAgenda.booking', () => ({
  sendPublicAgendaBookingConfirmations: async ({ bookingId }: any) => { db.siteConfirmations.push(bookingId); },
}));

import { confirmPaidPendingBookingsTick, expirePendingAgendaPaymentsTick } from './agendaPendingPaymentExpiry.service';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
function row(id: string, ageMin: number, meta: Record<string, any> = {}) {
  db.status[id] = 'PENDING_PAYMENT';
  return { id, companyId: 'c1', status: 'PENDING_PAYMENT', createdAt: minutesAgo(ageMin), metadata: { payment: { provider: 'mercado_pago', paymentId: `mp-${id}`, status: 'pending' }, ...meta } };
}

describe('Pix pendente de agendamento', () => {
  beforeEach(() => {
    db.status = {}; db.paid = {}; db.confirmedQuote = []; db.released = []; db.siteConfirmations = [];
  });

  it('pagamento aprovado confirma: sinal de orçamento pelo orçamento, site pela confirmação do site', async () => {
    db.rows = [row('q', 2, { quoteId: 'q1' }), row('s', 2), row('p', 2)];
    db.paid = { 'mp-q': 'approved', 'mp-s': 'approved' };
    await confirmPaidPendingBookingsTick();
    expect(db.confirmedQuote).toEqual(['q']);
    expect(db.status.s).toBe('CONFIRMED');
    expect(db.siteConfirmations).toEqual(['s']);
    expect(db.status.p).toBe('PENDING_PAYMENT');
  });

  it('sinal de orçamento segura a vaga 35 min (Pix vence em 31) e, ao expirar, devolve o cliente para escolher outro horário', async () => {
    db.rows = [row('young', 33, { quoteId: 'q1' }), row('old', 36, { quoteId: 'q2' })];
    await expirePendingAgendaPaymentsTick();
    expect(db.status.young).toBe('PENDING_PAYMENT');
    expect(db.status.old).toBe('CANCELLED');
    expect(db.released).toEqual(['old']);
  });
});
