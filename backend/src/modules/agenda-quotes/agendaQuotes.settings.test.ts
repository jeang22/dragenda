import { describe, expect, it } from 'vitest';
import { normalizeDepositSettings, suggestDepositCents } from './agendaQuotes.settings';

describe('configuração do sinal', () => {
  it('padrão é sem sinal', () => {
    expect(normalizeDepositSettings(null)).toEqual({ enabled: false, valueType: 'fixed', value: 0, mode: 'manual', pixKey: '' });
  });

  it('limita percentual a 100 e valor a não-negativo', () => {
    expect(normalizeDepositSettings({ enabled: true, valueType: 'percent', value: 250 }).value).toBe(100);
    expect(normalizeDepositSettings({ enabled: true, valueType: 'fixed', value: -5 }).value).toBe(0);
    expect(normalizeDepositSettings({ enabled: true, mode: 'auto' }).mode).toBe('auto');
    expect(normalizeDepositSettings({ enabled: true, mode: 'x' }).mode).toBe('manual');
  });

  it('sugere o sinal em centavos', () => {
    expect(suggestDepositCents({ enabled: true, valueType: 'percent', value: 20, mode: 'manual', pixKey: '' }, 45000)).toBe(9000);
    expect(suggestDepositCents({ enabled: true, valueType: 'fixed', value: 100, mode: 'manual', pixKey: '' }, 45000)).toBe(10000);
    expect(suggestDepositCents({ enabled: false, valueType: 'fixed', value: 100, mode: 'manual', pixKey: '' }, 45000)).toBe(0);
    expect(suggestDepositCents({ enabled: true, valueType: 'percent', value: 33, mode: 'manual', pixKey: '' }, 10001)).toBe(3300);
  });
});
