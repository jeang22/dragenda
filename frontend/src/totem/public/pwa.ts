export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  // eslint-disable-next-line no-var
  var __viaDeferredInstallPrompt: BeforeInstallPromptEvent | null | undefined;
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return globalThis.__viaDeferredInstallPrompt ?? null;
}

export function setDeferredInstallPrompt(ev: BeforeInstallPromptEvent | null) {
  globalThis.__viaDeferredInstallPrompt = ev;
}

export function clearDeferredInstallPrompt() {
  globalThis.__viaDeferredInstallPrompt = null;
}

export function isRunningAsPwa(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    window.matchMedia?.('(display-mode: minimal-ui)')?.matches ||
    // iOS
    (window.navigator as any).standalone === true
  );
}

export async function requestFullscreenBestEffort(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (document.fullscreenElement) return true;

  const el = document.documentElement as any;
  const request =
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen ||
    el.msRequestFullscreen;
  if (typeof request !== 'function') return false;

  try {
    await request.call(el);
    return true;
  } catch {
    return false;
  }
}

export function installPwaFullscreenHandlers(opts?: { force?: boolean }) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => undefined;

  const force = Boolean(opts?.force);
  const shouldTry = force || isRunningAsPwa() || window.location.search.includes('pwa=true');
  if (!shouldTry) return () => undefined;

  let stopped = false;
  const tryFullscreen = () => {
    if (stopped || document.fullscreenElement) return;
    void requestFullscreenBestEffort();
  };

  tryFullscreen();

  const events: Array<keyof WindowEventMap> = ['pointerdown', 'click', 'keydown', 'touchend'];
  events.forEach((eventName) => window.addEventListener(eventName, tryFullscreen, { passive: true }));

  return () => {
    stopped = true;
    events.forEach((eventName) => window.removeEventListener(eventName, tryFullscreen));
  };
}

function guessImageMimeType(url: string): string | undefined {
  const u = String(url || '').toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.jpg') || u.endsWith('.jpeg')) return 'image/jpeg';
  if (u.endsWith('.gif')) return 'image/gif';
  return undefined;
}

function toAbsoluteUrl(pathOrUrl: string): string {
  const value = String(pathOrUrl || '').trim();
  if (!value) return value;
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('blob:')) return value;
  return new URL(value.startsWith('/') ? value : `/${value}`, window.location.origin).toString();
}

export function setDynamicManifestForPaths(params: {
  name: string;
  description?: string;
  startPath: string;
  scopePath: string;
  themeColor?: string;
  backgroundColor?: string;
  orientation?: 'landscape' | 'portrait' | 'any';
  iconUrl?: string;
  icon192Url?: string;
  icon512Url?: string;
}) {
  const {
    name,
    description = 'VIA Sistemas',
    startPath,
    scopePath,
    themeColor = '#111827',
    backgroundColor = '#0f172a',
    orientation = 'portrait',
    iconUrl,
    icon192Url,
    icon512Url,
  } = params;

  const startUrl = toAbsoluteUrl(startPath);
  const scopeUrl = toAbsoluteUrl(scopePath);
  const manifestId = startUrl;

  const fallback192 = toAbsoluteUrl('/icon-192.png');
  const fallback512 = toAbsoluteUrl('/icon-512.png');

  const chosen192 = toAbsoluteUrl(icon192Url || iconUrl || fallback192);
  const chosen512 = toAbsoluteUrl(icon512Url || iconUrl || fallback512);

  const manifest = {
    name,
    short_name: name,
    description,
    id: manifestId,
    theme_color: themeColor,
    background_color: backgroundColor,
    display: 'fullscreen',
    display_override: ['fullscreen', 'standalone'],
    start_url: startUrl,
    scope: scopeUrl,
    orientation,
    icons: [
      {
        src: chosen192,
        sizes: '192x192',
        type: guessImageMimeType(chosen192),
        purpose: 'any maskable',
      },
      {
        src: chosen512,
        sizes: '512x512',
        type: guessImageMimeType(chosen512),
        purpose: 'any maskable',
      },
    ].map((i) => ({
      src: i.src,
      sizes: i.sizes,
      ...(i.type ? { type: i.type } : null),
      purpose: i.purpose,
    })),
  };

  const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
  const url = URL.createObjectURL(blob);

  let link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'manifest';
    document.head.appendChild(link);
  }

  const prev = link.href;
  link.href = url;
  if (prev && prev.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(prev);
    } catch {
      // ignore
    }
  }

  // Ajuda iOS (atalho) e favicons em geral
  const touchHref = chosen512 || chosen192;
  if (touchHref) {
    let touch = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
    if (!touch) {
      touch = document.createElement('link');
      touch.rel = 'apple-touch-icon';
      document.head.appendChild(touch);
    }
    touch.href = touchHref;

    let icon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.appendChild(icon);
    }
    icon.href = chosen192;
  }
}

