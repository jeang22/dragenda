import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  dedupe: new Set<string>(),
  dispatched: [] as any[],
  sent: [] as Array<{ key: string; text: string }>,
  inbox: [] as any[],
  merged: [] as any[],
  convoMeta: null as any,
  companyByIg: { IG1: 'c1' } as Record<string, string>,
  reply: 'resposta do bot',
}));

vi.mock('../../infra/prisma', () => ({
  prisma: {
    whatsAppMessageDedupe: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const d of data) {
          const k = `${d.companyId}:${d.direction}:${d.provider}:${d.messageId}`;
          if (!h.dedupe.has(k)) { h.dedupe.add(k); count += 1; }
        }
        return { count };
      },
      findFirst: async ({ where }: any) =>
        h.dedupe.has(`${where.companyId}:${where.direction}:${where.provider}:${where.messageId}`) ? { id: 'x' } : null,
    },
    agendaWhatsAppConversation: { findUnique: async () => (h.convoMeta === undefined ? null : { metadata: h.convoMeta }) },
  },
}));
vi.mock('./instagram.account', () => ({
  findCompanyIdByIgUserId: async (id: string) => h.companyByIg[id] ?? null,
  getInstagramAccount: async () => ({ igUserId: 'IG1', username: 'studio', token: 'T', expiresAt: '' }),
}));
vi.mock('./instagram.client', () => ({ getInstagramProfile: async () => ({ username: 'fulano', name: 'Fulano' }) }));
vi.mock('../whatsapp/whatsappInboundDispatcher.service', () => ({
  dispatchWhatsAppInboundMessage: async (input: any) => { h.dispatched.push(input); return { reply: h.reply }; },
}));
vi.mock('../channels/sendToContact', () => ({ sendToContact: async (_c: string, key: string, text: string) => { h.sent.push({ key, text }); } }));
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({
  appendInboxMessage: async (p: any) => { h.inbox.push(p); },
  mergeInboxConversationMetadataByPhone: async (p: any) => { h.merged.push(p); },
}));

import { handleInstagramEvent, parseInstagramEvents, verifyInstagramSignature } from './instagram.webhook';

const sign = (body: Buffer, secret: string) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

const payload = (message: Record<string, unknown>, sender = 'U1', recipient = 'IG1') => ({
  object: 'instagram',
  entry: [{ id: 'IG1', time: 1, messaging: [{ sender: { id: sender }, recipient: { id: recipient }, timestamp: 1700000000000, message }] }],
});

describe('verifyInstagramSignature', () => {
  const body = Buffer.from('{"a":1}');
  it('accepts a valid signature and rejects wrong or missing ones', () => {
    expect(verifyInstagramSignature(body, sign(body, 's3cret'), 's3cret')).toBe(true);
    expect(verifyInstagramSignature(body, sign(body, 'other'), 's3cret')).toBe(false);
    expect(verifyInstagramSignature(body, undefined, 's3cret')).toBe(false);
    expect(verifyInstagramSignature(Buffer.from('{"a": 1}'), sign(body, 's3cret'), 's3cret')).toBe(false);
  });
});

describe('parseInstagramEvents', () => {
  it('parses text, image and echo events', () => {
    expect(parseInstagramEvents(payload({ mid: 'm1', text: 'oi' }))).toEqual([
      { igUserId: 'IG1', igsid: 'U1', mid: 'm1', text: 'oi', isEcho: false, timestamp: 1700000000000 },
    ]);
    const [img] = parseInstagramEvents(payload({ mid: 'm2', attachments: [{ type: 'image', payload: { url: 'https://cdn/x.jpg' } }] }));
    expect(img).toMatchObject({ mid: 'm2', text: '', imageUrl: 'https://cdn/x.jpg', isEcho: false });
    const [echo] = parseInstagramEvents(payload({ mid: 'm3', text: 'do app', is_echo: true }, 'IG1', 'U9'));
    expect(echo).toMatchObject({ igsid: 'U9', isEcho: true, text: 'do app' });
    const [audio] = parseInstagramEvents(payload({ mid: 'm4', attachments: [{ type: 'audio', payload: { url: 'u' } }] }));
    expect(audio.media).toBe('audio');
  });

  it('drops deleted, unsupported and non-instagram events', () => {
    expect(parseInstagramEvents(payload({ mid: 'm1', is_deleted: true }))).toEqual([]);
    expect(parseInstagramEvents(payload({ mid: 'm1', is_unsupported: true }))).toEqual([]);
    expect(parseInstagramEvents({ object: 'page', entry: [] })).toEqual([]);
    expect(parseInstagramEvents(payload({ mid: 'm1', attachments: [{ type: 'story_mention', payload: { url: 'u' } }] }))).toEqual([]);
    expect(parseInstagramEvents(null)).toEqual([]);
  });
});

