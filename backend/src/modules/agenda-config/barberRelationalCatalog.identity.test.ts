import { describe, expect, it, vi } from 'vitest';

vi.mock('../../infra/prisma', () => ({ prisma: {} }));

import { normalizeProfessional, normalizeService, professionalToApi, serviceToApi } from './barberRelationalCatalog.service.replaceStockMovements';

describe('serviço sob orçamento', () => {
  it('guarda e devolve quoteOnly', () => {
    const s = normalizeService({ id: 's1', name: 'Tattoo', quoteOnly: true })!;
    expect(serviceToApi({ ...s, legacyId: s.id }).quoteOnly).toBe(true);
  });
  it('sem a marca é preço fixo', () => {
    const s = normalizeService({ id: 's1', name: 'Corte' })!;
    expect(serviceToApi({ ...s, legacyId: s.id }).quoteOnly).toBe(false);
  });
});

describe('trabalhos do profissional', () => {
  it('guarda só URLs http(s), no máximo 12', () => {
    const works = ['javascript:alert(1)', '', ...Array.from({ length: 14 }, (_, i) => `https://cdn.x/${i}.jpg`)];
    const p = normalizeProfessional({ id: 'p1', name: 'Ana', works })!;
    const api = professionalToApi({ ...p, legacyId: p.id, schedules: [] });
    expect(api.works).toHaveLength(12);
    expect(api.works[0]).toBe('https://cdn.x/0.jpg');
  });
  it('sem trabalhos devolve lista vazia', () => {
    const p = normalizeProfessional({ id: 'p1', name: 'Ana' })!;
    expect(professionalToApi({ ...p, legacyId: p.id, schedules: [] }).works).toEqual([]);
  });
  it('aceita o caminho relativo que o upload devolve, recusa //', () => {
    const p = normalizeProfessional({ id: 'p1', name: 'Ana', works: ['/api/public/media/c1/agenda/a.png', '//evil.com/x.png'] })!;
    expect(professionalToApi({ ...p, legacyId: p.id, schedules: [] }).works).toEqual(['/api/public/media/c1/agenda/a.png']);
  });
});
