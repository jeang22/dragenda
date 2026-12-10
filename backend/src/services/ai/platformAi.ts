import { z } from 'zod';

import { getPartsInAppTimeZone } from '../../config/timezone';
import { prisma } from '../../infra/prisma';
import { openSecret, sealSecret } from '../../infra/secretBox';
import { computeSituacao } from '../../modules/superadmin/admin.service';
import { PLATFORM_MODELS } from './aiClient';
import { loadAiSettings, resolveKeys } from './aiSettings';

// IA do Studio Time: chaves nossas, usadas por empresas cujo plano inclui IA, com limite mensal.

const PLATFORM_KEY = 'platform_ai';
export const PLATFORM_ROUTER_ID = '__platform__';
export const DEFAULT_MONTHLY_LIMIT = 3000;
// Teste e vencida ficam de fora: o custo das chamadas é nosso.
const PAYING = new Set(['ativa', 'carencia', 'isenta']);

export const platformAiSchema = z.object({
  provider: z.enum(['none', 'groq', 'gemini']),
  apiKeys: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  addonPrice: z.number().min(0).max(10000).default(19.9),
});

export async function loadPlatformAi(): Promise<z.infer<typeof platformAiSchema>> {
  const row = await prisma.global_config.findUnique({ where: { key: PLATFORM_KEY } });
  let raw: unknown = {};
  try {
    raw = JSON.parse(row?.value || '{}');
  } catch {
    raw = {};
  }
  const parsed = platformAiSchema.safeParse(raw);
  if (!parsed.success) return { provider: 'none', apiKeys: [], addonPrice: 19.9 };
  return { ...parsed.data, apiKeys: parsed.data.apiKeys.map((k) => openSecret(k)).filter((k): k is string => !!k) };
}

export async function savePlatformAi(input: z.infer<typeof platformAiSchema>) {
  const apiKeys = resolveKeys(input.apiKeys, (await loadPlatformAi()).apiKeys);
  const value = JSON.stringify({ ...input, apiKeys: apiKeys.map(sealSecret) });
  await prisma.global_config.upsert({ where: { key: PLATFORM_KEY }, create: { key: PLATFORM_KEY, value }, update: { value } });
  return { ...input, apiKeys };
}

const currentMonth = () => {
  const now = getPartsInAppTimeZone(new Date());
  return `${now.year}-${String(now.month).padStart(2, '0')}`;
};

export async function getManagedAi(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { active: true, metadata: true, saasPlanId: true } });
  const plan = company?.saasPlanId ? await prisma.plan.findUnique({ where: { id: company.saasPlanId }, select: { modules: true } }) : null;
  const ai = (plan?.modules as any)?.ai;
  const included = !!ai?.managed && !!company && PAYING.has(computeSituacao(company));
  const monthlyLimit = Number(ai?.monthlyLimit) > 0 ? Number(ai.monthlyLimit) : DEFAULT_MONTHLY_LIMIT;
  const used = included
    ? (await prisma.aiUsage.findUnique({ where: { companyId_month: { companyId, month: currentMonth() } } }))?.count ?? 0
    : 0;
  return { included, monthlyLimit, used };
}

async function countUsage(companyId: string) {
  const month = currentMonth();
  await prisma.aiUsage.upsert({
    where: { companyId_month: { companyId, month } },
    create: { companyId, month, count: 1 },
    update: { count: { increment: 1 } },
  });
}

/** Que chaves a empresa usa agora: as próprias ou as da plataforma. `null` = sem IA (valem as regras). */
export async function resolveAi(companyId: string) {
  const own = await loadAiSettings(companyId);
  if (own.provider === 'groq' || own.provider === 'gemini') {
    return own.apiKeys.length ? { provider: own.provider, apiKeys: own.apiKeys, routerId: companyId, models: undefined, onSuccess: undefined } : null;
  }
  // Plano com IA e empresa que nunca mexeu na tela: já funciona com a nossa.
  if (own.provider !== 'platform' && own.configured !== false) return null;
  const managed = await getManagedAi(companyId);
  if (!managed.included || managed.used >= managed.monthlyLimit) return null;
  const platform = await loadPlatformAi();
  if (platform.provider === 'none' || !platform.apiKeys.length) return null;
  return {
    provider: platform.provider,
    apiKeys: platform.apiKeys,
    routerId: PLATFORM_ROUTER_ID,
    models: PLATFORM_MODELS[platform.provider],
    onSuccess: () => countUsage(companyId).catch(() => undefined),
  };
}
