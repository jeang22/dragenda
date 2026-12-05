import { getTotemApiBaseUrl } from '@/totem/public/apiBase';
import { swPrefetchMedia } from '@/totem/offline/swMessaging';
import { kvGetJson, kvSetJson, buildKvKey } from '@/totem/offline/kvCache';
import { authHeadersFor } from '@/totem/public/deviceStorage';

const API_URL = getTotemApiBaseUrl();

function normalizeMediaUrl(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) {
    const base = String(API_URL || '').trim().replace(/\/$/, '');
    return base ? `${base}${value}` : value;
  }
  return '';
}

function isLikelyMediaUrl(raw: string): boolean {
  const v = String(raw || '').trim();
  if (!v) return false;
  if (v.startsWith('/api/') || v.includes('/api/')) return false;
  const lower = v.toLowerCase();
  if (lower.includes('/uploads/') || lower.includes('/media/') || lower.includes('/assets/')) return true;
  return (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mp3') ||
    lower.endsWith('.wav') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.m4a')
  );
}

function collectMediaUrlsDeep(input: any, urls: string[], depth: number) {
  if (!input || depth <= 0) return;
  if (typeof input === 'string') {
    if (!isLikelyMediaUrl(input)) return;
    const normalized = normalizeMediaUrl(input);
    if (normalized) urls.push(normalized);
    return;
  }
  if (Array.isArray(input)) {
    for (const item of input) collectMediaUrlsDeep(item, urls, depth - 1);
    return;
  }
  if (typeof input === 'object') {
    for (const [, v] of Object.entries(input)) {
      collectMediaUrlsDeep(v, urls, depth - 1);
    }
  }
}

async function prefetchJson<T>(params: {
  url: string;
  storageKey: string;
  requestHeaders?: Record<string, string>;
  maxAgeMs?: number;
}): Promise<T | null> {
  try {
    const cached = await kvGetJson<T>(params.storageKey, { maxAgeMs: params.maxAgeMs });
    // Se já temos algo relativamente recente, não precisa rebaixar sempre.
    if (cached) return cached;
  } catch {
    // ignore
  }

  const res = await fetch(params.url, {
    method: 'GET',
    headers: { ...(params.requestHeaders || {}) },
    cache: 'no-store',
  });

  if (!res.ok) return null;

  const data = (await res.json()) as T;
  await kvSetJson(params.storageKey, data);
  return data;
}

export async function prefetchPublicSegmentResources(params: {
  segment: string;
  cacheKey: string;
  slug: string;
  companyId: string;
}): Promise<void> {
  const segment = String(params.segment || '').trim().toLowerCase();
  const slug = String(params.slug || '').trim();
  const companyId = String(params.companyId || '').trim();
  const cacheKey = String(params.cacheKey || '').trim();
  if (!segment || !cacheKey) return;

  // TTL grande porque o objetivo aqui é performance/offline. As telas ainda podem revalidar quando necessário.
  const maxAgeMs = 24 * 60 * 60 * 1000;

  const mediaUrls: string[] = [];

  // VAREJO: pré-carrega catálogo + imagens de produtos/logo/screenSaver.
  if (segment === 'varejo' && slug) {
    const url = `${API_URL}/api/public/totems/${encodeURIComponent(slug)}/varejo/catalog`;
    const storageKey = buildKvKey(['totem', cacheKey, 'varejo', 'catalog']);

    const data: any = await prefetchJson({
      url,
      storageKey,
      requestHeaders: authHeadersFor(slug) as Record<string, string>,
      maxAgeMs,
    });

    if (data) {
      collectMediaUrlsDeep(data?.settings?.design?.logoUrl, mediaUrls, 2);
      collectMediaUrlsDeep(data?.settings?.screensaver?.media, mediaUrls, 4);
      collectMediaUrlsDeep(Array.isArray(data?.products) ? data.products.map((p: any) => p?.onlineImageUrl) : [], mediaUrls, 2);
    }
  }

  // IGREJA: pré-carrega feeds usados pelos cards (notícias/agenda/eventos) + mídias que vierem nesses payloads.
  if (segment === 'igreja' && companyId) {
    const baseKey = buildKvKey(['totem', cacheKey, 'igreja']);

    const announcements = await prefetchJson<any>({
      url: `${API_URL}/api/igreja/announcements/public/${encodeURIComponent(companyId)}`,
      storageKey: `${baseKey}:announcements`,
      maxAgeMs,
    });
    const schedule = await prefetchJson<any>({
      url: `${API_URL}/api/igreja/schedule/public/${encodeURIComponent(companyId)}`,
      storageKey: `${baseKey}:schedule`,
      maxAgeMs,
    });
    const events = await prefetchJson<any>({
      url: `${API_URL}/api/igreja/events/public/${encodeURIComponent(companyId)}`,
      storageKey: `${baseKey}:events`,
      maxAgeMs,
    });

    if (announcements) collectMediaUrlsDeep(announcements, mediaUrls, 6);
    if (schedule) collectMediaUrlsDeep(schedule, mediaUrls, 6);
    if (events) collectMediaUrlsDeep(events, mediaUrls, 6);
  }

  if (mediaUrls.length) {
    void swPrefetchMedia(Array.from(new Set(mediaUrls)).filter(Boolean), { cacheKey });
  }
}
