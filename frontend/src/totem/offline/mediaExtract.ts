import { getTotemApiBaseUrl } from '@/totem/public/apiBase';

const API_BASE = getTotemApiBaseUrl();

function normalizeMediaUrl(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) {
    const base = String(API_BASE || '').trim().replace(/\/$/, '');
    // Em produção (same-origin) API_BASE = '' → mantém path.
    return base ? `${base}${value}` : value;
  }
  return '';
}

function isLikelyMediaUrl(raw: string): boolean {
  const v = String(raw || '').trim();
  if (!v) return false;

  // Evita prefetch de endpoints.
  if (v.startsWith('/api/') || v.includes('/api/')) return false;

  const lower = v.toLowerCase();

  // Caminhos usuais do sistema.
  if (lower.includes('/uploads/') || lower.includes('/media/') || lower.includes('/assets/')) return true;

  // Heurística por extensão.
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
    for (const [k, v] of Object.entries(input)) {
      // Pequeno atalho: prioriza chaves típicas de mídia (mas ainda permite varrer tudo em profundidade).
      const key = String(k || '').toLowerCase();
      if (
        key.includes('logo') ||
        key.includes('background') ||
        key.includes('banner') ||
        key.includes('image') ||
        key.includes('video') ||
        key === 'url' ||
        key === 'src'
      ) {
        collectMediaUrlsDeep(v, urls, depth - 1);
        continue;
      }

      // Não explode custo: ainda varre recursivamente, mas com depth limitado.
      collectMediaUrlsDeep(v, urls, depth - 1);
    }
  }
}

export function extractMediaUrlsFromConfig(config: any): string[] {
  const urls: string[] = [];

  const idle = config?.settings?.idleScreen || {};

  const playlist = Array.isArray(idle?.playlist) ? idle.playlist : [];
  for (const item of playlist) urls.push(normalizeMediaUrl(item?.url || item?.src));

  const campaigns = Array.isArray(idle?.campaigns) ? idle.campaigns : [];
  for (const c of campaigns) {
    const media = Array.isArray(c?.media) ? c.media : [];
    for (const item of media) urls.push(normalizeMediaUrl(item?.url || item?.src));
    if (c?.audio?.url) urls.push(normalizeMediaUrl(c.audio.url));
  }

  const screens = Array.isArray(idle?.screens) ? idle.screens : [];
  for (const s of screens) {
    const sc = Array.isArray(s?.campaigns) ? s.campaigns : [];
    for (const c of sc) {
      const media = Array.isArray(c?.media) ? c.media : [];
      for (const item of media) urls.push(normalizeMediaUrl(item?.url || item?.src));
      if (c?.audio?.url) urls.push(normalizeMediaUrl(c.audio.url));
    }
    const fb = s?.fallback || {};
    if (String(fb?.mode || '').trim() === 'image') {
      urls.push(normalizeMediaUrl(fb?.imageUrl || fb?.url || fb?.src));
    }
  }

  const bg = idle?.backgroundMusic || {};
  urls.push(normalizeMediaUrl(bg?.url || bg?.src));

  // Também prefetch de assets comuns de UI (menu, page defaults, logos, backgrounds etc.).
  // Isso reduz o "flash" de fundo (ex.: tela azul) quando o usuário navega pelos cards.
  try {
    collectMediaUrlsDeep(config?.logo, urls, 3);
    collectMediaUrlsDeep(config?.background, urls, 3);
    collectMediaUrlsDeep(config?.settings?.menuScreen, urls, 6);
    collectMediaUrlsDeep(config?.settings?.pageDefaults, urls, 6);
    collectMediaUrlsDeep(config?.settings?.queue, urls, 6);
    collectMediaUrlsDeep(config?.design, urls, 6);
    collectMediaUrlsDeep(config?.assets, urls, 6);
  } catch {
    // ignore
  }

  return Array.from(new Set(urls.filter(Boolean)));
}
