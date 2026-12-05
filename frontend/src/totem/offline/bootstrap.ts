import { idbGetBootstrap, idbGetMeta, idbPutBootstrap, idbPutMeta } from './idb';
import { readBootstrapSnapshot, writeBootstrapSnapshot } from './localSnapshot';
import { extractMediaUrlsFromConfig } from './mediaExtract';
import { swPrefetchMedia } from './swMessaging';

export type TotemBootstrapResponse = {
  configVersion: string;
  mediaVersion: string;
  queueVersion?: string;
  bootstrapVersion?: string;
  payload: {
    config: any;
    pages: any[];
    services?: any;
    ticketTypes?: any;
    priorities?: any;
    printer?: any;
    layouts?: any;
    [k: string]: any;
  };
  mediaUrls?: string[];
};

export function buildTotemCacheKey(params: { companyId: string; slug: string }) {
  const companyId = String(params.companyId || '').trim().toLowerCase() || 'nocid';
  const slug = String(params.slug || '').trim().toLowerCase();
  return `${companyId}:${slug}`;
}

export function readBootstrapFast(cacheKey: string) {
  return readBootstrapSnapshot(cacheKey);
}

export async function readBootstrapFromIdb(cacheKey: string) {
  return await idbGetBootstrap(cacheKey);
}

export async function persistBootstrap(cacheKey: string, res: TotemBootstrapResponse) {
  const savedAt = new Date().toISOString();

  try {
    const { offlineLog } = await import('./offlineLog');
    offlineLog('info', 'bootstrap.persist.start', {
      cacheKey,
      configVersion: String(res?.configVersion || ''),
      mediaVersion: String(res?.mediaVersion || ''),
      pagesLen: Array.isArray(res?.payload?.pages) ? res.payload.pages.length : 0,
      hasConfig: Boolean(res?.payload?.config),
    });
  } catch {
    // ignore
  }

  await idbPutBootstrap({
    cacheKey,
    configVersion: String(res.configVersion || ''),
    mediaVersion: String(res.mediaVersion || ''),
    queueVersion: String(res.queueVersion || ''),
    bootstrapVersion: String(res.bootstrapVersion || ''),
    payload: res.payload,
    savedAt,
  });

  await idbPutMeta({
    cacheKey,
    configVersion: String(res.configVersion || ''),
    mediaVersion: String(res.mediaVersion || ''),
    queueVersion: String(res.queueVersion || ''),
    bootstrapVersion: String(res.bootstrapVersion || ''),
    lastUpdatedAt: savedAt,
    lastCheckedAt: savedAt,
  });

  writeBootstrapSnapshot(cacheKey, {
    configVersion: String(res.configVersion || ''),
    mediaVersion: String(res.mediaVersion || ''),
    queueVersion: String(res.queueVersion || ''),
    bootstrapVersion: String(res.bootstrapVersion || ''),
    payload: res.payload,
    savedAt,
  });

  try {
    const { offlineLog } = await import('./offlineLog');
    offlineLog('info', 'bootstrap.persist.ok', { cacheKey, savedAt });
  } catch {
    // ignore
  }
}

export async function markChecked(cacheKey: string, versions?: { configVersion?: string; mediaVersion?: string; queueVersion?: string; bootstrapVersion?: string }) {
  const now = new Date().toISOString();
  const prev = await idbGetMeta(cacheKey);
  await idbPutMeta({
    cacheKey,
    configVersion: String(versions?.configVersion ?? prev?.configVersion ?? ''),
    mediaVersion: String(versions?.mediaVersion ?? prev?.mediaVersion ?? ''),
    queueVersion: String(versions?.queueVersion ?? prev?.queueVersion ?? ''),
    bootstrapVersion: String(versions?.bootstrapVersion ?? prev?.bootstrapVersion ?? ''),
    lastUpdatedAt: prev?.lastUpdatedAt,
    lastCheckedAt: now,
  });
}

export async function needsUpdate(cacheKey: string, next: { configVersion: string; mediaVersion: string; queueVersion?: string; bootstrapVersion?: string }) {
  const meta = await idbGetMeta(cacheKey);
  if (!meta?.configVersion || !meta?.mediaVersion) return true;
  if (meta.configVersion !== next.configVersion || meta.mediaVersion !== next.mediaVersion) return true;
  if (next.queueVersion && String(meta.queueVersion || '') !== String(next.queueVersion || '')) return true;
  if (next.bootstrapVersion && String(meta.bootstrapVersion || '') !== String(next.bootstrapVersion || '')) return true;
  return false;
}

export async function prefetchBootstrapMedia(cacheKey: string, bootstrap: TotemBootstrapResponse) {
  const urls = Array.isArray(bootstrap.mediaUrls) && bootstrap.mediaUrls.length
    ? bootstrap.mediaUrls
    : extractMediaUrlsFromConfig(bootstrap?.payload?.config);

  if (!urls.length) {
    try {
      const { offlineLog } = await import('./offlineLog');
      offlineLog('info', 'bootstrap.prefetch.skip', { cacheKey, reason: 'no-urls' });
    } catch {
      // ignore
    }
    return;
  }

  try {
    const { offlineLog } = await import('./offlineLog');
    offlineLog('info', 'bootstrap.prefetch.start', { cacheKey, count: urls.length, mediaVersion: bootstrap.mediaVersion });
  } catch {
    // ignore
  }
  await swPrefetchMedia(urls, { cacheKey, mediaVersion: bootstrap.mediaVersion });

  try {
    const { offlineLog } = await import('./offlineLog');
    offlineLog('info', 'bootstrap.prefetch.posted', { cacheKey, count: urls.length, mediaVersion: bootstrap.mediaVersion });
  } catch {
    // ignore
  }
}
