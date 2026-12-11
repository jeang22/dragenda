import { describe, expect, it } from 'vitest';
import { toPublicProfessional } from './publicAgenda.professionals';

describe('profissional no site público', () => {
  it('não expõe comissão nem salário', () => {
    const p = toPublicProfessional({
      id: 'p1', name: 'Ana', specialty: 'Fineline', photoUrl: 'https://x/a.jpg', active: true,
      services: ['s1'], workingHours: [], timeOff: [], works: ['https://x/w.jpg'],
      contractType: 'commission', commissionPercent: 40, commissionFixedValue: 10, fixedSalaryMonthly: 3000,
    });
    expect(p).toEqual({
      id: 'p1', name: 'Ana', specialty: 'Fineline', photoUrl: 'https://x/a.jpg', active: true,
      services: ['s1'], workingHours: [], timeOff: [], works: ['https://x/w.jpg'],
    });
  });
});
