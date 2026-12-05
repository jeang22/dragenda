export async function swPrefetchMedia(urls: string[], meta?: { cacheKey?: string; mediaVersion?: string }) {
  try {
    if (!('serviceWorker' in navigator)) {
      const { offlineLog } = await import('./offlineLog');
      offlineLog('warn', 'sw.prefetch.unsupported', { count: Array.isArray(urls) ? urls.length : 0, meta });
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const controller = navigator.serviceWorker.controller || reg.active;
    if (!controller) {
      const { offlineLog } = await import('./offlineLog');
      offlineLog('warn', 'sw.prefetch.no-controller', { count: Array.isArray(urls) ? urls.length : 0, meta });
      return;
    }

    const { offlineLog } = await import('./offlineLog');
    offlineLog('info', 'sw.prefetch.post', { count: Array.from(new Set(urls)).filter(Boolean).length, meta });

    controller.postMessage({
      type: 'VIA_PREFETCH_MEDIA',
      payload: {
        urls: Array.from(new Set(urls)).filter(Boolean),
        cacheKey: meta?.cacheKey,
        mediaVersion: meta?.mediaVersion,
      },
    });
  } catch (e: any) {
    const { offlineLog } = await import('./offlineLog');
    offlineLog('error', 'sw.prefetch.fail', { message: e?.message || String(e), meta });
  }
}
