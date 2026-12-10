import { apiCall } from '@/utils/api';

export type ModuleBrandingItem = {
  label?: string;
  headline?: string;
  description?: string;
  accent?: string;
  logoUrl?: string;
  rightImageUrl?: string;
  faviconUrl?: string;
};

export type ModuleBrandingMap = Record<string, ModuleBrandingItem>;

let cachedPromise: Promise<ModuleBrandingMap> | null = null;

const STORAGE_KEY = 'studiotime:loginBranding:v1';
const STORAGE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 dias
export const MODULE_BRANDING_UPDATED_EVENT = 'studiotime:brandingUpdated';

function safeParseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value as T;
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function readFromStorage(): ModuleBrandingMap | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = safeParseJson<{ savedAt?: number; branding?: ModuleBrandingMap }>(raw, {});
    const savedAt = Number(parsed?.savedAt || 0);
    const branding = parsed?.branding;
    if (!savedAt || !branding || typeof branding !== 'object') return null;
    if (Date.now() - savedAt > STORAGE_TTL_MS) return null;
    return branding;
  } catch {
    return null;
  }
}

export function getPublicModuleBrandingCachedSync(): ModuleBrandingMap {
  return readFromStorage() || {};
}

function writeToStorage(branding: ModuleBrandingMap) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), branding }));
  } catch {
    // ignore
  }
}

function emitUpdated(branding: ModuleBrandingMap) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(MODULE_BRANDING_UPDATED_EVENT, { detail: { branding } }));
  } catch {
    // ignore
  }
}

let refreshInFlight: Promise<ModuleBrandingMap> | null = null;

async function refreshFromNetwork(): Promise<ModuleBrandingMap> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = apiCall<{ success: boolean; branding?: ModuleBrandingMap }>({
    endpoint: '/public/module-login',
    method: 'GET',
    retry: false,
    useCache: true,
    timeout: 30_000,
  })
    .then((res) => {
      if (res?.success && res.branding && typeof res.branding === 'object') return res.branding;
      return {};
    })
    .catch(() => ({} as ModuleBrandingMap))
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export async function getPublicModuleBranding(): Promise<ModuleBrandingMap> {
  if (cachedPromise) return cachedPromise;

  const stored = readFromStorage();
  if (stored) {
    // Entrega imediatamente (sem flash de branding padrão) e atualiza em background.
    cachedPromise = Promise.resolve(stored);
    refreshFromNetwork().then((fresh) => {
      if (!fresh || typeof fresh !== 'object') return;
      // Se mudou, notifica e atualiza o storage. (Comparação simples via JSON é suficiente aqui)
      try {
        const a = JSON.stringify(stored);
        const b = JSON.stringify(fresh);
        if (a !== b) {
          writeToStorage(fresh);
          emitUpdated(fresh);
        }
      } catch {
        writeToStorage(fresh);
        emitUpdated(fresh);
      }
    });
    return cachedPromise;
  }

  cachedPromise = refreshFromNetwork()
    .then((fresh) => {
      writeToStorage(fresh);
      return fresh;
    })
    .catch(() => {
      cachedPromise = null;
      return {};
    });

  return cachedPromise;
}
