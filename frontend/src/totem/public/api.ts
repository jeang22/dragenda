import { getSession } from './deviceStorage';
import { getTotemApiBaseUrl } from './apiBase';
import { totemFetch } from './authFetch';

function apiUrl(path: string) {
  const base = getTotemApiBaseUrl().replace(/\/$/, '');
  return `${base}${path}`;
}

function isOffline(): boolean {
  try {
    // navigator.onLine pode ser undefined em alguns contexts (SSR/testes)
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

function offlineError(message: string) {
  const e = new Error(message) as Error & { offline?: boolean; status?: number };
  e.offline = true;
  // Mantém compat com tratamentos existentes (401/403/423 são auth). Offline = 0.
  e.status = 0;
  return e;
}

export type TotemBootstrapApiResponse = {
  configVersion: string;
  mediaVersion: string;
  queueVersion?: string;
  bootstrapVersion?: string;
  httpStatus?: number;
  notModified?: boolean;
  payload: {
    config: any;
    pages: any[];
    [k: string]: any;
  };
  mediaUrls?: string[];
};

export type TotemPagesByCompanyApiResponse = {
  pages: any[];
  config: any;
  slug?: string | null;
  segment?: string | null;
  queueSession?: {
    status: 'OPEN' | 'CLOSED';
    message?: string | null;
  };
};

export type TotemPagesByCompanyAndSlugApiResponse = {
  pages: any[];
  config: any;
  slug?: string | null;
  segment?: string | null;
  queueSession?: {
    status: 'OPEN' | 'CLOSED';
    message?: string | null;
  };
};

// GET /api/public/totems/:companyId/pages (public)
export async function fetchPagesByCompany(companyId: string): Promise<TotemPagesByCompanyApiResponse> {
  const normalizedCompanyId = String(companyId || '').trim();
  if (!normalizedCompanyId) throw new Error('CompanyId inválido');

  if (isOffline()) throw offlineError('Sem internet. Não foi possível carregar o totem.');

  // NOTE: usamos um path não ambíguo para não conflitar com /api/public/totems/:slug/pages (secure)
  const res = await fetch(apiUrl(`/api/public/company/${encodeURIComponent(normalizedCompanyId)}/totem/pages`), {
    method: 'GET',
    cache: 'no-store',
  });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.error || err?.message || `Falha ao carregar páginas (HTTP ${res.status}).`);
  }

  return (await res.json()) as TotemPagesByCompanyApiResponse;
}

// GET /api/public/totems/:companyId/:slug/pages (public)
// Usado para links públicos não ambíguos quando a empresa tem múltiplos totens.
export async function fetchPagesByCompanyAndSlug(companyId: string, slug: string): Promise<TotemPagesByCompanyAndSlugApiResponse> {
  const normalizedCompanyId = String(companyId || '').trim();
  const normalizedSlug = String(slug || '').trim();
  if (!normalizedCompanyId) throw new Error('CompanyId inválido');
  if (!normalizedSlug) throw new Error('Slug inválido');

  if (isOffline()) throw offlineError('Sem internet. Não foi possível carregar o totem.');

  const res = await fetch(
    apiUrl(`/api/public/totems/${encodeURIComponent(normalizedCompanyId)}/${encodeURIComponent(normalizedSlug)}/pages`),
    {
      method: 'GET',
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.error || err?.message || `Falha ao carregar páginas (HTTP ${res.status}).`);
  }

  return (await res.json()) as TotemPagesByCompanyAndSlugApiResponse;
}

export async function activateTotem(
  slug: string,
  payload: { deviceId: string; companyId?: string }
) {
  if (isOffline()) throw offlineError('Sem internet. Não foi possível ativar o totem.');

  const response = await fetch(apiUrl(`/api/public/totems/${encodeURIComponent(slug)}/bind`), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Device-Id': payload.deviceId },
    body: JSON.stringify({ companyId: payload.companyId, recoverLockedSession: true }),
  });

  if (!response.ok) {
    const err = await safeJson(response);
    const e = new Error(err?.message || 'Falha ao ativar totem') as Error & { status?: number };
    e.status = response.status;
    throw e;
  }

  return response.json();
}

