import { describe, expect, it } from 'vitest';
import { OPEN_STATUSES, canResendQuote, stageForQuoteStatus } from './agendaQuotes.status';

describe('agendaQuotes.status', () => {
  it('só deixa reenviar orçamento antes do cliente escolher horário', () => {
    expect(canResendQuote('aguardando_orcamento')).toBe(true);
    expect(canResendQuote('enviado')).toBe(true);
    expect(canResendQuote('negociando')).toBe(true);
    expect(canResendQuote('aceito')).toBe(true);
    expect(canResendQuote('aguardando_sinal')).toBe(false);
    expect(canResendQuote('agendado')).toBe(false);
  });

  it('mapeia status do orçamento para a etapa do quadro', () => {
    expect(stageForQuoteStatus('coletando')).toBe('coletando_dados');
    expect(stageForQuoteStatus('enviado')).toBe('orcamento_enviado');
    expect(stageForQuoteStatus('aguardando_sinal')).toBe('aguardando_sinal');
    expect(stageForQuoteStatus('recusado')).toBe('perdido');
    expect(stageForQuoteStatus('cancelado')).toBe('perdido');
  });

  it('orçamento fechado não conta como aberto', () => {
    expect(OPEN_STATUSES).not.toContain('agendado');
    expect(OPEN_STATUSES).not.toContain('recusado');
    expect(OPEN_STATUSES).toContain('coletando');
  });
});
