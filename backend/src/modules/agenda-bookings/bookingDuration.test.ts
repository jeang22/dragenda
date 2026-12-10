import { describe, expect, it } from 'vitest';
import { bookingDurationMinutes } from './agendaBookings.service.helpers';

const map = new Map([['a', 30]]);

describe('bookingDurationMinutes', () => {
  it('usa a duração gravada no agendamento (orçamento)', () => {
    expect(bookingDurationMinutes({ serviceKey: 'a', metadata: { durationMinutes: 150 } }, map)).toBe(150);
  });

  it('sem override usa a duração do serviço', () => {
    expect(bookingDurationMinutes({ serviceKey: 'a', metadata: null }, map)).toBe(30);
    expect(bookingDurationMinutes({ serviceKey: 'a' }, map)).toBe(30);
  });

  it('ignora override inválido ou absurdo', () => {
    expect(bookingDurationMinutes({ serviceKey: 'a', metadata: { durationMinutes: 'x' } }, map)).toBe(30);
    expect(bookingDurationMinutes({ serviceKey: 'a', metadata: { durationMinutes: 9999 } }, map)).toBe(30);
  });

  it('sem serviço nem override cai no fallback', () => {
    expect(bookingDurationMinutes({ serviceKey: null }, map, 45)).toBe(45);
  });
});
