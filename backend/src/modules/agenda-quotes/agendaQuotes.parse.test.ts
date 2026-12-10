import { describe, expect, it } from 'vitest';
import { parseBodyPart, parseQuoteKind, parseQuoteReply, parseSizeCm, isRefsDone } from './agendaQuotes.parse';

describe('parse da triagem', () => {
  it('tamanho em cm', () => {
    expect(parseSizeCm('uns 12cm')).toBe(12);
    expect(parseSizeCm('12 centímetros')).toBe(12);
    expect(parseSizeCm('rosa de 7,5 cm no braço')).toBe(8);
    expect(parseSizeCm('grande')).toBeNull();
    expect(parseSizeCm('dia 15/12')).toBeNull();
  });

  it('local do corpo com lado', () => {
    expect(parseBodyPart('antebraço interno esquerdo')).toBe('antebraço interno esquerdo');
    expect(parseBodyPart('nas costas')).toBe('costas');
    expect(parseBodyPart('quero uma rosa')).toBeNull();
  });

  it('flash ou personalizada', () => {
    expect(parseQuoteKind('2')).toBe('custom');
    expect(parseQuoteKind('personalizada')).toBe('custom');
    expect(parseQuoteKind('1')).toBe('flash');
    expect(parseQuoteKind('quero um flash do catálogo')).toBe('flash');
    expect(parseQuoteKind('oi')).toBeNull();
  });

  it('resposta ao orçamento', () => {
    expect(parseQuoteReply('1')).toBe('accept');
    expect(parseQuoteReply('fechado, bora')).toBe('accept');
    expect(parseQuoteReply('tá caro')).toBe('negotiate');
    expect(parseQuoteReply('2')).toBe('negotiate');
    expect(parseQuoteReply('não quero mais')).toBe('decline');
    expect(parseQuoteReply('3')).toBe('decline');
    expect(parseQuoteReply('hmm')).toBeNull();
  });

  it('resposta ambígua não encerra o orçamento', () => {
    expect(parseQuoteReply('Quero agendar, mas não vou poder essa semana')).not.toBe('decline');
    expect(parseQuoteReply('não quero pagar tudo de uma vez')).not.toBe('decline');
    expect(parseQuoteReply('pode ser outra hora?')).toBeNull();
    expect(parseQuoteReply('fechado! qual o valor do sinal?')).toBe('accept');
    expect(parseQuoteReply('ok, vou pensar')).toBeNull();
    expect(parseQuoteReply('desisti, obrigado')).toBe('decline');
  });

  it('"não sei se essa serve" não encerra as referências', () => {
    expect(isRefsDone('não sei se essa serve')).toBe(false);
    expect(isRefsDone('não')).toBe(true);
  });

  it('fim das referências', () => {
    expect(isRefsDone('pronto')).toBe(true);
    expect(isRefsDone('não tenho')).toBe(true);
    expect(isRefsDone('olha essa')).toBe(false);
  });
});
