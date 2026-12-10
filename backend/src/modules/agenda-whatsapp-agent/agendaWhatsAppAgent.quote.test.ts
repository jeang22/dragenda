import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ quote: null as any, priceMode: 'misto' as string, notified: [] as string[], lostReason: null as string | null }));

vi.mock('../../infra/prisma', () => ({
  prisma: {
    company: { findUnique: async () => ({ segment: 'tatuagem' }) },
    customer: { findFirst: async () => null },
    agendaWhatsAppConversation: { findFirst: async () => ({ id: 'conv-1' }) },
  },
}));
vi.mock('../agenda-config/agendaConfig.routes.normalizeGoogleReview', () => ({
  getSettingValue: async () => ({ value: { mode: db.priceMode } }),
}));
vi.mock('./agendaWhatsAppAgent.state', () => ({ saveState: async () => undefined }));
vi.mock('../whatsapp/whatsappSessionHealth.service', () => ({
  notifyAdminWhatsAppText: async (_c: string, msg: string) => { db.notified.push(msg); },
}));
vi.mock('../agenda-quotes/agendaQuotes.service', () => ({
  getOpenQuote: async () => (db.quote && !['agendado', 'recusado', 'cancelado'].includes(db.quote.status) ? db.quote : null),
  createQuote: async (p: any) => (db.quote = { id: 'q1', status: 'coletando', description: null, sizeCm: null, bodyPart: null, firstTattoo: null, notes: [], references: [], phoneNorm: '8591212124', conversationId: p.conversationId, customerName: null }),
  updateQuote: async (_c: string, _id: string, patch: any) => (db.quote = { ...db.quote, ...patch }),
  appendQuoteNote: async (_c: string, _id: string, text: string) => (db.quote = { ...db.quote, notes: [...db.quote.notes, { text }] }),
  syncQuoteStage: async (_q: any, lostReason?: string) => { db.lostReason = lostReason ?? null; },
  quoteNotes: (q: any) => q.notes,
  quoteReferences: (q: any) => q.references,
}));

import { handleQuoteFlow, nextQuoteStep } from './agendaWhatsAppAgent.quote';

function ctx(text: string, state: any) {
  return { state, text, companyId: 'c1', phone: '558591212124', services: [{ id: 's1', name: 'Fineline pequena' }], logOutgoing: () => undefined };
}

describe('triagem de orçamento no bot', () => {
  beforeEach(() => { db.quote = null; db.priceMode = 'misto'; db.notified = []; });

  it('ordem dos dados: descrição, tamanho, local, primeira tattoo, referências', () => {
    expect(nextQuoteStep({ description: null, sizeCm: null, bodyPart: null, firstTattoo: null })).toBe('description');
    expect(nextQuoteStep({ description: 'rosa', sizeCm: 12, bodyPart: null, firstTattoo: null })).toBe('body');
    expect(nextQuoteStep({ description: 'rosa', sizeCm: 12, bodyPart: 'braço', firstTattoo: false })).toBe('refs');
  });

  it('pedido personalizado passa pela triagem completa e chega ao dono', async () => {
    const state: any = { step: 'collecting', data: {}, lastUpdatedAt: '' };
    expect((await handleQuoteFlow(ctx('quero fazer uma rosa', state)))!.reply).toContain('Flash');
    expect(state.data.awaitingField).toBe('quote_kind');

    expect((await handleQuoteFlow(ctx('2', state)))!.reply).toContain('sua ideia');
    expect((await handleQuoteFlow(ctx('Rosa fineline com dois botões, uns 12cm', state)))!.reply).toContain('parte do corpo');
    expect(db.quote.sizeCm).toBe(12);
    expect((await handleQuoteFlow(ctx('antebraço interno', state)))!.reply).toContain('primeira');
    expect((await handleQuoteFlow(ctx('não', state)))!.reply).toContain('referência');
    expect((await handleQuoteFlow(ctx('pronto', state)))!.reply).toContain('tatuador');
    expect(db.quote.status).toBe('aguardando_orcamento');
    expect(db.notified[0]).toContain('antebraço interno');
  });

  it('flash segue o funil normal e não pergunta de novo', async () => {
    const state: any = { step: 'collecting', data: { awaitingField: 'quote_kind' }, lastUpdatedAt: '' };
    expect(await handleQuoteFlow(ctx('1', state))).toBeNull();
    expect(await handleQuoteFlow(ctx('quero marcar', state))).toBeNull();
  });

  it('serviço citado pelo nome vai direto ao funil normal', async () => {
    expect(await handleQuoteFlow(ctx('quero uma fineline pequena', { step: 'collecting', data: {}, lastUpdatedAt: '' }))).toBeNull();
  });

  it('empresa de preço fixo não entra no orçamento', async () => {
    db.priceMode = 'fixo';
    expect(await handleQuoteFlow(ctx('quero uma rosa', { step: 'collecting', data: {}, lastUpdatedAt: '' }))).toBeNull();
  });

  it('aguardando orçamento: anota e avisa que está com o tatuador', async () => {
    db.quote = { id: 'q1', status: 'aguardando_orcamento', notes: [], references: [] };
    const r = await handleQuoteFlow(ctx('esqueci de dizer, quero colorida', { step: 'collecting', data: {}, lastUpdatedAt: '' }));
    expect(r!.reply).toContain('já está com o tatuador');
    expect(db.quote.notes[0].text).toContain('colorida');
  });

  describe('resposta ao orçamento enviado', () => {
    const sent = () => ({ id: 'q1', status: 'enviado', notes: [], references: [], phoneNorm: '8591212124', professionalKey: 'p1', sessionMinutes: 150, description: 'Rosa' });

    it('pedir desconto vai para negociação e avisa o dono', async () => {
      db.quote = sent();
      const r = await handleQuoteFlow(ctx('tá meio caro, faz por 400?', { step: 'collecting', data: {}, lastUpdatedAt: '' }));
      expect(db.quote.status).toBe('negociando');
      expect(r!.reply).toContain('falar com o tatuador');
      expect(db.notified[0]).toContain('400');
    });

    it('recusa marca perdido com o motivo', async () => {
      db.quote = sent();
      const r = await handleQuoteFlow(ctx('3', { step: 'collecting', data: {}, lastUpdatedAt: '' }));
      expect(db.quote.status).toBe('recusado');
      expect(db.lostReason).toBe('3');
      expect(r!.reply).toContain('Obrigado');
    });

    it('resposta confusa repete as opções', async () => {
      db.quote = sent();
      const r = await handleQuoteFlow(ctx('hmm deixa eu ver', { step: 'collecting', data: {}, lastUpdatedAt: '' }));
      expect(db.quote.status).toBe('enviado');
      expect(r!.reply).toContain('1️⃣');
    });

    it('aceite marca aceito', async () => {
      db.quote = sent();
      await handleQuoteFlow(ctx('1', { step: 'collecting', data: {}, lastUpdatedAt: '' }));
      expect(db.quote.status).toBe('aceito');
    });
  });
});
