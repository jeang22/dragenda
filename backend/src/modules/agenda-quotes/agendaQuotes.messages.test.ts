import { describe, expect, it } from 'vitest';
import { formatBRL, formatDuration, quoteOffer } from './agendaQuotes.messages';

describe('mensagem do orçamento', () => {
  it('formata valores e duração', () => {
    expect(formatBRL(45000)).toBe('R$ 450,00');
    expect(formatDuration(150)).toBe('2h30');
    expect(formatDuration(120)).toBe('2h');
    expect(formatDuration(45)).toBe('45 min');
  });

  it('mostra valor, sessões, sinal e as opções numeradas', () => {
    const msg = quoteOffer({ description: 'Rosa fineline', totalPriceCents: 45000, sessions: 2, sessionMinutes: 150, depositCents: 10000, messageToCustomer: 'Traço bem fino.' }, 'Nina');
    expect(msg).toContain('R$ 450,00');
    expect(msg).toContain('2 sessões de 2h30');
    expect(msg).toContain('Nina');
    expect(msg).toContain('R$ 100,00');
    expect(msg).toContain('Traço bem fino.');
    expect(msg).toContain('1️⃣');
    expect(msg).toContain('3️⃣');
  });

  it('sessão única e sem sinal', () => {
    const msg = quoteOffer({ description: null, totalPriceCents: 30000, sessions: 1, sessionMinutes: 90, depositCents: 0, messageToCustomer: null }, null);
    expect(msg).toContain('1 sessão de 1h30');
    expect(msg).not.toContain('Sinal');
  });
});
