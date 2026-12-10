import { describe, expect, it } from 'vitest';
import { couponAppliesToSegment, planSegmentsFor, PLAN_SEGMENTS } from './segment';

describe('planos por tipo', () => {
  it('empresa vê os do seu tipo e os de todos', () => {
    expect(planSegmentsFor('tatuagem')).toEqual(['tatuagem', 'todos']);
    expect(planSegmentsFor(' Barbearia ')).toEqual(['barbearia', 'todos']);
  });
  it('tipo desconhecido só vê os de todos', () => {
    expect(planSegmentsFor('xyz')).toEqual(['todos']);
    expect(planSegmentsFor(null)).toEqual(['todos']);
  });
  it('cupom sem tipo vale para todos; com tipo, só para ele', () => {
    expect(couponAppliesToSegment(null, 'studio')).toBe(true);
    expect(couponAppliesToSegment('todos', 'studio')).toBe(true);
    expect(couponAppliesToSegment('barbearia', 'studio')).toBe(false);
    expect(couponAppliesToSegment('studio', 'studio')).toBe(true);
  });
  it('lista de tipos', () => {
    expect(PLAN_SEGMENTS).toEqual(['barbearia', 'studio', 'tatuagem', 'agenda', 'todos']);
  });
});
