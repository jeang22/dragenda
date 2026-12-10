import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const post = vi.fn();
vi.mock('axios', () => ({ default: { post: (...a: any[]) => post(...a) } }));
vi.mock('../../infra/observability', () => ({ recordAiUsage: vi.fn() }));

import { AiUnavailableError, buildAttemptOrder, callAiJson, getAiStatus, resetAiRouter, AI_MODELS } from './aiClient';

const schema = z.object({ ok: z.boolean() });
const okResp = { data: { choices: [{ message: { content: '{"ok":true}' } }], usage: {} } };
const httpErr = (status: number, headers: Record<string, string> = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status, headers } });

const groq = AI_MODELS.groq;
const call = (companyId = 'c1', apiKeys = ['k0', 'k1']) =>
  callAiJson({ companyId, provider: 'groq', apiKeys, system: 's', user: 'u', schema });

// Registra qual (modelo, chave) cada tentativa usou.
const attempts = () => post.mock.calls.map((c) => `${c[1].model}|${c[2].headers.Authorization.slice(7)}`);

beforeEach(() => {
  post.mockReset();
  resetAiRouter();
});

describe('router de chaves', () => {
  it('sem erro: sempre melhor modelo + primeira chave', async () => {
    post.mockResolvedValue(okResp);
    await call();
    await call();
    expect(attempts()).toEqual([`${groq[0]}|k0`, `${groq[0]}|k0`]);
  });

  it('429 na chave 0: continua no melhor modelo com a chave 1, e fica nela', async () => {
    post.mockRejectedValueOnce(httpErr(429)).mockResolvedValue(okResp);
    await call();
    await call();
    expect(attempts()).toEqual([`${groq[0]}|k0`, `${groq[0]}|k1`, `${groq[0]}|k1`]);
  });

  it('todas as chaves do melhor modelo em 429: vai para o 2º modelo começando na chave 0', async () => {
    post.mockRejectedValueOnce(httpErr(429)).mockRejectedValueOnce(httpErr(429)).mockResolvedValue(okResp);
    await call();
    expect(attempts()).toEqual([`${groq[0]}|k0`, `${groq[0]}|k1`, `${groq[1]}|k0`]);
  });

  it('retry-after define a pausa do par', () => {
    // pausa curta: depois de 2 s o par volta à ordem
    return (async () => {
      post.mockRejectedValueOnce(httpErr(429, { 'retry-after': '2' })).mockResolvedValue(okResp);
      await call();
      const now = Date.now();
      expect(buildAttemptOrder('c1', 'groq', ['k0', 'k1'], now)[0]).toEqual({ model: groq[0], keyIndex: 1 });
      expect(buildAttemptOrder('c1', 'groq', ['k0', 'k1'], now + 3000)[0]).toEqual({ model: groq[0], keyIndex: 0 });
    })();
  });

  it('401: chave fora em todos os modelos; status mostra o erro', async () => {
    post.mockRejectedValueOnce(httpErr(401)).mockResolvedValue(okResp);
    await call();
    const order = buildAttemptOrder('c1', 'groq', ['k0', 'k1'], Date.now());
    expect(order.every((a) => a.keyIndex === 1)).toBe(true);
    expect(getAiStatus('c1')).toMatchObject({ pausedKeys: 1 });
    expect(getAiStatus('c1').lastError).toMatch(/401/);
  });

  it('404: modelo pulado para todas as chaves', async () => {
    post.mockRejectedValueOnce(httpErr(404)).mockResolvedValue(okResp);
    await call();
    expect(attempts()).toEqual([`${groq[0]}|k0`, `${groq[1]}|k0`]);
    expect(buildAttemptOrder('c1', 'groq', ['k0', 'k1'], Date.now()).some((a) => a.model === groq[0])).toBe(false);
  });

  it('tudo em pausa: AiUnavailableError sem chamar a API', async () => {
    post.mockRejectedValue(httpErr(401));
    await expect(call()).rejects.toThrow();
    post.mockReset();
    await expect(call()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(post).not.toHaveBeenCalled();
  });

  it('JSON fora do schema: tenta o próximo par sem pausar', async () => {
    post.mockResolvedValueOnce({ data: { choices: [{ message: { content: '{"x":1}' } }] } }).mockResolvedValue(okResp);
    await expect(call()).resolves.toEqual({ ok: true });
    expect(attempts()).toEqual([`${groq[0]}|k0`, `${groq[0]}|k1`]);
    expect(buildAttemptOrder('c1', 'groq', ['k0', 'k1'], Date.now())[0]).toEqual({ model: groq[0], keyIndex: 0 });
  });

  it('empresas não compartilham pausas', async () => {
    post.mockRejectedValueOnce(httpErr(429)).mockResolvedValue(okResp);
    await call('c1');
    expect(buildAttemptOrder('c2', 'groq', ['k0', 'k1'], Date.now())[0]).toEqual({ model: groq[0], keyIndex: 0 });
  });

  it('Gemini usa URL e modelo do Gemini', async () => {
    post.mockResolvedValue(okResp);
    await callAiJson({ companyId: 'c1', provider: 'gemini', apiKeys: ['g0'], system: 's', user: 'u', schema });
    expect(post.mock.calls[0][0]).toBe('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
    expect(post.mock.calls[0][1].model).toBe('gemini-3.8-flash');
  });

  it('Gemini 400 API_KEY_INVALID conta como chave inválida', async () => {
    post.mockRejectedValueOnce(Object.assign(new Error('400'), { response: { status: 400, headers: {}, data: [{ error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }] } }))
      .mockResolvedValue(okResp);
    await callAiJson({ companyId: 'c1', provider: 'gemini', apiKeys: ['g0', 'g1'], system: 's', user: 'u', schema });
    expect(getAiStatus('c1').pausedKeys).toBe(1);
  });

  it('prazo total: para de tentar quando o tempo acaba', async () => {
    vi.useFakeTimers();
    try {
      post.mockImplementation(async () => {
        vi.advanceTimersByTime(5000);
        throw Object.assign(new Error('timeout'), { code: 'ECONNABORTED' });
      });
      await expect(callAiJson({ companyId: 'c1', provider: 'groq', apiKeys: ['k0', 'k1'], system: 's', user: 'u', schema, timeoutMs: 8000 })).rejects.toThrow();
      expect(post).toHaveBeenCalledTimes(2);
      // timeout de cada tentativa nunca passa do que sobra do prazo
      expect(post.mock.calls[1][2].timeout).toBeLessThanOrEqual(3000);
    } finally {
      vi.useRealTimers();
    }
  });
});
