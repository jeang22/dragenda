import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ bookingWheres: [] as any[] }));

const NOW = Date.now();
const rows = [
  {
    id: 'a', phone: 'ig:U1', channel: 'instagram', status: 'open', assignedToUserId: null, lastMessageAt: null, lastMessagePreview: 'oi',
    lastCustomerMessageAt: new Date(NOW - 3 * 3600_000), createdAt: new Date(), updatedAt: new Date(),
    metadata: { instagram: { username: 'fulano' }, whatsappPhone: '11987654321' },
  },
  {
    id: 'b', phone: '5511999990000', channel: 'whatsapp', status: 'open', assignedToUserId: null, lastMessageAt: null, lastMessagePreview: 'oi',
    lastCustomerMessageAt: null, createdAt: new Date(), updatedAt: new Date(), metadata: null,
  },
];

vi.mock('../../infra/prisma', () => ({
  prisma: {
    agendaWhatsAppConversation: {
      findMany: async () => rows.map((r) => ({ ...r, stage: 'novo', stageChangedAt: new Date(0), lostReason: null, messages: [] })),
      findFirst: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
      updateMany: async () => ({ count: 0 }),
    },
    agendaTotemBooking: { findMany: async ({ where }: any) => { h.bookingWheres.push(where); return []; } },
    agendaAttendance: { findMany: async () => [] },
    customer: { findFirst: async () => null },
    agendaQuote: { findFirst: async () => null },
  },
}));

import { getInboxConversation, listInboxConversations, listKanbanCards } from './agendaWhatsAppInbox.service';

describe('inbox channel info', () => {
  it('lists conversations with channel, display name and reply window', async () => {
    const [ig, wa] = await listInboxConversations({ companyId: 'c1' });
    expect(ig).toMatchObject({ channel: 'instagram', displayName: '@fulano', replyWindow: 'open' });
    expect(wa).toMatchObject({ channel: 'whatsapp', displayName: '5511999990000', replyWindow: 'open' });
    expect((ig as any).metadata).toBeUndefined();
  });

  it('thread carries the same fields', async () => {
    expect(await getInboxConversation({ companyId: 'c1', conversationId: 'a' })).toMatchObject({ channel: 'instagram', displayName: '@fulano' });
  });

  it('kanban matches instagram contacts by the WhatsApp they gave, never by the ig key', async () => {
    h.bookingWheres.length = 0;
    const cards = await listKanbanCards('c1');
    expect(cards[0]).toMatchObject({ channel: 'instagram', displayName: '@fulano' });
    expect(h.bookingWheres[0].phone).toEqual({ endsWith: '87654321' });
    expect(h.bookingWheres[1].phone).toEqual({ endsWith: '99990000' });
  });
});
