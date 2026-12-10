import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ quote: null as any, sent: [] as string[], settings: { enabled: false } as any }));

vi.mock('./agendaQuotes.service', () => ({
  getQuoteById: async () => db.quote,
  updateQuote: async (_c: string, _id: string, patch: any) => (db.quote = { ...db.quote, ...patch }),
  quoteCustomerPhone: async () => '558591212124',
}));
vi.mock('./agendaQuotes.settings', () => ({ getDepositSettings: async () => db.settings }));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.data', () => ({ getAgendaProfessionals: async () => [{ id: 'p1', name: 'Nina' }] }));
vi.mock('../whatsapp/whatsapp.manager', () => ({ whatsappManager: { sendText: async (_c: string, _p: string, t: string) => { db.sent.push(t); } } }));
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({ appendInboxMessage: async () => undefined }));

import { sendQuoteOffer } from './agendaQuotes.send';

const offer = { professionalKey: 'p1', totalPriceCents: 50000, sessions: 1, sessionMinutes: 120, depositCents: 10000 };

describe('envio do orçamento', () => {
  beforeEach(() => {
    db.quote = { id: 'q1', status: 'aguardando_orcamento', description: 'Rosa', history: [], sentAt: null };
    db.sent = [];
  });

  it('estúdio sem sinal ligado: o orçamento não promete sinal', async () => {
    db.settings = { enabled: false };
    await sendQuoteOffer('c1', 'q1', offer);
    expect(db.quote.depositCents).toBe(0);
    expect(db.sent[0]).not.toContain('Sinal');
  });

  it('estúdio com sinal ligado: mantém o sinal do dono', async () => {
    db.settings = { enabled: true };
    await sendQuoteOffer('c1', 'q1', offer);
    expect(db.quote.depositCents).toBe(10000);
    expect(db.sent[0]).toContain('Sinal');
  });
});
