import { describe, expect, it } from 'vitest';
import { addDaysToKey, buildReturnProfiles, computeReturnInterval, diffDayKeys } from './returnInterval';

describe('chaves de dia', () => {
  it('soma dias atravessando o ano', () => expect(addDaysToKey('2026-12-30', 5)).toBe('2027-01-04'));
  it('diferença em dias', () => expect(diffDayKeys('2027-01-04', '2026-12-30')).toBe(5));
});

describe('computeReturnInterval', () => {
  it('mediana de dois intervalos é a média arredondada', () =>
    expect(computeReturnInterval(['2026-01-01', '2026-01-15', '2026-02-05'], 30)).toEqual({ days: 18, fromHistory: true }));

  it('mediana ímpar', () =>
    expect(computeReturnInterval(['2026-01-01', '2026-01-11', '2026-01-31', '2026-03-02'], 30)).toEqual({ days: 20, fromHistory: true }));

  it('ordena a entrada', () =>
    expect(computeReturnInterval(['2026-02-05', '2026-01-01', '2026-01-15'], 30).days).toBe(18));

  it('usa só as últimas 6 visitas', () => {
    const visits = ['2025-01-01', '2025-03-22', '2025-06-10', '2025-06-24', '2025-07-08', '2025-07-22', '2025-08-05', '2025-08-19'];
    expect(computeReturnInterval(visits, 30)).toEqual({ days: 14, fromHistory: true });
  });

  it('menos de 3 visitas usa o fixo', () =>
    expect(computeReturnInterval(['2026-01-01', '2026-01-15'], 30)).toEqual({ days: 30, fromHistory: false }));

  it('duas visitas no mesmo dia contam como uma', () =>
    expect(computeReturnInterval(['2026-01-01', '2026-01-15', '2026-01-15'], 30)).toEqual({ days: 30, fromHistory: false }));

  it('mínimo de 7 dias', () => expect(computeReturnInterval(['2026-01-01', '2026-01-03', '2026-01-05'], 30).days).toBe(7));

  it('máximo de 90 dias', () => expect(computeReturnInterval(['2025-01-01', '2025-07-20', '2026-02-05'], 30).days).toBe(90));
});

describe('buildReturnProfiles', () => {
  const rows = [
    { phone: '11999990001', dayKey: '2026-01-01', name: 'Ana Antiga', serviceKey: 'barba' },
    { phone: '11999990001', dayKey: '2026-01-15', name: 'Ana', serviceKey: 'barba' },
    { phone: '11999990001', dayKey: '2026-01-29', name: 'Ana Souza', serviceKey: 'corte' },
    { phone: '11999990002', dayKey: '2026-01-20', name: 'Bruno', serviceKey: 'corte' },
  ];
  const byPhone = Object.fromEntries(buildReturnProfiles(rows, 30).map((p) => [p.phone, p]));

  it('cliente com histórico: intervalo, última visita e data prevista', () =>
    expect(byPhone['11999990001']).toEqual({
      phone: '11999990001',
      name: 'Ana Souza',
      lastVisitKey: '2026-01-29',
      lastServiceKey: 'corte',
      intervalDays: 14,
      fromHistory: true,
      dueKey: '2026-02-12',
    }));

  it('cliente sem histórico usa o fixo', () =>
    expect(byPhone['11999990002']).toMatchObject({ intervalDays: 30, fromHistory: false, dueKey: '2026-02-19' }));
});