export function setDynamicManifest(params: {
  slug: string;
  segment: string;
  mode?: 'f' | 'totem';
  companyId?: string;
  name?: string;
  themeColor?: string;
  backgroundColor?: string;
  orientation?: 'landscape' | 'portrait' | 'any';
}) {
  const {
    slug,
    segment,
    mode = 'f',
    companyId,
    name = `Totem ${segment}`,
    themeColor = '#111827',
    backgroundColor = '#0f172a',
    orientation = 'landscape',
  } = params;

  const startPath =
    mode === 'totem'
      ? `/totem/${encodeURIComponent(String(companyId || ''))}/${encodeURIComponent(slug)}`
      : `/f/${encodeURIComponent(slug)}/app`;

  const startPathWithFlag = `${startPath}?pwa=true`;

  const scopePath = mode === 'totem' ? '/totem/' : '/f/';

  setDynamicManifestForPaths({
    name,
    description: `Totem ${segment} - VIA Sistemas`,
    startPath: startPathWithFlag,
    scopePath,
    themeColor,
    backgroundColor,
    orientation,
  });
}

export async function registerSegmentedSW(segment: string, opts?: { scopeBase?: '/f/' | '/totem/' }) {
  // Em DEV (Vite), Service Worker tende a cachear chunks e quebrar HMR
  // (gera erros como "Invalid hook call"/dispatcher null). Então garantimos que
  // nenhum SW segmentado fica registrado enquanto roda em localhost:5173.
  if (import.meta.env.DEV) {
    try {
      await resetSegmentedSW({ scopeBases: [opts?.scopeBase ?? '/f/'], purgeCaches: true });
    } catch {
      // ignore
    }
    return;
  }

  if (!('serviceWorker' in navigator)) {
    const { offlineLog } = await import('@/totem/offline/offlineLog');
    offlineLog('warn', 'sw.register.unsupported', { segment, scopeBase: opts?.scopeBase });
    return;
  }

  const scopeBase = opts?.scopeBase ?? '/f/';
  const normalized = String(segment || '').trim().toLowerCase();

  // O script do SW precisa estar sob o mesmo path do scope para evitar erro de max-scope.
  // Regra: usamos um SW universal para todos os segmentos, EXCETO midias (precisa suportar Range Requests).
  const swFile = normalized === 'midias' ? `sw-midias.js` : `sw-universal.js`;
  const swPath = `${scopeBase.replace(/\/$/, '')}/${swFile}`;
  // Escopo restrito ao runtime do totem
  try {
    const { offlineLog } = await import('@/totem/offline/offlineLog');
    offlineLog('info', 'sw.register.start', { segment: normalized, swPath, scopeBase });
    const registration = await navigator.serviceWorker.register(swPath, { scope: scopeBase });
    offlineLog('info', 'sw.register.ok', {
      segment: normalized,
      scope: registration?.scope,
      scriptURL: registration?.active?.scriptURL || registration?.installing?.scriptURL || registration?.waiting?.scriptURL,
    });
    return registration;
  } catch (e: any) {
    const { offlineLog } = await import('@/totem/offline/offlineLog');
    offlineLog('error', 'sw.register.fail', { segment: normalized, swPath, scopeBase, message: e?.message || String(e) });
    throw e;
  }
}

export async function resetSegmentedSW(opts?: { scopeBases?: Array<'/f/' | '/totem/'>; purgeCaches?: boolean }) {
  if (!('serviceWorker' in navigator)) return;
  const scopeBases = opts?.scopeBases ?? ['/f/'];
  const regs = await navigator.serviceWorker.getRegistrations();
  for (const reg of regs) {
    const scope = reg.scope || '';
    const scriptUrl =
      (reg.active && reg.active.scriptURL) ||
      (reg.installing && reg.installing.scriptURL) ||
      (reg.waiting && reg.waiting.scriptURL) ||
      '';

    const affects = scopeBases.some((base) => scope.includes(base)) ||
      scopeBases.some((base) => scriptUrl.includes(`${base.replace(/\/$/, '')}/sw-`)) ||
      scriptUrl.includes('/sw/sw-');

    if (!affects) continue;

    try {
      await reg.unregister();
    } catch {
      // ignore
    }
  }

  // IMPORTANTE: nunca limpar cache automaticamente.
  // Só purge se explicitamente solicitado (debug/suporte).
  if (opts?.purgeCaches) {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith('viauniversal-') || k.startsWith('viauniversal:'))
        .map((k) => caches.delete(k))
    );
  }
}
