import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  bookingStatus: 'AWAITING_DEPOSIT',
  quote: { id: 'q1', status: 'aguardando_sinal', depositStatus: 'pendente' } as any,
  sent: [] as string[],
  cleared: 0,
  created: [] as any[],
  payments: [] as any[],
  settings: { enabled: true, valueType: 'fixed', value: 100, mode: 'auto', pixKey: 'chave@pix' } as any,
}));

vi.mock('../../infra/prisma', () => ({
  prisma: {
    agendaTotemBooking: {
      updateMany: async ({ where, data }: any) => {
        if (!where.status.in.includes(db.bookingStatus)) return { count: 0 };
        db.bookingStatus = data.status;
        return { count: 1 };
      },
      findUnique: async () => ({ metadata: {} }),
      update: async () => ({}),
      findFirst: async () => ({ id: 'b1', phone: '558591212124', startsAt: new Date('2026-12-15T17:00:00Z'), customerName: 'Larissa', metadata: { quoteId: 'q1', serviceLabel: 'Sessão 1' } }),
    },
    company: { findUnique: async () => ({ name: 'Studio' }) },
  },
}));
vi.mock('../payments/payments.service', () => ({
  paymentService: { createPayment: async (r: any) => { db.payments.push(r); return { provider: 'mercado_pago', paymentId: 'mp1', status: 'pending', amount: r.amount, pixCopyPaste: '000201PIX' }; } },
}));
vi.mock('./agendaQuotes.settings', () => ({ getDepositSettings: async () => db.settings }));
vi.mock('../whatsapp/whatsappSessionHealth.service', () => ({ notifyAdminWhatsAppText: async () => undefined }));
vi.mock('../agenda-bookings/agendaBookings.service', () => ({
  createAgendaBooking: async (p: any) => { db.created.push(p); return { ok: true, bookingId: `b${db.created.length + 1}` }; },
}));
vi.mock('./agendaQuotes.service', () => ({
  quoteBookingIds: (q: any) => q.bookingIds ?? [],
  getQuoteById: async () => db.quote,
  updateQuote: async (_c: string, _id: string, patch: any) => (db.quote = { ...db.quote, ...patch }),
  quoteCustomerPhone: async () => '558591212124',
}));
vi.mock('../whatsapp/whatsapp.manager', () => ({ whatsappManager: { sendText: async (_c: string, _p: string, t: string) => { db.sent.push(t); } } }));
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({ appendInboxMessage: async () => undefined }));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.state', () => ({ clearAgendaWhatsAppConversationState: async () => { db.cleared += 1; } }));
vi.mock('../agenda-whatsapp-templates/agendaWhatsAppTemplates.service', () => ({
  getAgendaWhatsAppTemplates: async () => ({ templates: { bookingConfirmation: 'Confirmado {{nome}} {{data}} {{hora}}' } }),
}));

import { confirmQuoteDeposit, createNextSession, createQuoteBooking, depositStatusOverride, releaseQuoteDeposit, resolveDepositMode } from './agendaQuotes.deposit';

describe('sinal do orçamento', () => {
  beforeEach(() => {
    db.bookingStatus = 'AWAITING_DEPOSIT';
    db.quote = { id: 'q1', status: 'aguardando_sinal', depositStatus: 'pendente' };
    db.sent = [];
    db.cleared = 0;
    db.created = [];
    db.payments = [];
  });

  it('status do agendamento por modo de sinal', () => {
    expect(depositStatusOverride('auto')).toBe('PENDING_PAYMENT');
    expect(depositStatusOverride('manual')).toBe('AWAITING_DEPOSIT');
    expect(depositStatusOverride('none')).toBeNull();
  });

  it('modo vem da configuração, e sem valor de sinal não cobra', () => {
    const on = { enabled: true, valueType: 'fixed' as const, value: 100, mode: 'auto' as const, pixKey: '' };
    expect(resolveDepositMode({ depositCents: 10000 }, on)).toBe('auto');
    expect(resolveDepositMode({ depositCents: 0 }, on)).toBe('none');
    expect(resolveDepositMode({ depositCents: 10000 }, { ...on, enabled: false })).toBe('none');
  });

  it('confirmar o sinal duas vezes confirma e avisa uma vez só', async () => {
    expect((await confirmQuoteDeposit({ companyId: 'c1', bookingId: 'b1', origin: 'owner' })).changed).toBe(true);
    expect((await confirmQuoteDeposit({ companyId: 'c1', bookingId: 'b1', origin: 'owner' })).changed).toBe(false);
    expect(db.bookingStatus).toBe('CONFIRMED');
    expect(db.quote.status).toBe('agendado');
    expect(db.quote.depositStatus).toBe('pago');
    expect(db.sent).toHaveLength(1);
    expect(db.sent[0]).toContain('Confirmado Larissa');
  });

  it('liberar a vaga volta o orçamento para aceito e oferece outro horário', async () => {
    expect((await releaseQuoteDeposit({ companyId: 'c1', bookingId: 'b1', reason: 'liberado' })).changed).toBe(true);
    expect(db.bookingStatus).toBe('CANCELLED');
    expect(db.quote.status).toBe('aceito');
    expect(db.quote.depositStatus).toBe('liberado');
    expect(db.cleared).toBe(1);
    expect(db.sent[0]).toContain('outro horário');
  });

  it('próxima sessão marcada pelo tatuador vem numerada e confirmada', async () => {
    db.quote = { id: 'q1', status: 'agendado', professionalKey: 'p1', sessions: 3, sessionMinutes: 180, bookingIds: ['b1'], phoneNorm: '8591212124', customerName: 'Larissa', description: 'Rosa' };
    await createNextSession('c1', 'q1', new Date('2027-01-10T13:00:00Z'));
    expect(db.created[0]).toMatchObject({ professionalKey: 'p1', durationMinutesOverride: 180, statusOverride: null, metadata: { quoteId: 'q1', session: 2 } });
    expect(db.quote.bookingIds).toEqual(['b1', 'b2']);
  });

  it('Pix automático vence antes da vaga cair (31 min de Pix, mínimo do Mercado Pago)', async () => {
    db.quote = { id: 'q1', status: 'aceito', professionalKey: 'p1', sessions: 1, sessionMinutes: 120, totalPriceCents: 50000, depositCents: 10000, bookingIds: [], phoneNorm: '8591212124' };
    const before = Date.now();
    const r = await createQuoteBooking({ companyId: 'c1', phone: '558591212124', quoteId: 'q1', startsAt: new Date('2027-01-10T13:00:00Z'), customerName: 'Larissa', serviceLabel: 'Sessão 1', professionalLabel: 'Nina' });
    expect(r.ok).toBe(true);
    const exp = db.payments[0].pixExpiresAt.getTime() - before;
    expect(exp).toBeGreaterThanOrEqual(31 * 60_000);
    expect(exp).toBeLessThan(32 * 60_000);
    expect(db.created[0].statusOverride).toBe('PENDING_PAYMENT');
  });
});
