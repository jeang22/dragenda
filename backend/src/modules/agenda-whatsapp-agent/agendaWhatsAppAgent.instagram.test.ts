import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  saved: [] as Array<{ phone: string }>,
  cleared: [] as string[],
  merged: [] as any[],
  bookings: [] as any[],
  accounts: [] as any[],
}));

vi.mock('./agendaWhatsAppAgent.state', () => ({
  saveState: async (_c: string, phone: string) => { h.saved.push({ phone }); },
  clearState: async (_c: string, phone: string) => { h.cleared.push(phone); },
}));
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({
  mergeInboxConversationMetadataByPhone: async (p: any) => { h.merged.push(p); },
}));
vi.mock('./agendaWhatsAppAgent.data', () => ({
  ensureCustomerAccount: async (p: any) => { h.accounts.push(p); },
  rescheduleBookingById: async () => ({ ok: true }),
}));
vi.mock('../agenda-bookings/agendaBookings.service', () => ({
  createAgendaBooking: async (p: any) => { h.bookings.push(p); return { ok: true, bookingId: 'b1' }; },
}));
vi.mock('../agenda-quotes/agendaQuotes.deposit', () => ({ createQuoteBooking: async () => ({ ok: true, reply: 'ok' }) }));

import {
  ASK_WHATSAPP_REPLY,
  INVALID_WHATSAPP_REPLY,
  handleCustomerPhoneAnswer,
  maybeAskCustomerPhone,
  parseWhatsAppNumber,
} from './agendaWhatsAppAgent.contactPhone';
import { handleConfirming } from './agendaWhatsAppAgent.confirming';

const log = () => undefined;
const confirmingState = () => ({
  step: 'confirming',
  data: { serviceLabel: 'Fineline', professionalLabel: 'Nina', date: '20/12/2026', time: '14:00', startsAt: '2026-12-20T17:00:00.000Z', customerName: 'Ana' },
  lastUpdatedAt: '',
}) as any;

describe('parseWhatsAppNumber', () => {
  it('accepts BR numbers with or without 55 and returns them without 55', () => {
    expect(parseWhatsAppNumber('(11) 98765-4321')).toBe('11987654321');
    expect(parseWhatsAppNumber('+55 11 98765-4321')).toBe('11987654321');
    expect(parseWhatsAppNumber('1133334444')).toBe('1133334444');
    expect(parseWhatsAppNumber('123')).toBeNull();
    expect(parseWhatsAppNumber('sim')).toBeNull();
  });
});

