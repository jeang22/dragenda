import { describe, expect, it } from 'vitest';
import { findMatchInList } from './agendaWhatsAppAgent.matching';

const services = [
  { id: 'combo', name: 'Corte + barba' },
  { id: 'corte', name: 'Corte masculino' },
  { id: 'barba', name: 'Barba' },
];

describe('findMatchInList', () => {
  it('empate (ambíguo) não escolhe nada', () => {
    expect(findMatchInList('quero marcar corte', services)).toBe(null);
  });
  it('nome completo ou melhor pontuação escolhe', () => {
    expect(findMatchInList('corte masculino', services)?.id).toBe('corte');
    expect(findMatchInList('corte e barba', services)?.id).toBe('combo');
    expect(findMatchInList('só a barba', services)?.id).toBe('barba');
  });
});
