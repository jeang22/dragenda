import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  bookingStatus: 'AWAITING_DEPOSIT',
  quote: null as any,
  sent: [] as Array<{ key: string; text: string }>,
  created: [] as any[],
  igWindowClosed: true,
}));

vi.mock('../../infra/prisma', () => ({
  prisma: {
    agendaTotemBooking: {
      updateMany: async ({ where, data }: any) => {
        if (!where.status.in.includes(db.bookingStatus)) return { count: 0 };
        db.bookingStatus = data.status;
        return { count: 1 };
      },
      update: async () => ({}),
      findFirst: async () => ({ id: 'b1', phone: '5511987654321', startsAt: new Date('2026-12-15T17:00:00Z'), customerName: 'Ana', metadata: { quoteId: 'q1', serviceLabel: 'Sessão 1' } }),
    },
    company: { findUnique: async () => ({ name: 'Studio' }) },
  },
}));
vi.mock('../payments/payments.service', () => ({ paymentService: { createPayment: async () => ({}) } }));
vi.mock('./agendaQuotes.settings', () => ({ getDepositSettings: async () => ({ enabled: false }) }));
vi.mock('../whatsapp/whatsappSessionHealth.service', () => ({ notifyAdminWhatsAppText: async () => undefined }));
vi.mock('../agenda-bookings/agendaBookings.service', () => ({
  createAgendaBooking: async (p: any) => { db.created.push(p); return { ok: true, bookingId: `b${db.created.length + 1}` }; },
}));
vi.mock('./agendaQuotes.service', () => ({
  quoteBookingIds: (q: any) => q.bookingIds ?? [],
  getQuoteById: async () => db.quote,
  updateQuote: async (_c: string, _id: string, patch: any) => (db.quote = { ...db.quote, ...patch }),
  quoteCustomerPhone: async () => 'ig:U1',
}));
vi.mock('../channels/sendToContact', async () => {
  const actual = await vi.importActual<any>('../channels/sendToContact');
  return {
    ...actual,
    sendToContact: async (_c: string, key: string, text: string) => {
      if (key.startsWith('ig:') && db.igWindowClosed) throw new actual.ChannelWindowError();
      db.sent.push({ key, text });
    },
  };
});
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({ appendInboxMessage: async () => undefined }));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.state', () => ({ clearAgendaWhatsAppConversationState: async () => undefined }));
vi.mock('../agenda-whatsapp-templates/agendaWhatsAppTemplates.service', () => ({
  getAgendaWhatsAppTemplates: async () => ({ templates: { bookingConfirmation: 'Confirmado {{nome}}' } }),
}));

import { afterQuoteBookingReleased, confirmQuoteDeposit, createNextSession } from './agendaQuotes.deposit';

describe('orçamento de cliente do Instagram', () => {
  beforeEach(() => {
    db.bookingStatus = 'AWAITING_DEPOSIT';
    db.sent = [];
    db.created = [];
    db.igWindowClosed = true;
  });

  it('next session is booked with the WhatsApp number of the first booking, never the ig key', async () => {
    db.quote = { id: 'q1', status: 'agendado', bookingIds: ['b1'], sessions: 3, sessionMinutes: 180, professionalKey: 'p1', customerName: 'Ana', description: 'Rosa' };
    const r = await createNextSession('c1', 'q1', new Date('2026-12-30T15:00:00Z'));
    expect(r.ok).toBe(true);
    expect(db.created[0].phone).toBe('5511987654321');
  });

  it('deposit confirmation falls back to WhatsApp when the Instagram window is closed', async () => {
    db.quote = { id: 'q1', status: 'aguardando_sinal', bookingIds: ['b1'] };
    await confirmQuoteDeposit({ companyId: 'c1', bookingId: 'b1', origin: 'owner' });
    expect(db.sent).toEqual([{ key: '5511987654321', text: expect.stringContaining('Confirmado') }]);
  });

  it('deposit confirmation goes by DM while the window is open', async () => {
    db.igWindowClosed = false;
    db.quote = { id: 'q1', status: 'aguardando_sinal', bookingIds: ['b1'] };
    await confirmQuoteDeposit({ companyId: 'c1', bookingId: 'b1', origin: 'owner' });
    expect(db.sent.map((s) => s.key)).toEqual(['ig:U1']);
  });

  it('released slot notice also falls back to WhatsApp', async () => {
    db.quote = { id: 'q1', status: 'aguardando_sinal', bookingIds: ['b1'] };
    await afterQuoteBookingReleased('c1', 'b1');
    expect(db.sent.map((s) => s.key)).toEqual(['5511987654321']);
  });
});
