import axios from 'axios';
import { z } from 'zod';

import { prisma } from '../infra/prisma';
import { recordAiUsage } from '../infra/observability';
import { getGlobalAIConfig } from './globalConfig.service';
import { groqSettingsSchema, type GroqSettings } from './groqSettings';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export type GroqTokenUsage = {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
};

type GroqResolvedConfig = {
  source: 'company' | 'superadmin';
  settings: GroqSettings;
};

function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isUsableGroqSettings(settings: GroqSettings): boolean {
  if (!settings.enabled) return false;
  const keys = Array.isArray(settings.apiKeys) ? settings.apiKeys.filter((k) => String(k || '').trim()) : [];
  return keys.length > 0;
}

export async function resolveGroqConfig(companyId: string): Promise<GroqResolvedConfig | null> {
  const companyRow = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: 'groq_settings' } },
    select: { configValue: true },
  });

  if (companyRow?.configValue && isPlainObject(companyRow.configValue)) {
    const parsed = groqSettingsSchema.safeParse(companyRow.configValue);
    if (parsed.success && isUsableGroqSettings(parsed.data)) {
      return { source: 'company', settings: parsed.data };
    }
  }

  const global = await getGlobalAIConfig();
  const raw = isPlainObject(global) ? (global as any).groq_settings : null;
  if (raw && isPlainObject(raw)) {
    const parsed = groqSettingsSchema.safeParse(raw);
    if (parsed.success && isUsableGroqSettings(parsed.data)) {
      return { source: 'superadmin', settings: parsed.data };
    }
  }

  return null;
}

function extractJsonFromText(raw: string): any {
  const text = String(raw || '').trim();
  if (!text) return null;

  // 1) direct JSON
  if (text.startsWith('{') && text.endsWith('}')) return JSON.parse(text);

  // 2) fenced block
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    const inner = String(fenced[1]).trim();
    if (inner.startsWith('{') && inner.endsWith('}')) return JSON.parse(inner);
  }

  // 3) first object scan
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    if (depth === 0) {
      const slice = text.slice(start, i + 1);
      return JSON.parse(slice);
    }
  }

  return null;
}

async function callGroqOnce(params: {
  apiKey: string;
  model: string;
  system: string;
  user: any;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ content: string; usage: GroqTokenUsage | null }> {
  const response = await axios.post(
    GROQ_ENDPOINT,
    {
      model: params.model,
      temperature: params.temperature ?? 0.1,
      max_tokens: params.maxTokens ?? 500,
      messages: [
        { role: 'system', content: params.system },
        { role: 'user', content: JSON.stringify(params.user) },
      ],
    },
    {
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: Math.max(1000, Math.min(30000, Math.round(Number(params.timeoutMs ?? 12000) || 12000))),
    }
  );

  const content = response.data?.choices?.[0]?.message?.content;
  const usageRaw = response.data?.usage;
  const usage: GroqTokenUsage | null = usageRaw
    ? {
        promptTokens: Number(usageRaw?.prompt_tokens ?? usageRaw?.promptTokens),
        completionTokens: Number(usageRaw?.completion_tokens ?? usageRaw?.completionTokens),
        totalTokens: Number(usageRaw?.total_tokens ?? usageRaw?.totalTokens),
      }
    : null;

  // Clean NaNs
  if (usage) {
    if (!Number.isFinite(Number(usage.promptTokens))) delete usage.promptTokens;
    if (!Number.isFinite(Number(usage.completionTokens))) delete usage.completionTokens;
    if (!Number.isFinite(Number(usage.totalTokens))) delete usage.totalTokens;
  }

  return { content: String(content || '').trim(), usage };
}

function isRetriableGroqError(error: any): boolean {
  const status = Number(error?.response?.status || 0) || 0;
  if ([401, 403, 408, 409, 429, 500, 502, 503, 504].includes(status)) return true;
  const code = String(error?.code || '').toLowerCase();
  if (code.includes('timeout') || code === 'etimedout' || code === 'econnaBORTED'.toLowerCase()) return true;
  const msg = String(error?.message || '').toLowerCase();
  if (msg.includes('timeout') || msg.includes('socket hang up')) return true;
  return false;
}

export async function callGroqJson<T>(params: {
  companyId: string;
  system: string;
  user: any;
  schema: z.ZodType<T>;
  models?: string[];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ data: T; meta: { model: string; source: 'company' | 'superadmin'; usedKeyIndex: number; usage: GroqTokenUsage | null } }>{
  const resolved = await resolveGroqConfig(params.companyId);
  if (!resolved) throw new Error('Groq não configurado (groq_settings).');

  const keys = (resolved.settings.apiKeys || []).map((k) => String(k || '').trim()).filter(Boolean);
  if (!keys.length) throw new Error('Groq: nenhuma API key configurada.');

  const configuredModels = Array.isArray(resolved.settings.models) ? resolved.settings.models.map((m) => String(m || '').trim()).filter(Boolean) : [];
  const defaultChain = [String(resolved.settings.defaultModel || '').trim()].filter(Boolean);
  const modelChain = (params.models && params.models.length ? params.models : [...defaultChain, ...configuredModels]).filter(Boolean);
  const finalModels = modelChain.length ? modelChain : ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile'];

  let lastErr: any = null;

  for (const model of finalModels) {
    for (let i = 0; i < keys.length; i++) {
      const apiKey = keys[i];
      const startedAt = Date.now();
      try {
        const { content, usage } = await callGroqOnce({
          apiKey,
          model,
          system: params.system,
          user: params.user,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          timeoutMs: params.timeoutMs,
        });

        const json = extractJsonFromText(content);
        const parsed = params.schema.safeParse(json);
        if (!parsed.success) {
          throw new Error(`Groq retornou JSON inválido para o schema: ${parsed.error.message}`);
        }

        recordAiUsage({
          companyId: params.companyId,
          provider: 'groq',
          operation: 'groq_json',
          status: 'success',
          inputUnits: usage?.promptTokens,
          outputUnits: usage?.completionTokens,
          durationMs: Date.now() - startedAt,
        });
        return { data: parsed.data, meta: { model, source: resolved.source, usedKeyIndex: i, usage: usage || null } };
      } catch (error: any) {
        recordAiUsage({
          companyId: params.companyId,
          provider: 'groq',
          operation: 'groq_json',
          status: 'error',
          durationMs: Date.now() - startedAt,
        });
        lastErr = error;
        if (!isRetriableGroqError(error)) throw error;
        // try next key/model
      }
    }
  }

  throw lastErr || new Error('Groq falhou sem erro específico.');
}
