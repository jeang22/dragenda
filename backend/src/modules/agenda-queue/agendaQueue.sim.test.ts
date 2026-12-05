import { describe, expect, it } from 'vitest';
import { simulateQueue } from './agendaQueue.sim';

const t = (id: string, professionalKey: string | null, durationMin = 30) => ({ id, professionalKey, durationMin });

describe('simulateQueue', () => {
  it('"geral" vai para quem ficar livre primeiro', () => {
    const r = simulateQueue([{ key: 'A', freeAtMin: 20 }, { key: 'B', freeAtMin: 5 }], [t('1', null)]);
    expect(r.get('1')).toEqual({ professionalKey: 'B', waitMin: 5, ahead: 0 });
  });

  it('quem escolheu um profissional espera a fila dele, mesmo com outro livre', () => {
    const r = simulateQueue([{ key: 'A', freeAtMin: 0 }, { key: 'B', freeAtMin: 0 }], [t('1', 'A'), t('2', 'A')]);
    expect(r.get('1')!.waitMin).toBe(0);
    expect(r.get('2')).toEqual({ professionalKey: 'A', waitMin: 30, ahead: 1 });
  });

  it('"geral" aproveita o profissional livre e não espera atrás da fila de outro', () => {
    const r = simulateQueue([{ key: 'A', freeAtMin: 0 }, { key: 'B', freeAtMin: 0 }], [t('1', 'A', 40), t('2', 'A', 40), t('3', null)]);
    expect(r.get('3')).toEqual({ professionalKey: 'B', waitMin: 0, ahead: 0 });
  });

  it('sem profissional elegível não há previsão', () => {
    expect(simulateQueue([{ key: 'A', freeAtMin: 0 }], [t('1', 'B')]).has('1')).toBe(false);
  });

  it('respeita a ordem da fila', () => {
    const r = simulateQueue([{ key: 'A', freeAtMin: 0 }], [t('1', null, 20), t('2', null, 20), t('3', null, 20)]);
    expect([1, 2, 3].map((i) => r.get(String(i))!.waitMin)).toEqual([0, 20, 40]);
  });
});
