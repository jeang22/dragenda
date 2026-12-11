import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  waSent: [] as Array<{ companyId: string; phone: string; text: string }>,
  igSent: [] as Array<{ igsid: string; text: string; humanAgent?: boolean }>,
  dedupe: [] as Array<{ messageId: string; direction: string; provider: string }>,
  lastCustomerMessageAt: null as Date | null,
  account: { igUserId: 'IG1', username: 'studio', token: 'T', expiresAt: '2027-01-01T00:00:00.000Z' } as any,
}));

vi.mock('../whatsapp/whatsapp.manager', () => ({
  whatsappManager: { sendText: async (companyId: string, phone: string, text: string) => { h.waSent.push({ companyId, phone, text }); } },
}));
vi.mock('../instagram/instagram.account', () => ({ getInstagramAccount: async () => h.account }));
vi.mock('../instagram/instagram.client', () => ({
  sendInstagramText: async (p: any) => {
    h.igSent.push({ igsid: p.igsid, text: p.text, humanAgent: p.humanAgent });
    await p.onSent?.('mid-1');
    if (p.text === 'falha no 2º pedaço') throw new Error('boom');
    return ['mid-1'];
  },
}));
vi.mock('../../infra/prisma', () => ({
  prisma: {
    agendaWhatsAppConversation: { findUnique: async () => ({ lastCustomerMessageAt: h.lastCustomerMessageAt }) },
    whatsAppMessageDedupe: { createMany: async ({ data }: any) => { h.dedupe.push(...data); return { count: data.length }; } },
  },
}));

import { ChannelWindowError, InstagramNotConnectedError, instagramReplyWindow, sendToContact } from './sendToContact';

const NOW = new Date('2026-12-11T12:00:00.000Z');
const hoursAgo = (n: number) => new Date(NOW.getTime() - n * 3600_000);

describe('instagramReplyWindow', () => {
  it('is open up to 24h, human-only up to 7 days, then closed', () => {
    expect(instagramReplyWindow(hoursAgo(2), NOW)).toBe('open');
    expect(instagramReplyWindow(hoursAgo(72), NOW)).toBe('human_only');
    expect(instagramReplyWindow(hoursAgo(24 * 8), NOW)).toBe('closed');
    expect(instagramReplyWindow(null, NOW)).toBe('closed');
  });
});

describe('sendToContact', () => {
  beforeEach(() => {
    h.waSent.length = 0;
    h.igSent.length = 0;
    h.dedupe.length = 0;
    h.account = { igUserId: 'IG1', username: 'studio', token: 'T', expiresAt: '2027-01-01T00:00:00.000Z' };
  });

  it('sends WhatsApp keys through Baileys only', async () => {
    await sendToContact('c1', '5511987654321', 'oi', { now: NOW });
    expect(h.waSent).toEqual([{ companyId: 'c1', phone: '5511987654321', text: 'oi' }]);
    expect(h.igSent).toHaveLength(0);
  });

  it('sends within 24h without tag and records the sent id for echo filtering', async () => {
    h.lastCustomerMessageAt = hoursAgo(2);
    await sendToContact('c1', 'ig:U1', 'oi', { now: NOW });
    expect(h.igSent).toEqual([{ igsid: 'U1', text: 'oi', humanAgent: false }]);
    expect(h.waSent).toHaveLength(0);
    expect(h.dedupe).toEqual([expect.objectContaining({ messageId: 'mid-1', direction: 'out', provider: 'instagram' })]);
  });

  it('records sent chunk ids even when a later chunk fails', async () => {
    h.lastCustomerMessageAt = hoursAgo(1);
    await expect(sendToContact('c1', 'ig:U1', 'falha no 2º pedaço', { now: NOW })).rejects.toThrow('boom');
    expect(h.dedupe.map((d) => d.messageId)).toEqual(['mid-1']);
  });

  it('uses HUMAN_AGENT for human sends between 24h and 7 days', async () => {
    h.lastCustomerMessageAt = hoursAgo(72);
    await sendToContact('c1', 'ig:U1', 'oi', { human: true, now: NOW });
    expect(h.igSent[0].humanAgent).toBe(true);
  });

  it('refuses bot sends after 24h and any send after 7 days', async () => {
    h.lastCustomerMessageAt = hoursAgo(72);
    await expect(sendToContact('c1', 'ig:U1', 'oi', { now: NOW })).rejects.toBeInstanceOf(ChannelWindowError);
    h.lastCustomerMessageAt = hoursAgo(24 * 8);
    await expect(sendToContact('c1', 'ig:U1', 'oi', { human: true, now: NOW })).rejects.toThrow(
      'Fora da janela do Instagram: o cliente precisa mandar mensagem primeiro.'
    );
    expect(h.igSent).toHaveLength(0);
  });

  it('fails clearly when the studio has no Instagram connected', async () => {
    h.lastCustomerMessageAt = hoursAgo(1);
    h.account = null;
    await expect(sendToContact('c1', 'ig:U1', 'oi', { now: NOW })).rejects.toBeInstanceOf(InstagramNotConnectedError);
  });
});
