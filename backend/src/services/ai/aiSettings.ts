import { z } from 'zod';

import { prisma } from '../../infra/prisma';
import { openSecret, sealSecret } from '../../infra/secretBox';
import type { AiProvider } from './aiClient';

export const AI_SETTINGS_KEY = 'ai_settings';
const MASK = '••••';

const storedSchema = z.object({
  provider: z.enum(['none', 'groq', 'gemini', 'platform']).catch('none'),
  apiKeys: z.array(z.string()).catch([]),
});

/** 'platform' = usar a IA do Studio Time (planos com IA inclusa). */
export type CompanyAiProvider = AiProvider | 'platform';

export const aiSettingsInputSchema = z.object({
  provider: z.enum(['none', 'groq', 'gemini', 'platform']),
  apiKeys: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
});

export function maskKey(key: string): string {
  return MASK + String(key).slice(-4);
}

export async function loadAiSettings(companyId: string): Promise<{ provider: CompanyAiProvider; apiKeys: string[]; configured: boolean }> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: AI_SETTINGS_KEY } },
    select: { configValue: true },
  });
  if (!row?.configValue) return { provider: 'none', apiKeys: [], configured: false };
  const parsed = storedSchema.parse(row.configValue);
  const apiKeys = parsed.apiKeys.map((k) => openSecret(k)).filter((k): k is string => !!k);
  return { provider: parsed.provider, apiKeys, configured: true };
}

/** Chave mascarada (`••••1234`) vinda do painel reaproveita a chave salva com os mesmos 4 finais. */
export function resolveKeys(input: string[], current: string[]): string[] {
  const apiKeys: string[] = [];
  input.map((k) => k.trim()).filter(Boolean).forEach((raw, i) => {
    // Máscara: mesma posição primeiro (chaves podem ter o mesmo final), depois qualquer uma livre com o mesmo final.
    const key = !raw.startsWith(MASK)
      ? raw
      : maskKey(current[i] ?? '') === raw && !apiKeys.includes(current[i])
        ? current[i]
        : current.find((k) => maskKey(k) === raw && !apiKeys.includes(k));
    if (key && !apiKeys.includes(key)) apiKeys.push(key);
  });
  return apiKeys;
}

export async function saveAiSettings(companyId: string, input: { provider: CompanyAiProvider; apiKeys: string[] }) {
  const current = await loadAiSettings(companyId);
  const apiKeys = resolveKeys(input.apiKeys, current.apiKeys);
  const configValue = { provider: input.provider, apiKeys: apiKeys.map(sealSecret) };
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: AI_SETTINGS_KEY } },
    create: { companyId, settingKey: AI_SETTINGS_KEY, configValue },
    update: { configValue },
  });
  return { provider: input.provider, apiKeys };
}
