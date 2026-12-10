import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../infra/prisma', () => ({ prisma: {} }));
vi.mock('../../services/email.service', () => ({ default: {} }));

const saved: any = { provider: 'groq', apiKeys: ['gsk_secret1234'] };
const saveAiSettings = vi.fn(async (_c: string, input: any): Promise<any> => input);
const testAiKeys = vi.fn(async (_p: string, keys: string[]) => keys.map(() => ({ ok: true })));
vi.mock('../../services/ai/aiSettings', async (orig) => ({
  ...(await orig<any>()),
  loadAiSettings: vi.fn(async () => saved),
  saveAiSettings: (c: string, i: any) => saveAiSettings(c, i),
}));
vi.mock('../agenda-whatsapp-mode/agendaWhatsAppMode.service', () => ({ getAgendaWhatsAppMode: async () => 'bot' }));
vi.mock('../../services/ai/aiClient', () => ({
  getAiStatus: () => ({ lastError: null, lastErrorAt: null, pausedKeys: 0 }),
  testAiKeys: (p: string, k: string[]) => testAiKeys(p, k),
}));

let managed = { included: false, monthlyLimit: 3000, used: 0 };
vi.mock('../../services/ai/platformAi', () => ({
  getManagedAi: async () => managed,
  loadPlatformAi: async () => ({ provider: 'groq', apiKeys: ['gsk_plataforma'], addonPrice: 19.9 }),
}));

import { getAiHandler, putAiHandler, testAiHandler } from './aiSettings.routes';

function run(handler: any, { role = 'company_admin', body = {} }: { role?: string; body?: any } = {}) {
  const req: any = { user: { role, companyId: 'c1' }, body, query: {}, headers: {} };
  const res: any = { statusCode: 200, body: null };
  res.status = (s: number) => ((res.statusCode = s), res);
  res.json = (b: any) => ((res.body = b), res);
  return Promise.resolve(handler(req, res, (e: any) => { throw e; })).then(() => res);
}

beforeEach(() => {
  saveAiSettings.mockClear();
  testAiKeys.mockClear();
});

describe('/api/company/ai', () => {
  it('GET nunca devolve a chave aberta', async () => {
    const res = await run(getAiHandler);
    expect(JSON.stringify(res.body)).not.toContain('gsk_secret');
    expect(res.body).toMatchObject({ provider: 'groq', apiKeys: ['••••1234'] });
  });

  it('PUT de operador é negado', async () => {
    const res = await run(putAiHandler, { role: 'company_operator', body: { provider: 'groq', apiKeys: ['x'] } });
    expect(res.statusCode).toBe(403);
    expect(saveAiSettings).not.toHaveBeenCalled();
  });

  it('PUT com provedor e sem chave: 400', async () => {
    const res = await run(putAiHandler, { body: { provider: 'gemini', apiKeys: [] } });
    expect(res.statusCode).toBe(400);
  });

  it('PUT ok devolve mascarado', async () => {
    const res = await run(putAiHandler, { body: { provider: 'gemini', apiKeys: ['AIza_new9999'] } });
    expect(res.statusCode).toBe(200);
    expect(res.body.apiKeys).toEqual(['••••9999']);
  });

  it('POST test resolve máscara para a chave salva', async () => {
    const res = await run(testAiHandler, { body: { provider: 'groq', apiKeys: ['••••1234', 'gsk_novo5678'] } });
    expect(testAiKeys).toHaveBeenCalledWith('groq', ['gsk_secret1234', 'gsk_novo5678']);
    expect(res.body.results).toEqual([
      { key: '••••1234', ok: true },
      { key: '••••5678', ok: true },
    ]);
  });

  it('PUT cujas máscaras não casam com nada: 400 (não salva provedor sem chave)', async () => {
    saveAiSettings.mockResolvedValueOnce({ provider: 'groq', apiKeys: [] });
    const res = await run(putAiHandler, { body: { provider: 'groq', apiKeys: ['••••zzzz'] } });
    expect(res.statusCode).toBe(400);
  });

  it('GET informa o modo do WhatsApp (IA só age no modo agente)', async () => {
    const res = await run(getAiHandler);
    expect(res.body.whatsappMode).toBe('bot');
  });
});

describe('IA do Studio Time na tela da empresa', () => {
  it('plano sem IA não pode escolher a da plataforma, e a chave nossa nunca aparece', async () => {
    managed = { included: false, monthlyLimit: 3000, used: 0 };
    const put = await run(putAiHandler, { body: { provider: 'platform', apiKeys: [] } });
    expect(put.statusCode).toBe(400);
    expect(saveAiSettings).not.toHaveBeenCalled();
    const get = await run(getAiHandler);
    expect(get.body.platform).toMatchObject({ included: false, ready: true, addonPrice: 19.9 });
    expect(JSON.stringify(get.body)).not.toContain('plataforma');
  });
  it('plano com IA pode escolher sem informar chave', async () => {
    managed = { included: true, monthlyLimit: 3000, used: 5 };
    const put = await run(putAiHandler, { body: { provider: 'platform', apiKeys: [] } });
    expect(put.statusCode).toBe(200);
    expect(saveAiSettings).toHaveBeenCalledWith('c1', { provider: 'platform', apiKeys: [] });
  });
});
