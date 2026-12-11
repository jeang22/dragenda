import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ open: null as any, updates: [] as any[], stored: [] as any[], notified: [] as string[], queued: [] as any[] }));

vi.mock('./agendaQuotes.service', () => ({
  quoteReferences: () => [],
  quoteNotes: () => [],
  getOpenQuote: async () => db.open,
  createQuote: async (p: any) => ({ id: 'q1', companyId: p.companyId, conversationId: p.conversationId, customerName: p.customerName, phoneNorm: '85991234567', notes: [], references: [] }),
  updateQuote: async (_c: string, _id: string, patch: any) => { db.updates.push(patch); return { id: 'q1', conversationId: 'cv1', phoneNorm: '85991234567', notes: [], references: [], ...patch }; },
  getQuoteById: async () => ({ id: 'q1', conversationId: 'cv1', phoneNorm: '85991234567', notes: [], references: [], ...Object.assign({}, ...db.updates) }),
}));
vi.mock('./agendaQuotes.media', () => ({ storeQuoteReference: async (p: any) => { db.stored.push(p.mime); return 'stored'; } }));
vi.mock('../agenda-whatsapp-inbox/agendaWhatsAppInbox.service', () => ({ upsertInboxConversation: async () => ({ id: 'cv1' }) }));
vi.mock('../whatsapp-outbox/whatsappOutbox.service', () => ({ enqueueWhatsAppMessage: async (m: any) => { db.queued.push(m); return { id: 'o1', status: 'PENDING', deduped: false }; } }));
vi.mock('../whatsapp/whatsappSessionHealth.service', () => ({ notifyAdminWhatsAppText: async (_c: string, t: string) => { db.notified.push(t); } }));
vi.mock('../agenda-whatsapp-agent/agendaWhatsAppAgent.quote', () => ({ panelLink: (id: string) => `https://painel/c/${id}` }));

import { createSiteQuoteRequest, parseSiteQuoteInput, SiteQuoteError } from './agendaQuotes.site';

const input = { name: 'Bia', phone: '(85) 99123-4567', description: 'Rosa fineline com folhas', sizeCm: '12', bodyPart: 'antebraço', firstTattoo: 'sim', serviceName: 'Tatuagem' };

describe('parseSiteQuoteInput', () => {
  it('aceita o formulário do site', () => {
    expect(parseSiteQuoteInput(input)).toMatchObject({ phone: '5585991234567', sizeCm: 12, firstTattoo: true });
  });
  it('recusa telefone inválido', () => {
    expect(() => parseSiteQuoteInput({ ...input, phone: '123' })).toThrow(SiteQuoteError);
  });
  it('recusa ideia vazia', () => {
    expect(() => parseSiteQuoteInput({ ...input, description: ' ' })).toThrow(SiteQuoteError);
  });
});

describe('createSiteQuoteRequest', () => {
  beforeEach(() => { db.open = null; db.updates = []; db.stored = []; db.notified = []; db.queued = []; });

  it('cria o pedido pronto para orçar, guarda as fotos, avisa o dono e o cliente', async () => {
    const res = await createSiteQuoteRequest({
      companyId: 'c1',
      input: parseSiteQuoteInput(input),
      images: [{ buffer: Buffer.from('a'), mime: 'image/jpeg' }, { buffer: Buffer.from('b'), mime: 'image/png' }],
    });
    expect(res).toEqual({ quoteId: 'q1', references: 2 });
    expect(db.updates.at(-1)).toMatchObject({ status: 'aguardando_orcamento', description: 'Tatuagem: Rosa fineline com folhas', sizeCm: 12, bodyPart: 'antebraço', firstTattoo: true });
    expect(db.stored).toEqual(['image/jpeg', 'image/png']);
    expect(db.notified[0]).toContain('no site');
    expect(db.notified[0]).toContain('https://painel/c/cv1');
    expect(db.queued[0]).toMatchObject({ companyId: 'c1', to: '5585991234567', kind: 'site_quote_received', dedupeKey: 'site_quote:q1' });
  });

  it('com pedido já em andamento, não cria outro', async () => {
    db.open = { id: 'q0', status: 'aguardando_orcamento' };
    await expect(createSiteQuoteRequest({ companyId: 'c1', input: parseSiteQuoteInput(input), images: [] })).rejects.toMatchObject({ status: 409 });
    expect(db.updates).toEqual([]);
  });
});
