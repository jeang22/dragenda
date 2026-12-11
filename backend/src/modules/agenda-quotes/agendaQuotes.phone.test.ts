import { describe, expect, it, vi } from 'vitest';

vi.mock('../../infra/prisma', () => ({ prisma: {} }));

import { quotePhoneKeys } from './agendaQuotes.service';

describe('quotePhoneKeys', () => {
  it('acha o pedido do site (com 9) quando o WhatsApp chega sem o 9', () => {
    expect(quotePhoneKeys('558588881111')).toContain('85988881111');
  });
  it('acha o pedido salvo sem 9 quando o cliente escreve com 9', () => {
    expect(quotePhoneKeys('5585988881111')).toContain('8588881111');
  });
  it('Instagram continua pela chave ig:', () => {
    expect(quotePhoneKeys('ig:123')).toEqual(['ig:123']);
  });
});
