import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  detectGreeting,
  detectHandoff,
  detectIntent,
  detectNo,
  detectPriceInquiry,
  detectYes,
  extractDateAndTime,
  parsePickIndex,
} from './agendaWhatsAppAgent.intents';

// Quinta-feira, 10/12/2026, 12:00 em São Paulo.
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T15:00:00Z'));
});
afterAll(() => vi.useRealTimers());

describe('detectIntent', () => {
  it('cancelar/remarcar vencem "horário"/"agenda"', () => {
    expect(detectIntent('quero cancelar meu horário')).toBe('cancel');
    expect(detectIntent('cancela minha agenda')).toBe('cancel');
    expect(detectIntent('preciso remarcar o horário de amanhã')).toBe('reschedule');
    expect(detectIntent('quero marcar um horário')).toBe('book');
  });
});

describe('detectYes / detectNo', () => {
  it('"não" com "pode ser"/"ok" é não', () => {
    for (const t of ['não, pode ser outro dia', 'nao ok', 'isso não']) {
      expect(detectYes(t)).toBe(false);
      expect(detectNo(t)).toBe(true);
    }
  });
  it('"sim, mas muda..." é não (quer alterar)', () => {
    expect(detectYes('sim, mas muda o horário')).toBe(false);
    expect(detectNo('sim, mas muda o horário')).toBe(true);
  });
  it('"sim, pode cancelar" é sim', () => {
    expect(detectYes('sim, pode cancelar')).toBe(true);
    expect(detectNo('sim, pode cancelar')).toBe(false);
  });
  it('gírias de confirmação', () => {
    for (const t of ['show', 'isso', 'bora', 'isso mesmo', 'sim', 'ok', 'pode ser', 'fechado', 'perfeito', 's']) {
      expect(detectYes(t)).toBe(true);
    }
  });
  it('cancelar/mudar sozinhos são não', () => {
    expect(detectNo('cancelar')).toBe(true);
    expect(detectNo('quero mudar')).toBe(true);
    expect(detectYes('quero mudar')).toBe(false);
  });
  it('texto neutro não é nem sim nem não', () => {
    expect(detectYes('qual o endereço?')).toBe(false);
    expect(detectNo('qual o endereço?')).toBe(false);
  });
});

describe('detectHandoff', () => {
  it('"pessoa" solta não chama humano', () => {
    expect(detectHandoff('tem horário pra pessoa que eu indiquei?')).toBe(false);
    expect(detectHandoff('cancelar tudo')).toBe(false);
  });
  it('pedido explícito chama humano', () => {
    expect(detectHandoff('quero falar com uma pessoa')).toBe(true);
    expect(detectHandoff('atendente por favor')).toBe(true);
    expect(detectHandoff('quero falar com alguém')).toBe(true);
    expect(detectHandoff('estou irritada')).toBe(true);
  });
});

describe('detectGreeting', () => {
  it('saudação pura, com acento', () => {
    expect(detectGreeting('olá')).toBe(true);
    expect(detectGreeting('Oi, tudo bem?')).toBe(true);
    expect(detectGreeting('boa tarde!')).toBe(true);
  });
  it('saudação com pedido não é só saudação', () => {
    expect(detectGreeting('oi, quero marcar corte amanhã 15h')).toBe(false);
  });
});

describe('detectPriceInquiry', () => {
  it('não confunde tempo com preço', () => {
    expect(detectPriceInquiry('quanto tempo demora?')).toBe(false);
    expect(detectPriceInquiry('sai que horas?')).toBe(false);
  });
  it('pergunta de preço', () => {
    expect(detectPriceInquiry('quanto custa o corte?')).toBe(true);
    expect(detectPriceInquiry('quanto é?')).toBe(true);
    expect(detectPriceInquiry('qual o valor?')).toBe(true);
  });
});

describe('parsePickIndex', () => {
  it('ignora horas e quantidades', () => {
    expect(parsePickIndex('quero o das 14h')).toBe(null);
    expect(parsePickIndex('2 pessoas')).toBe(null);
  });
  it('lê o número da opção', () => {
    expect(parsePickIndex('2')).toBe(2);
    expect(parsePickIndex('quero o 1')).toBe(1);
  });
});

describe('extractDateAndTime', () => {
  const t = (s: string) => extractDateAndTime(s).time;
  const d = (s: string) => extractDateAndTime(s).date;

  it('depois de amanhã', () => {
    expect(d('depois de amanhã')).toEqual({ day: 12, month: 12, year: 2026 });
    expect(d('amanhã')).toEqual({ day: 11, month: 12, year: 2026 });
  });
  it('próxima semana / semana que vem = segunda seguinte', () => {
    expect(d('próxima semana')).toEqual({ day: 14, month: 12, year: 2026 });
    expect(d('semana que vem')).toEqual({ day: 14, month: 12, year: 2026 });
  });
  it('período do dia', () => {
    expect(t('às 3 da tarde')).toEqual({ hour: 15, minute: 0 });
    expect(t('8 da noite')).toEqual({ hour: 20, minute: 0 });
    expect(t('10 da manhã')).toEqual({ hour: 10, minute: 0 });
    expect(t('3 e meia da tarde')).toEqual({ hour: 15, minute: 30 });
  });
  it('meio dia', () => {
    expect(t('meio dia')).toEqual({ hour: 12, minute: 0 });
    expect(t('meio-dia e meia')).toEqual({ hour: 12, minute: 30 });
  });
  it('hora solta com "às/umas/depois das"', () => {
    expect(t('umas 10')).toEqual({ hour: 10, minute: 0 });
    expect(t('tem horário depois das 18?')).toEqual({ hour: 18, minute: 0 });
    expect(t('pode ser às 4?')).toEqual({ hour: 16, minute: 0 });
  });
  it('depois do almoço', () => {
    const r = extractDateAndTime('quinta depois do almoço');
    expect(r.time).toEqual({ hour: 13, minute: 0 });
    expect(r.date).toEqual({ day: 17, month: 12, year: 2026 });
  });
  it('formatos antigos continuam', () => {
    expect(t('9h30')).toEqual({ hour: 9, minute: 30 });
    expect(t('15h')).toEqual({ hour: 15, minute: 0 });
    expect(t('9 e meia')).toEqual({ hour: 9, minute: 30 });
    expect(d('dia 20')).toEqual({ day: 20, month: 12, year: 2026 });
  });
});
