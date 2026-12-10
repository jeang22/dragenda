import axios from 'axios';
import { z } from 'zod';

import { recordAiUsage } from '../../infra/observability';

export type AiProvider = 'none' | 'groq' | 'gemini';
type RealProvider = Exclude<AiProvider, 'none'>;

const ENDPOINTS: Record<RealProvider, string> = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
};

/** Do melhor para o pior. Llama no Groq virou Enterprise; estes têm plano grátis. */
export const AI_MODELS: Record<RealProvider, string[]> = {
  groq: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
  gemini: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
};

const RATE_LIMIT_PAUSE_MS = 60_000;
const BAD_KEY_PAUSE_MS = 60 * 60_000;
const MISSING_MODEL_PAUSE_MS = 24 * 60 * 60_000;

export class AiUnavailableError extends Error {
  constructor() {
    super('IA indisponível: nenhuma chave/modelo utilizável agora.');
  }
}

// Estado do router em memória, por empresa. Some no restart (aceitável: só pausas).
type RouterState = {
  pairs: Map<string, number>; // `${key}|${model}` -> pausado até
  keys: Map<string, number>; // chave inválida -> pausada até (todos os modelos)
  models: Map<string, number>; // modelo inexistente -> pausado até (todas as chaves)
  lastError: string | null;
  lastErrorAt: string | null;
};
const routers = new Map<string, RouterState>();

function routerOf(companyId: string): RouterState {
  let r = routers.get(companyId);
  if (!r) {
    r = { pairs: new Map(), keys: new Map(), models: new Map(), lastError: null, lastErrorAt: null };
    routers.set(companyId, r);
  }
  return r;
}

export function resetAiRouter() {
  routers.clear();
}

const isPaused = (m: Map<string, number>, id: string, now: number) => (m.get(id) ?? 0) > now;

/** Melhor modelo com chave 1, 2, ...; acabou o modelo em todas as chaves, vai para o próximo. Sem os pares em pausa. */
export function buildAttemptOrder(companyId: string, provider: RealProvider, keys: string[], now: number) {
  const r = routerOf(companyId);
  const order: Array<{ model: string; keyIndex: number }> = [];
  for (const model of AI_MODELS[provider]) {
    if (isPaused(r.models, model, now)) continue;
    keys.forEach((key, keyIndex) => {
      if (isPaused(r.keys, key, now) || isPaused(r.pairs, `${key}|${model}`, now)) return;
      order.push({ model, keyIndex });
    });
  }
  return order;
}

export function getAiStatus(companyId: string) {
  const r = routerOf(companyId);
  const now = Date.now();
  const pausedKeys = [...r.keys.values()].filter((until) => until > now).length;
  return { lastError: r.lastError, lastErrorAt: r.lastErrorAt, pausedKeys };
}

function extractJson(raw: string): unknown {
  const text = String(raw || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const body = fenced?.[1]?.trim() || text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function postChat(provider: RealProvider, apiKey: string, model: string, system: string, user: unknown, timeoutMs: number) {
  const response = await axios.post(
    ENDPOINTS[provider],
    {
      model,
      temperature: 0,
      max_tokens: 1000,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: typeof user === 'string' ? user : JSON.stringify(user) },
      ],
    },
    {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      timeout: timeoutMs,
    }
  );
  return {
    content: String(response.data?.choices?.[0]?.message?.content || ''),
    usage: response.data?.usage || {},
  };
}

// Gemini responde 400 (API_KEY_INVALID) para chave errada, não 401.
function isInvalidKey400(err: any): boolean {
  if (Number(err?.response?.status) !== 400) return false;
  return /api[_ ]key[_ ](not[_ ]valid|invalid)/i.test(JSON.stringify(err?.response?.data ?? ''));
}

function describeError(err: any): string {
  const status = Number(err?.response?.status || 0);
  if (status === 401 || status === 403 || isInvalidKey400(err)) return `chave inválida (${status})`;
  if (status === 429) return 'limite atingido (429)';
  if (status === 404) return 'modelo indisponível (404)';
  if (status) return `erro ${status}`;
  return String(err?.message || err || 'erro desconhecido');
}

export async function callAiJson<T>(params: {
  companyId: string;
  provider: RealProvider;
  apiKeys: string[];
  system: string;
  user: unknown;
  schema: z.ZodType<T>;
  timeoutMs?: number;
}): Promise<T> {
  const { companyId, provider, apiKeys, schema } = params;
  const r = routerOf(companyId);
  const order = buildAttemptOrder(companyId, provider, apiKeys, Date.now());
  if (!order.length) throw new AiUnavailableError();

  // Prazo total da chamada (não por tentativa): cliente nunca espera mais que isso pela IA.
  const deadline = Date.now() + (params.timeoutMs ?? 6000);
  let lastErr: unknown = null;
  for (const { model, keyIndex } of order) {
    const key = apiKeys[keyIndex];
    const now = Date.now();
    const remaining = deadline - now;
    if (remaining < 500) break;
    // Uma falha anterior nesta chamada pode ter pausado a chave/modelo.
    if (isPaused(r.keys, key, now) || isPaused(r.models, model, now)) continue;

    const startedAt = now;
    try {
      const { content, usage } = await postChat(provider, key, model, params.system, params.user, remaining);
      const parsed = schema.safeParse(extractJson(content));
      if (!parsed.success) throw new Error(`JSON fora do formato (${model})`);
      recordAiUsage({
        companyId,
        provider,
        operation: 'ai_json',
        status: 'success',
        inputUnits: Number(usage.prompt_tokens) || undefined,
        outputUnits: Number(usage.completion_tokens) || undefined,
        durationMs: Date.now() - startedAt,
      });
      return parsed.data;
    } catch (err: any) {
      recordAiUsage({ companyId, provider, operation: 'ai_json', status: 'error', durationMs: Date.now() - startedAt });
      lastErr = err;
      r.lastError = `${model} / chave ${keyIndex + 1}: ${describeError(err)}`;
      r.lastErrorAt = new Date().toISOString();

      const status = Number(err?.response?.status || 0);
      if (status === 429) {
        const retryAfterS = Number(err?.response?.headers?.['retry-after']);
        const pauseMs = Number.isFinite(retryAfterS) && retryAfterS > 0 ? retryAfterS * 1000 : RATE_LIMIT_PAUSE_MS;
        r.pairs.set(`${key}|${model}`, Date.now() + pauseMs);
      } else if (status === 401 || status === 403 || isInvalidKey400(err)) {
        r.keys.set(key, Date.now() + BAD_KEY_PAUSE_MS);
      } else if (status === 404) {
        r.models.set(model, Date.now() + MISSING_MODEL_PAUSE_MS);
      }
      // Demais erros (rede, 5xx, JSON ruim): só tenta o próximo par.
    }
  }
  throw lastErr || new AiUnavailableError();
}

/** Testa cada chave no melhor modelo, sem mexer no router. */
export async function testAiKeys(provider: RealProvider, apiKeys: string[]) {
  return Promise.all(
    apiKeys.map(async (key) => {
      try {
        await postChat(provider, key, AI_MODELS[provider][0], 'Responda só: {"ok":true}', 'teste', 15000);
        return { ok: true as const };
      } catch (err) {
        return { ok: false as const, error: describeError(err) };
      }
    })
  );
}
