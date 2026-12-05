import { appLogger } from '@/utils/logger';
declare global {
  interface Window {
    Android?: {
      configureTotemFromLink?: (json: string) => string | void;
      onTotemBound?: (json: string) => string | void;
      updateFinalUrl?: (json: string) => string | void;
      printTicket?: (json: string) => string | void;
      updateHeartbeat?: () => void;
      appReady?: () => void;
      postMessage?: (message: string) => void;
    };
    ViaTvAndroid?: {
      configureTotemFromLink?: (json: string) => string | void;
      onTotemBound?: (json: string) => string | void;
      updateFinalUrl?: (json: string) => string | void;
      printTicket?: (json: string) => string | void;
      heartbeat?: () => void;
      videoEvent?: (type: string, details?: string) => void;
    };
  }
}

export type AndroidTotemLinkConfig = {
  companyId: string;
  totemId?: string;
  totemSlug: string;
  segment?: string;
  deviceId?: string;
  token?: string;
  refreshToken?: string;
  finalUrl: string;
  displayMode?: string;
  safeMargin?: string;
  scale?: string;
  printMode?: string;
  autoStart?: boolean;
};

const VIA_ANDROID_TOTEM_RUNTIME_KEY = 'viau:totem:androidRuntime';

export function logTotemAndroidLink(type: string, payload?: Record<string, unknown>, level: 'log' | 'warn' | 'error' = 'log') {
  try {
    const fn = (console as any)[level] || appLogger.log;
    fn(JSON.stringify({
      type,
      scope: 'totem_android_link',
      timestamp: new Date().toISOString(),
      ...(payload || {}),
    }));
  } catch {
    // best-effort diagnostics
  }
}

export function getAndroidTotemBridge() {
  if (typeof window === 'undefined') return null;
  const android = window.Android;
  if (android && typeof android.configureTotemFromLink === 'function') return android;
  const via = window.ViaTvAndroid;
  if (via && typeof via.configureTotemFromLink === 'function') return via;
  return null;
}

function getAndroidTotemBoundBridge() {
  if (typeof window === 'undefined') return null;
  const android = window.Android;
  if (android && typeof android.onTotemBound === 'function') return { fn: android.onTotemBound.bind(android), name: 'Android.onTotemBound' };
  if (android && typeof android.updateFinalUrl === 'function') return { fn: android.updateFinalUrl.bind(android), name: 'Android.updateFinalUrl' };
  const via = window.ViaTvAndroid;
  if (via && typeof via.onTotemBound === 'function') return { fn: via.onTotemBound.bind(via), name: 'ViaTvAndroid.onTotemBound' };
  if (via && typeof via.updateFinalUrl === 'function') return { fn: via.updateFinalUrl.bind(via), name: 'ViaTvAndroid.updateFinalUrl' };
  return null;
}

export function isViaAndroidApp() {
  return Boolean(getAndroidTotemBridge());
}

export function markViaAndroidTotemRuntime(companyId?: string, totemSlug?: string) {
  try {
    const payload = {
      companyId: String(companyId || '').trim(),
      totemSlug: String(totemSlug || '').trim(),
      savedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    sessionStorage.setItem(VIA_ANDROID_TOTEM_RUNTIME_KEY, serialized);
    localStorage.setItem(VIA_ANDROID_TOTEM_RUNTIME_KEY, serialized);
    logTotemAndroidLink('TOTEM_ANDROID_RUNTIME_MARKED', payload);
  } catch {
    // best-effort runtime marker
  }
}

export function hasViaAndroidTotemRuntime(companyId?: string, totemSlug?: string) {
  if (!isViaAndroidApp()) return false;
  try {
    const raw =
      sessionStorage.getItem(VIA_ANDROID_TOTEM_RUNTIME_KEY) ||
      localStorage.getItem(VIA_ANDROID_TOTEM_RUNTIME_KEY);
    if (!raw) return false;
    const stored = JSON.parse(raw) as { companyId?: string; totemSlug?: string };
    const expectedCompanyId = String(companyId || '').trim();
    const expectedSlug = String(totemSlug || '').trim();
    const companyMatches = !expectedCompanyId || !stored.companyId || stored.companyId === expectedCompanyId;
    const slugMatches = !expectedSlug || !stored.totemSlug || stored.totemSlug === expectedSlug;
    return companyMatches && slugMatches;
  } catch {
    return false;
  }
}

export function configureAndroidTotemFromLink(config: AndroidTotemLinkConfig) {
  const bridge = getAndroidTotemBridge();
  if (!bridge || typeof bridge.configureTotemFromLink !== 'function') {
    logTotemAndroidLink('ANDROID_APP_DETECTED', { detected: false });
    return { ok: false, error: 'Bridge Android indisponivel' };
  }

  try {
    logTotemAndroidLink('ANDROID_APP_DETECTED', { detected: true });
    markViaAndroidTotemRuntime(config.companyId, config.totemSlug);
    logTotemAndroidLink('TOTEM_AUTO_CONFIG_STARTED', {
      companyId: config.companyId,
      totemId: config.totemId || null,
      totemSlug: config.totemSlug,
    });
    const rawResult = bridge.configureTotemFromLink(JSON.stringify(config));
    const parsed = typeof rawResult === 'string' && rawResult.trim() ? JSON.parse(rawResult) : { ok: true };
    if (parsed?.ok === false) {
      const error = String(parsed?.error || 'Falha ao configurar app Android');
      logTotemAndroidLink('TOTEM_AUTO_CONFIG_ERROR', { error }, 'error');
      return { ok: false, error };
    }
    logTotemAndroidLink('TOTEM_AUTO_CONFIG_SUCCESS', {
      companyId: config.companyId,
      totemId: config.totemId || null,
      totemSlug: config.totemSlug,
    });
    return { ok: true };
  } catch (err: any) {
    const error = String(err?.message || err || 'Falha ao configurar app Android');
    logTotemAndroidLink('TOTEM_AUTO_CONFIG_ERROR', { error }, 'error');
    return { ok: false, error };
  }
}

export function notifyAndroidTotemBound(config: AndroidTotemLinkConfig) {
  markViaAndroidTotemRuntime(config.companyId, config.totemSlug);
  const boundBridge = getAndroidTotemBoundBridge();
  if (!boundBridge) {
    return configureAndroidTotemFromLink(config);
  }

  try {
    logTotemAndroidLink('TOTEM_FINAL_URL_UPDATED_AFTER_BIND', {
      companyId: config.companyId,
      totemId: config.totemId || null,
      totemSlug: config.totemSlug,
      bridge: boundBridge.name,
    });
    const rawResult = boundBridge.fn(JSON.stringify(config));
    const parsed = typeof rawResult === 'string' && rawResult.trim() ? JSON.parse(rawResult) : { ok: true };
    if (parsed?.ok === false) {
      const error = String(parsed?.error || 'Falha ao atualizar URL final no app Android');
      logTotemAndroidLink('TOTEM_AUTO_CONFIG_ERROR', { error }, 'error');
      return { ok: false, error };
    }
    return { ok: true };
  } catch (err: any) {
    const error = String(err?.message || err || 'Falha ao atualizar URL final no app Android');
    logTotemAndroidLink('TOTEM_AUTO_CONFIG_ERROR', { error }, 'error');
    return { ok: false, error };
  }
}