describe('asking an Instagram contact for WhatsApp', () => {
  beforeEach(() => {
    h.saved.length = 0;
    h.merged.length = 0;
    h.bookings.length = 0;
    h.accounts.length = 0;
    h.cleared.length = 0;
  });

  it('asks before confirming and never for WhatsApp contacts', async () => {
    const state = confirmingState();
    const r = await maybeAskCustomerPhone({ state, companyId: 'c1', phone: 'ig:U1', logOutgoing: log });
    expect(r?.reply).toBe(ASK_WHATSAPP_REPLY);
    expect(state.data.awaitingField).toBe('customer_phone');
    expect(h.saved).toEqual([{ phone: 'ig:U1' }]);
    expect(await maybeAskCustomerPhone({ state: confirmingState(), companyId: 'c1', phone: '5511987654321', logOutgoing: log })).toBeNull();
  });

  it('does not ask again once the number is known', async () => {
    const state = confirmingState();
    state.data.customerPhone = '11987654321';
    expect(await maybeAskCustomerPhone({ state, companyId: 'c1', phone: 'ig:U1', logOutgoing: log })).toBeNull();
  });

  it('stores a valid number and shows the confirmation again', async () => {
    const state = confirmingState();
    state.data.awaitingField = 'customer_phone';
    const r = await handleCustomerPhoneAnswer({ state, text: '(11) 98765-4321', companyId: 'c1', phone: 'ig:U1', logOutgoing: log });
    expect(state.data.customerPhone).toBe('11987654321');
    expect(state.data.awaitingField).toBeNull();
    expect(r?.reply).toContain('Fineline');
    expect(h.merged).toEqual([{ companyId: 'c1', phone: 'ig:U1', patch: { whatsappPhone: '11987654321' } }]);
  });

  it('shows the multi-service summary again after the number', async () => {
    const { buildMultiServiceConfirmationPrompt } = await import('./agendaWhatsAppAgent.messages');
    const state: any = {
      step: 'confirming',
      data: {
        awaitingField: 'customer_phone',
        multiService: {
          items: [{ serviceKey: 's1', serviceLabel: 'Fineline' }, { serviceKey: 's2', serviceLabel: 'Cobertura' }],
          picks: [
            { serviceKey: 's1', serviceLabel: 'Fineline', startsAt: '2026-12-20T17:00:00.000Z', date: '20/12/2026', time: '14:00' },
            { serviceKey: 's2', serviceLabel: 'Cobertura', startsAt: '2026-12-20T18:00:00.000Z', date: '20/12/2026', time: '15:00' },
          ],
        },
      },
      lastUpdatedAt: '',
    };
    const r = await handleCustomerPhoneAnswer({ state, text: '11987654321', companyId: 'c1', phone: 'ig:U1', logOutgoing: log });
    expect(r?.reply).toBe(buildMultiServiceConfirmationPrompt(state));
  });

  it('re-asks on an invalid number', async () => {
    const state = confirmingState();
    state.data.awaitingField = 'customer_phone';
    const r = await handleCustomerPhoneAnswer({ state, text: 'não sei', companyId: 'c1', phone: 'ig:U1', logOutgoing: log });
    expect(r?.reply).toBe(INVALID_WHATSAPP_REPLY);
    expect(state.data.customerPhone).toBeUndefined();
  });

  it('books with the WhatsApp number while state stays under the ig key', async () => {
    const state = confirmingState();
    state.data.customerPhone = '11987654321';
    state.data.customerPassword = 'segredo1';
    const templates = { templates: { bookingConfirmation: 'ok {{nome}}' } } as any;
    await handleConfirming({ state, text: 'sim', existingCustomer: null, companyId: 'c1', phone: 'ig:U1', logOutgoing: log, company: { name: 'Studio' }, templates });
    expect(h.bookings[0].phone).toBe('11987654321');
    expect(h.bookings[0].metadata.channel).toBe('instagram');
    expect(h.accounts[0].phone).toBe('11987654321');
    expect(h.cleared).toEqual(['ig:U1']);
  });

  it('never books an Instagram contact without a WhatsApp number (multi-service included)', async () => {
    const state: any = {
      step: 'confirming',
      data: {
        customerName: 'Ana',
        multiService: {
          items: [{ serviceKey: 's1' }, { serviceKey: 's2' }],
          picks: [
            { serviceKey: 's1', startsAt: '2026-12-20T17:00:00.000Z' },
            { serviceKey: 's2', startsAt: '2026-12-20T18:00:00.000Z' },
          ],
        },
      },
      lastUpdatedAt: '',
    };
    const templates = { templates: { bookingConfirmation: 'ok' } } as any;
    const r = await handleConfirming({ state, text: 'sim', existingCustomer: null, companyId: 'c1', phone: 'ig:U1', logOutgoing: log, company: { name: 'Studio' }, templates });
    expect(r?.reply).toBe(ASK_WHATSAPP_REPLY);
    expect(state.data.awaitingField).toBe('customer_phone');
    expect(h.bookings).toHaveLength(0);
    expect(h.accounts).toHaveLength(0);
  });

  it('keeps WhatsApp bookings on their own phone', async () => {
    const state = confirmingState();
    const templates = { templates: { bookingConfirmation: 'ok' } } as any;
    await handleConfirming({ state, text: 'sim', existingCustomer: { name: 'Ana' } as any, companyId: 'c1', phone: '5511987654321', logOutgoing: log, company: { name: 'Studio' }, templates });
    expect(h.bookings[0].phone).toBe('5511987654321');
    expect(h.bookings[0].metadata.channel).toBe('whatsapp');
  });
});
