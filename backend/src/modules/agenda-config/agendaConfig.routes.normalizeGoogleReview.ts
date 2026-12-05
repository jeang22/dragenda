import { prisma } from '../../infra/prisma';
import { normalizeGooglePlaceId, buildGoogleWriteReviewUrl } from '../../utils/googleReview';
import { env } from '../../config/env';
import { AgendaReviewCampaign } from './agendaConfig.routes.types';

export async function getSettingValue(companyId: string, key: string): Promise<any> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: key } },
    select: { configValue: true, updatedAt: true },
  });
  return { value: row?.configValue, updatedAt: row?.updatedAt ?? null };
}
export const REVIEW_LINK_SETTING_KEY = 'agenda_review_link';
export const AGENDA_REVIEW_CAMPAIGN_KIND = 'agenda_review';
export function normalizeAbsoluteUrl(raw: unknown): string {
  const v = String(raw ?? '').trim();
  if (!v) return '';
  if (!v.startsWith('http://') && !v.startsWith('https://')) return '';
  return v;
}
export function appendQueryParam(url: string, key: string, value: string): string {
  const v = String(url || '').trim();
  if (!v) return '';
  const k = String(key || '').trim();
  const val = String(value || '').trim();
  if (!k || !val) return v;

  try {
    const u = new URL(v);
    u.searchParams.set(k, val);
    return u.toString();
  } catch {
    const sep = v.includes('?') ? '&' : '?';
    return `${v}${sep}${encodeURIComponent(k)}=${encodeURIComponent(val)}`;
  }
}
export function isAgendaReviewCampaign(c: any): boolean {
  const filters = c?.filters && typeof c.filters === 'object' && !Array.isArray(c.filters) ? c.filters : {};
  return String(filters?.kind || '').trim() === AGENDA_REVIEW_CAMPAIGN_KIND;
}
export function normalizeGoogleReview(raw: any) {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const enabled = Boolean(v.enabled);
  const minScoreRaw = Number(v.minScore);
  const minScore = Number.isFinite(minScoreRaw) ? Math.max(0, Math.min(10, Math.floor(minScoreRaw))) : 8;

  const urlRaw = normalizeAbsoluteUrl(v.url || v.link || '');
  const placeIdFromField = normalizeGooglePlaceId(v.placeId) || null;
  const placeIdFromUrl = (() => {
    if (!urlRaw) return null;
    try {
      const u = new URL(urlRaw);
      return normalizeGooglePlaceId(u.searchParams.get('placeid'));
    } catch {
      return null;
    }
  })();

  const normalizedPlaceId = placeIdFromField || placeIdFromUrl;
  const url = normalizedPlaceId ? buildGoogleWriteReviewUrl(normalizedPlaceId) : urlRaw;

  return {
    enabled,
    minScore,
    placeId: normalizedPlaceId || undefined,
    url: url || undefined,
  };
}
export function normalizeReviewQuestions(raw: any) {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const main = String(v.main || v.company || '').trim();
  const service = String(v.service || '').trim();
  const professional = String(v.professional || v.staff || '').trim();

  // Defaults (mantém compatibilidade e garante sempre uma pergunta utilizável)
  return {
    main: main || 'De 1 a 5, qual a probabilidade de você indicar nossa empresa a um amigo?',
    service: service || 'O que achou do serviço "{{service}}"?',
    professional: professional || 'O que achou do atendimento de "{{professional}}"?',
  };
}
export function normalizeReviewForm(raw: any) {
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const legacyAsk = v.askServiceProfessional ?? v.rateServiceProfessional;
  const askServiceRaw = v.askService ?? v.rateService;
  const askProfessionalRaw = v.askProfessional ?? v.rateProfessional;
  const askServiceProfessional = legacyAsk != null ? Boolean(legacyAsk) : undefined;
  const askService = askServiceRaw != null ? Boolean(askServiceRaw) : undefined;
  const askProfessional = askProfessionalRaw != null ? Boolean(askProfessionalRaw) : undefined;

  const computedAskService = askService ?? askServiceProfessional ?? false;
  const computedAskProfessional = askProfessional ?? askServiceProfessional ?? false;
  return {
    // Back-compat: mantém o campo antigo, mas agora a UI pode controlar separadamente.
    askServiceProfessional: computedAskService || computedAskProfessional,
    askService: computedAskService,
    askProfessional: computedAskProfessional,
    googleReview: normalizeGoogleReview(v.googleReview),
    questions: normalizeReviewQuestions(v.questions),
  };
}
export async function listAgendaReviewCampaigns(companyId: string): Promise<AgendaReviewCampaign[]> {
  const rows = await prisma.avaliacaoCampaign.findMany({
    where: { companyId },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, name: true, status: true, createdAt: true, updatedAt: true, filters: true },
  });
  return rows.filter(isAgendaReviewCampaign) as any;
}
export async function getActiveAgendaReviewCampaign(companyId: string): Promise<AgendaReviewCampaign | null> {
  const items = await listAgendaReviewCampaigns(companyId);
  const active = items.find((c) => String(c.status || '').trim().toLowerCase() === 'active');
  return active || null;
}
export async function computeReviewLink(companyId: string): Promise<string> {
  const { value } = await getSettingValue(companyId, REVIEW_LINK_SETTING_KEY);
  const custom = typeof value === 'string' ? value : String((value as any)?.link || '').trim();
  const normalizedCustom = normalizeAbsoluteUrl(custom);
  if (normalizedCustom) return normalizedCustom;

  const base = String(process.env.AGENDA_REVIEW_LINK_BASE || env.vitePublicUrl || '').trim();
  const normalizedBase = normalizeAbsoluteUrl(base) || base;
  if (!normalizedBase) return '';
  const withoutSlash = String(normalizedBase).replace(/\/+$/, '');
  const link = `${withoutSlash}/agenda-review/${encodeURIComponent(companyId)}/avaliar`;
  const active = await getActiveAgendaReviewCampaign(companyId);
  if (!active?.id) return link;
  return appendQueryParam(link, 'campaignId', active.id);
}
