import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadAiSettings = vi.fn(async (_: string): Promise<any> => ({ provider: 'groq', apiKeys: ['k'] }));
const callAiJson = vi.fn(async (_: any): Promise<any> => ({}));
vi.mock('../../services/ai/aiSettings', () => ({ loadAiSettings: (c: string) => loadAiSettings(c) }));
vi.mock('../../services/ai/aiClient', () => ({
  callAiJson: (p: any) => callAiJson(p),
  AiUnavailableError: class extends Error {},
}));
vi.mock('./agendaWhatsAppAgent.data', () => ({
  getAgendaServices: async () => [{ id: 's1', name: 'Corte masculino' }, { id: 's2', name: 'Corte + barba' }],
  getAgendaProfessionals: async () => [{ id: 'p1', name: 'Diego Tesoura' }],
}));

import { rewriteWithAi, toCanonicalText } from './agendaWhatsAppAgent.ai';

const ctx = { services: ['Corte masculino', 'Corte + barba'], professionals: ['Diego Tesoura'] };
const empty = { intent: 'other', service: null, professional: null, date: null, time: null } as const;

describe('toCanonicalText', () => {
  it('agendamento completo vira texto que as regras entendem', () => {
    expect(
      toCanonicalText({ intent: 'book', service: 'corte masculino', professional: 'Diego Tesoura', date: '2026-12-12', time: '15:00' }, ctx)
    ).toBe('Corte masculino Diego Tesoura 12/12/2026 15:00');
  });
  it('serviço e profissional fora da lista são ignorados', () => {
    expect(toCanonicalText({ ...empty, intent: 'book', service: 'Tatuagem', professional: 'Zé', time: '09:30' }, ctx)).toBe('09:30');
  });
  it('qualquer profissional', () => {
    expect(toCanonicalText({ ...empty, professional: 'any' }, ctx)).toBe('qualquer um');
  });
  it('intenções diretas', () => {
    expect(toCanonicalText({ ...empty, intent: 'yes' }, ctx)).toBe('sim');
    expect(toCanonicalText({ ...empty, intent: 'no' }, ctx)).toBe('não');
    expect(toCanonicalText({ ...empty, intent: 'cancel' }, ctx)).toBe('quero cancelar');
    expect(toCanonicalText({ ...empty, intent: 'reschedule' }, ctx)).toBe('quero remarcar');
    expect(toCanonicalText({ ...empty, intent: 'handoff' }, ctx)).toBe('quero falar com um atendente');
    expect(toCanonicalText({ ...empty, intent: 'services_list' }, ctx)).toBe('lista de serviços');
    expect(toCanonicalText({ ...empty, intent: 'price', service: 'Corte + barba' }, ctx)).toBe('quanto custa Corte + barba');
  });
  it('intenções mantêm data, hora, serviço e profissional', () => {
    expect(toCanonicalText({ intent: 'reschedule', service: null, professional: null, date: '2026-12-11', time: '15:00' }, ctx)).toBe('quero remarcar 11/12/2026 15:00');
    expect(toCanonicalText({ intent: 'price', service: 'Corte masculino', professional: 'Diego Tesoura', date: null, time: null }, ctx)).toBe('quanto custa Corte masculino Diego Tesoura');
  });
  it('nada extraído: null', () => {
    expect(toCanonicalText(empty, ctx)).toBe(null);
    expect(toCanonicalText({ ...empty, date: 'amanhã', time: '25:00' }, ctx)).toBe(null);
  });
});

describe('rewriteWithAi', () => {
  const base = { companyId: 'c1', text: 'dá pra sexta depois do trampo? corte', awaitingField: null, lastBotMessage: null };

  beforeEach(() => {
    callAiJson.mockReset();
    loadAiSettings.mockReset();
    loadAiSettings.mockResolvedValue({ provider: 'groq', apiKeys: ['k'] });
  });

  it('sem provedor: original, sem chamar IA', async () => {
    loadAiSettings.mockResolvedValue({ provider: 'none', apiKeys: [] });
    expect(await rewriteWithAi(base)).toBe(base.text);
    expect(callAiJson).not.toHaveBeenCalled();
  });
  it('passo de senha/nome: original, sem chamar IA', async () => {
    for (const awaitingField of ['password', 'name', 'confirm_name', 'multi_service_attendee_names'] as const) {
      expect(await rewriteWithAi({ ...base, awaitingField })).toBe(base.text);
    }
    expect(callAiJson).not.toHaveBeenCalled();
  });
  it('sim/não/número: regras resolvem, sem chamar IA', async () => {
    for (const text of ['sim', 'não', '2']) expect(await rewriteWithAi({ ...base, text })).toBe(text);
    expect(callAiJson).not.toHaveBeenCalled();
  });
  it('confirmação curta sem informação: sem chamar IA', async () => {
    for (const text of ['isso mesmo, pode marcar', 'pode ser', 'não, obrigado']) expect(await rewriteWithAi({ ...base, text })).toBe(text);
    expect(callAiJson).not.toHaveBeenCalled();
  });
  it('"pode ser" seguido de horário por extenso: chama a IA', async () => {
    callAiJson.mockResolvedValue({ ...empty, intent: 'book', time: '15:30' });
    expect(await rewriteWithAi({ ...base, text: 'pode ser umas três e meia da tarde' })).toBe('15:30');
  });
  it('erro da IA: original', async () => {
    callAiJson.mockRejectedValue(new Error('429'));
    expect(await rewriteWithAi(base)).toBe(base.text);
  });
  it('sucesso: texto canônico; prompt leva serviços e profissionais', async () => {
    callAiJson.mockResolvedValue({ intent: 'book', service: 'Corte masculino', professional: null, date: '2026-12-11', time: '18:00' });
    expect(await rewriteWithAi(base)).toBe('Corte masculino 11/12/2026 18:00');
    const sent = callAiJson.mock.calls[0][0];
    expect(sent.system).toContain('Corte masculino');
    expect(sent.system).toContain('Diego Tesoura');
  });
  it('IA não extraiu nada: original', async () => {
    callAiJson.mockResolvedValue(empty);
    expect(await rewriteWithAi(base)).toBe(base.text);
  });

  it('nomes do cliente saem da última mensagem do bot antes de ir para a IA', async () => {
    callAiJson.mockResolvedValue({ intent: 'yes', service: null, professional: null, date: null, time: null });
    await rewriteWithAi({ ...base, text: 'pode crer', lastBotMessage: 'Confirma (1) Corte • Maria Silva?', redactNames: ['Maria Silva'] });
    expect(callAiJson.mock.calls[0][0].system).not.toContain('Maria');
  });
});
