import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ quote: null as any, appended: [] as any[] }));

vi.mock('./agendaQuotes.service', () => ({
  getOpenQuote: async () => db.quote,
  appendQuoteReference: async (_c: string, _id: string, ref: any) => { db.appended.push(ref); },
  appendQuoteNote: async (_c: string, _id: string, text: string) => { db.appended.push({ note: text }); },
}));

import { storeQuoteReference } from './agendaQuotes.media';

const img = { companyId: 'c1', phone: '558591212124', buffer: Buffer.from('x'), mime: 'image/jpeg' };

describe('storeQuoteReference', () => {
  beforeEach(() => { db.quote = { id: 'q1', status: 'coletando' }; db.appended = []; });

  it('salva a imagem no orçamento aberto', async () => {
    const upload = vi.fn(async () => ({ key: 'quotes/c1/q1/a.jpg' }));
    expect(await storeQuoteReference({ ...img, upload })).toBe('stored');
    expect(db.appended[0]).toEqual({ key: 'quotes/c1/q1/a.jpg', mime: 'image/jpeg' });
  });

  it('sem orçamento aberto não faz nada', async () => {
    db.quote = null;
    const upload = vi.fn();
    expect(await storeQuoteReference({ ...img, upload })).toBe('no_quote');
    expect(upload).not.toHaveBeenCalled();
  });

  it('orçamento já enviado não recebe referência', async () => {
    db.quote = { id: 'q1', status: 'enviado' };
    expect(await storeQuoteReference({ ...img, upload: vi.fn() })).toBe('no_quote');
  });

  it('ignora o que não é imagem ou é grande demais', async () => {
    const upload = vi.fn();
    expect(await storeQuoteReference({ ...img, mime: 'application/pdf', upload })).toBe('not_image');
    expect(await storeQuoteReference({ ...img, buffer: Buffer.alloc(9 * 1024 * 1024), upload })).toBe('not_image');
    expect(upload).not.toHaveBeenCalled();
  });

  it('sem armazenamento: anota para o dono ver no WhatsApp', async () => {
    const upload = vi.fn(async () => { throw new Error('R2 não configurado'); });
    expect(await storeQuoteReference({ ...img, upload })).toBe('no_storage');
    expect(db.appended[0].note).toContain('ver no WhatsApp');
  });
  it('sem armazenamento usa a nota de quem chamou', async () => {
    const upload = vi.fn(async () => { throw new Error('sem r2'); });
    expect(await storeQuoteReference({ ...img, upload, fallbackNote: 'Foto pelo site' })).toBe('no_storage');
    expect(db.appended[0]).toEqual({ note: 'Foto pelo site' });
  });
});