describe('handleInstagramEvent', () => {
  beforeEach(() => {
    h.dedupe.clear();
    h.dispatched.length = 0;
    h.sent.length = 0;
    h.inbox.length = 0;
    h.merged.length = 0;
    h.convoMeta = {};
    h.reply = 'resposta do bot';
  });
  const base = { igUserId: 'IG1', igsid: 'U1', mid: 'm1', text: 'oi', isEcho: false, timestamp: 1 };

  it('dispatches text to the bot and replies through sendToContact', async () => {
    await handleInstagramEvent(base);
    expect(h.dispatched).toEqual([expect.objectContaining({ companyId: 'c1', phone: 'ig:U1', text: 'oi' })]);
    expect(h.sent).toEqual([{ key: 'ig:U1', text: 'resposta do bot' }]);
  });

  it('ignores unknown accounts and duplicated deliveries', async () => {
    await handleInstagramEvent({ ...base, igUserId: 'IGX' });
    expect(h.dispatched).toHaveLength(0);
    await handleInstagramEvent(base);
    await handleInstagramEvent(base);
    expect(h.dispatched).toHaveLength(1);
  });

  it('skips echoes of our own sends and logs other echoes as human', async () => {
    h.dedupe.add('c1:out:instagram:m-ours');
    await handleInstagramEvent({ ...base, mid: 'm-ours', isEcho: true });
    expect(h.inbox).toHaveLength(0);
    await handleInstagramEvent({ ...base, mid: 'm-app', isEcho: true, text: 'respondi pelo app' }, fetch, async () => undefined);
    expect(h.inbox).toEqual([expect.objectContaining({ phone: 'ig:U1', direction: 'out', source: 'human', text: 'respondi pelo app' })]);
    expect(h.dispatched).toHaveLength(0);
  });

  it('waits before logging an echo so our own in-flight send can record its id', async () => {
    const sleep = async () => { h.dedupe.add('c1:out:instagram:m-late'); };
    await handleInstagramEvent({ ...base, mid: 'm-late', isEcho: true, text: 'resposta longa do bot' }, fetch, sleep);
    expect(h.inbox).toHaveLength(0);
  });

  it('downloads images and passes them to the dispatcher', async () => {
    const fetchImpl = vi.fn(async () => new Response(Buffer.from([1, 2, 3]), { status: 200, headers: { 'Content-Type': 'image/jpeg' } }));
    await handleInstagramEvent({ ...base, text: '', imageUrl: 'https://cdn/x.jpg' }, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledWith('https://cdn/x.jpg');
    const d = h.dispatched[0];
    expect(d.media).toBe('image');
    expect(d.image.mime).toBe('image/jpeg');
    expect(Buffer.from(d.image.buffer)).toEqual(Buffer.from([1, 2, 3]));
  });

  it('stores the instagram profile on first contact only', async () => {
    h.convoMeta = {};
    await handleInstagramEvent(base);
    expect(h.merged).toEqual([{ companyId: 'c1', phone: 'ig:U1', patch: { instagram: { username: 'fulano', name: 'Fulano' } } }]);
    h.merged.length = 0;
    h.convoMeta = { instagram: { username: 'fulano' } };
    await handleInstagramEvent({ ...base, mid: 'm9' });
    expect(h.merged).toHaveLength(0);
  });

  it('does not send an empty reply', async () => {
    h.reply = '';
    await handleInstagramEvent(base);
    expect(h.sent).toHaveLength(0);
  });
});