export async function validateSession(slug: string) {
  const session = getSession(slug);
  if (!session?.deviceToken) throw new Error('Sem deviceToken');

  // Sem internet: não tenta nem bater no servidor (evita spam no console e mantém o totem rodando).
  if (isOffline()) throw offlineError('Sem internet (validando sessão em modo offline).');

  const response = await totemFetch(
    slug,
    apiUrl(`/api/public/totems/${encodeURIComponent(slug)}/session`),
    { headers: { 'Content-Type': 'application/json' } }
  );

  if (!response.ok) {
    const err = await safeJson(response);
    const message = err?.message || `Sessão inválida (${response.status})`;
    const e = new Error(message) as Error & { status?: number };
    (e as any).status = response.status;
    throw e;
  }

  return response.json();
}

// GET /api/public/totems/:slug/bootstrap (secure)
// Fallback: /api/public/totems/:slug/pages (secure) ou /api/public/totems/:companyId/:slug/pages (public)
export async function fetchBootstrap(params: {
  slug: string;
  companyId?: string;
  useSecureSlugEndpoint?: boolean;
  configVersion?: string;
  mediaVersion?: string;
  queueVersion?: string;
  bootstrapVersion?: string;
}): Promise<TotemBootstrapApiResponse> {
  const slug = String(params.slug || '').trim();
  const companyId = String(params.companyId || '').trim();

  if (!slug) throw new Error('Slug inválido');

  // Offline: deixa o TotemRuntimeContext cair no cache (IDB) sem disparar requests.
  if (isOffline()) throw offlineError('Sem internet (bootstrap em modo offline).');

  const canUseSecure = !!params.useSecureSlugEndpoint && !!getSession(slug)?.deviceToken;

  // Novo contrato
  if (canUseSecure) {
    const headers: Record<string, string> = {};
    const configVersion = String(params.configVersion || '').trim();
    const mediaVersion = String(params.mediaVersion || '').trim();
    const queueVersion = String(params.queueVersion || '').trim();
    const bootstrapVersion = String(params.bootstrapVersion || '').trim();
    if (configVersion) headers['X-Totem-Config-Version'] = configVersion;
    if (mediaVersion) headers['X-Totem-Media-Version'] = mediaVersion;
    if (queueVersion) headers['X-Totem-Queue-Version'] = queueVersion;
    if (bootstrapVersion) headers['X-Totem-Bootstrap-Version'] = bootstrapVersion;

    const res = await totemFetch(slug, apiUrl(`/api/public/totems/${encodeURIComponent(slug)}/bootstrap`), {
      method: 'GET',
      cache: 'no-store',
      headers,
    });

    if (res.status === 304) {
      return {
        configVersion: res.headers.get('X-Totem-Config-Version') || configVersion,
        mediaVersion: res.headers.get('X-Totem-Media-Version') || mediaVersion,
        queueVersion: res.headers.get('X-Totem-Queue-Version') || undefined,
        bootstrapVersion: res.headers.get('X-Totem-Bootstrap-Version') || undefined,
        httpStatus: res.status,
        notModified: true,
        payload: { config: null, pages: [] },
      };
    }

    if (res.ok) {
      const body = (await res.json()) as TotemBootstrapApiResponse;
      return { ...body, httpStatus: res.status };
    }
  }

  // Legacy seguro
  if (canUseSecure) {
    const res = await totemFetch(slug, apiUrl(`/api/public/totems/${encodeURIComponent(slug)}/pages`), {
      method: 'GET',
      cache: 'no-store',
    });

    if (!res.ok) {
      const err = await safeJson(res);
      throw new Error(err?.message || `Falha ao carregar páginas (${res.status})`);
    }

    const data = await res.json();
    return {
      configVersion: 'legacy',
      mediaVersion: 'legacy',
      payload: { config: data?.config ?? null, pages: Array.isArray(data?.pages) ? data.pages : [] },
    };
  }

  // Legacy público
  if (!companyId) throw new Error('CompanyId não informado');

  const res = await fetch(
    apiUrl(`/api/public/totems/${encodeURIComponent(companyId)}/${encodeURIComponent(slug)}/pages`),
    { method: 'GET', cache: 'no-store' }
  );

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.error || err?.message || `Falha ao carregar páginas (${res.status})`);
  }

  const data = await res.json();
  return {
    configVersion: 'legacy',
    mediaVersion: 'legacy',
    payload: { config: data?.config ?? null, pages: Array.isArray(data?.pages) ? data.pages : [] },
  };
}

export async function safeJson(res: Response) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}
