import { authHeadersFor, getDeviceId, getSession, setSession, type TotemDeviceSession } from './deviceStorage';
import { getTotemApiBaseUrl } from './apiBase';
import { isViaAndroidApp, logTotemAndroidLink, notifyAndroidTotemBound } from './androidTotemApp';

function apiUrl(path: string) {
  const base = getTotemApiBaseUrl().replace(/\/$/, '');
  return `${base}${path}`;
}

type JwtPayload = { exp?: number };

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join('')
    );
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

function needsRefresh(token: string): boolean {
  const payload = decodeJwtPayload(token);
  const exp = payload?.exp;
  if (!exp || typeof exp !== 'number') return true; // legacy tokens
  const msLeft = exp * 1000 - Date.now();
  return msLeft < 60_000;
}

function isAuthFailure(status: number) {
  return status === 401 || status === 403;
}

function buildTotemFinalUrl(companyId: string, slug: string) {
  if (typeof window === 'undefined') return `/totem/${encodeURIComponent(companyId)}/${encodeURIComponent(slug)}?viaApp=1`;
  return `${window.location.origin}/totem/${encodeURIComponent(companyId)}/${encodeURIComponent(slug)}?viaApp=1`;
}

const refreshInFlight = new Map<string, Promise<void>>();

async function recoverTotemSessionFromBinding(slug: string, session: TotemDeviceSession, deviceId: string): Promise<boolean> {
  const normalizedSlug = String(slug || '').trim();
  const companyId = String(session.companyId || '').trim();
  if (!normalizedSlug || !companyId || !deviceId) return false;

  logTotemAndroidLink('TOTEM_REFRESH_RECOVERY_STARTED', {
    companyId,
    totemSlug: normalizedSlug,
    deviceId,
  }, 'warn');

  try {
    const res = await fetch(apiUrl(`/api/public/totems/${encodeURIComponent(normalizedSlug)}/bind?recoverLockedSession=1`), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': deviceId,
      },
      body: JSON.stringify({ companyId, recoverLockedSession: true }),
    });

    if (!res.ok) {
      let message = `Falha ao recuperar sessão (${res.status})`;
      try {
        const err = await res.json();
        message = err?.message || err?.error || message;
      } catch {
        // ignore
      }
      logTotemAndroidLink('TOTEM_REFRESH_RECOVERY_FAILED', {
        companyId,
        totemSlug: normalizedSlug,
        status: res.status,
        message,
      }, 'warn');
      return false;
    }

    const data = await res.json();
    if (!data?.deviceToken || !data?.refreshToken) {
      logTotemAndroidLink('TOTEM_REFRESH_RECOVERY_FAILED', {
        companyId,
        totemSlug: normalizedSlug,
        reason: 'invalid_response',
      }, 'warn');
      return false;
    }

    const nextSession: TotemDeviceSession = {
      slug: normalizedSlug,
      deviceId: String(data.deviceId || deviceId),
      deviceToken: String(data.deviceToken),
      refreshToken: String(data.refreshToken),
      segment: String(data.segment || session.segment || ''),
      totemId: String(data.totemId || session.totemId || ''),
      companyId: String(data.companyId || companyId),
    };

    setSession(nextSession);

    if (isViaAndroidApp()) {
      notifyAndroidTotemBound({
        companyId: nextSession.companyId,
        totemId: nextSession.totemId,
        totemSlug: nextSession.slug,
        segment: nextSession.segment,
        deviceId: nextSession.deviceId,
        token: nextSession.deviceToken,
        refreshToken: nextSession.refreshToken,
        finalUrl: buildTotemFinalUrl(nextSession.companyId, nextSession.slug),
        displayMode: 'kiosk_portrait',
        safeMargin: '0',
        scale: '1',
        autoStart: true,
      });
    }

    logTotemAndroidLink('TOTEM_REFRESH_RECOVERY_SUCCESS', {
      companyId: nextSession.companyId,
      totemSlug: nextSession.slug,
      totemId: nextSession.totemId || null,
      deviceId: nextSession.deviceId,
    });
    return true;
  } catch (err: any) {
    logTotemAndroidLink('TOTEM_REFRESH_RECOVERY_ERROR', {
      companyId,
      totemSlug: normalizedSlug,
      error: String(err?.message || err || 'unknown_error'),
    }, 'error');
    return false;
  }
}

export async function refreshTotemSession(slug: string): Promise<void> {
  const normalizedSlug = String(slug || '').trim();
  if (!normalizedSlug) throw new Error('Slug inválido');

  const session = getSession(normalizedSlug);
  const deviceId = getDeviceId(normalizedSlug);
  if (!session?.refreshToken || !deviceId) throw new Error('Sessão ausente');

  const res = await fetch(apiUrl('/api/public/totems/refresh'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.refreshToken}`,
      'X-Device-Id': deviceId,
    },
    body: JSON.stringify({}),
  });

  if (!res.ok) {
    if (isAuthFailure(res.status)) {
      const recovered = await recoverTotemSessionFromBinding(normalizedSlug, session, deviceId);
      if (recovered) return;
    }

    let message = `Sessão inválida (${res.status})`;
    try {
      const err = await res.json();
      message = err?.message || message;
    } catch {
      // ignore
    }
    const e = new Error(message) as Error & { status?: number };
    (e as any).status = res.status;
    throw e;
  }

  const data = (await res.json()) as { deviceToken: string; refreshToken: string };
  if (!data?.deviceToken || !data?.refreshToken) throw new Error('Resposta inválida do servidor');

  setSession({
    ...session,
    deviceToken: data.deviceToken,
    refreshToken: data.refreshToken,
  });
}

export async function ensureFreshTotemAccessToken(slug: string): Promise<void> {
  const normalizedSlug = String(slug || '').trim();
  const session = getSession(normalizedSlug);
  if (!session?.deviceToken) return;

  if (!needsRefresh(session.deviceToken)) return;

  const existing = refreshInFlight.get(normalizedSlug);
  if (existing) return existing;

  const p = refreshTotemSession(normalizedSlug).finally(() => refreshInFlight.delete(normalizedSlug));
  refreshInFlight.set(normalizedSlug, p);
  return p;
}

export async function totemFetch(slug: string, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const normalizedSlug = String(slug || '').trim();
  await ensureFreshTotemAccessToken(normalizedSlug);

  const headers: Record<string, string> = {
    ...(init?.headers as any),
    ...(authHeadersFor(normalizedSlug) as any),
  };

  const res = await fetch(input, { ...init, headers });
  if (res.status !== 401) return res;

  // One retry after refresh/recovery.
  try {
    await refreshTotemSession(normalizedSlug);
  } catch {
    return res;
  }

  const retryHeaders: Record<string, string> = {
    ...(init?.headers as any),
    ...(authHeadersFor(normalizedSlug) as any),
  };

  return fetch(input, { ...init, headers: retryHeaders });
}
