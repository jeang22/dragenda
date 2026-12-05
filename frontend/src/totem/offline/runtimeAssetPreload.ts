import { extractMediaUrlsFromConfig } from './mediaExtract';
import { appLogger } from '@/utils/logger';

const preloadedUrls = new Set<string>();
const decodedUrls = new Set<string>();
const decodePromises = new Map<string, Promise<void>>();
const retainedImages: HTMLImageElement[] = [];

function isBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function normalizeUrl(raw: unknown): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('data:')) return '';
  try {
    return new URL(value, window.location.origin).href;
  } catch {
    return '';
  }
}

function isImageUrl(url: string): boolean {
  const clean = url.split('?')[0]?.toLowerCase() || '';
  return (
    clean.endsWith('.png') ||
    clean.endsWith('.jpg') ||
    clean.endsWith('.jpeg') ||
    clean.endsWith('.webp') ||
    clean.endsWith('.gif') ||
    clean.endsWith('.svg')
  );
}

function collectLikelyAssetUrls(input: any, out: string[], depth: number) {
  if (!input || depth <= 0) return;

  if (typeof input === 'string') {
    const value = input.trim();
    if (!value) return;
    const lower = value.toLowerCase();
    const likely =
      lower.includes('/uploads/') ||
      lower.includes('/media/') ||
      lower.includes('/assets/') ||
      /\.(png|jpe?g|webp|gif|svg|mp4|webm|mp3|wav|ogg|m4a)(\?|#|$)/i.test(value);
    if (likely) {
      const normalized = normalizeUrl(value);
      if (normalized) out.push(normalized);
    }
    return;
  }

  if (Array.isArray(input)) {
    for (const item of input) collectLikelyAssetUrls(item, out, depth - 1);
    return;
  }

  if (typeof input === 'object') {
    for (const value of Object.values(input)) {
      collectLikelyAssetUrls(value, out, depth - 1);
    }
  }
}

function addPreloadLink(url: string) {
  const existing = document.head.querySelectorAll('link[data-via-totem-preload]');
  for (let i = 0; i < existing.length; i += 1) {
    if (existing[i]?.getAttribute('data-via-totem-preload') === url) return;
  }
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.href = url;
  link.setAttribute('data-via-totem-preload', url);
  document.head.appendChild(link);
}

export function isTotemRuntimeAssetDecoded(rawUrl: unknown): boolean {
  const url = isBrowser() ? normalizeUrl(rawUrl) : String(rawUrl || '').trim();
  return Boolean(url && decodedUrls.has(url));
}

export function decodeTotemRuntimeImage(rawUrl: unknown): Promise<void> {
  if (!isBrowser()) return Promise.resolve();
  const url = normalizeUrl(rawUrl);
  if (!url || !isImageUrl(url)) return Promise.resolve();
  if (decodedUrls.has(url)) return Promise.resolve();

  const existing = decodePromises.get(url);
  if (existing) return existing;

  const img = new Image();
  img.decoding = 'async';
  img.loading = 'eager';
  retainedImages.push(img);
  if (retainedImages.length > 80) retainedImages.splice(0, retainedImages.length - 80);

  const promise = new Promise<void>((resolve) => {
    const done = () => {
      decodedUrls.add(url);
      decodePromises.delete(url);
      resolve();
    };

    img.onload = () => {
      const decoder = img.decode;
      if (typeof decoder === 'function') {
        decoder.call(img).then(done).catch(done);
        return;
      }
      done();
    };
    img.onerror = done;
    img.src = url;
    if (img.complete) {
      const decoder = img.decode;
      if (typeof decoder === 'function') {
        decoder.call(img).then(done).catch(done);
      } else {
        done();
      }
    }
  });

  decodePromises.set(url, promise);
  return promise;
}

function schedule(task: () => void | Promise<void>): Promise<void> {
  const idle = (window as any).requestIdleCallback;
  return new Promise((resolve) => {
    const run = () => {
      Promise.resolve(task()).finally(resolve);
    };
    if (typeof idle === 'function') {
      idle(run, { timeout: 1500 });
      return;
    }
    window.setTimeout(run, 50);
  });
}

export function preloadTotemRuntimeAssets(params: {
  cacheKey?: string;
  totemConfig?: any;
  pages?: any[];
  mediaUrls?: string[];
}): Promise<void> {
  if (!isBrowser()) return Promise.resolve();

  const urls: string[] = [];
  try {
    urls.push(...extractMediaUrlsFromConfig(params.totemConfig));
  } catch {
    // ignore
  }
  collectLikelyAssetUrls(params.pages, urls, 8);
  collectLikelyAssetUrls(params.totemConfig, urls, 8);
  if (Array.isArray(params.mediaUrls)) {
    for (const url of params.mediaUrls) {
      const normalized = normalizeUrl(url);
      if (normalized) urls.push(normalized);
    }
  }

  const unique = Array.from(new Set(urls.map(normalizeUrl).filter(Boolean))).slice(0, 80);
  const pending = unique.filter((url) => !preloadedUrls.has(url));
  if (!pending.length) return Promise.resolve();

  for (const url of pending) preloadedUrls.add(url);

  return schedule(async () => {
    let images = 0;
    const decodes: Array<Promise<void>> = [];
    for (const url of pending) {
      if (isImageUrl(url)) {
        images += 1;
        addPreloadLink(url);
        decodes.push(decodeTotemRuntimeImage(url));
      }
    }

    await Promise.allSettled(decodes);

    try {
      appLogger.log(JSON.stringify({
        type: 'TOTEM_ASSET_PRELOAD_SCHEDULED',
        scope: 'totem_runtime',
        cacheKey: params.cacheKey || '',
        total: pending.length,
        images,
      }));
    } catch {
      // ignore
    }
  });
}
