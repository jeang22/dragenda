import { describe, expect, it } from 'vitest';
import { resolvePriceMode, stageFromEvents } from './kanbanStage';

const d = (day: number) => new Date(Date.UTC(2026, 11, day, 12));

describe('resolvePriceMode', () => {
  it('usa o padrão do segmento e ignora valor inválido', () => {
    expect(resolvePriceMode('tatuagem', null)).toBe('misto');
    expect(resolvePriceMode('studio', null)).toBe('fixo');
    expect(resolvePriceMode('studio', { mode: 'orcamento' })).toBe('orcamento');
    expect(resolvePriceMode('tatuagem', { mode: 'xx' })).toBe('misto');
  });
  it('barbearia é sempre fixo', () => {
    expect(resolvePriceMode('barbearia', { mode: 'misto' })).toBe('fixo');
  });
});

describe('stageFromEvents', () => {
  const base = { stage: 'novo', stageChangedAt: d(5), now: d(10), bookings: [], closedAt: [] };

  it('agendamento novo leva a agendado', () => {
    expect(stageFromEvents({ ...base, bookings: [{ createdAt: d(6), startsAt: d(12) }] })).toEqual({ stage: 'agendado', at: d(6) });
  });
  it('agendamento anterior à última mudança não move', () => {
    expect(stageFromEvents({ ...base, stage: 'negociando', bookings: [{ createdAt: d(4), startsAt: d(12) }] })).toBeNull();
  });
  it('aguardando sinal aceita agendamento futuro já existente (pagou depois)', () => {
    expect(stageFromEvents({ ...base, stage: 'aguardando_sinal', bookings: [{ createdAt: d(4), startsAt: d(12) }] })?.stage).toBe('agendado');
  });
  it('atendimento fechado depois do agendamento leva a concluído', () => {
    expect(stageFromEvents({ ...base, bookings: [{ createdAt: d(6), startsAt: d(7) }], closedAt: [d(7)] })).toEqual({ stage: 'concluido', at: d(7) });
  });
});
