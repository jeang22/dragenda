import axios from 'axios';
import { getAuthRefreshToken, getAuthToken } from '@/services/authStorage';
import { appLogger } from '@/utils/logger';
import { ApiCallOptions } from './api.types';
import { API_BASE_URL, AUTH_TRANSPORT_HEADER, DEFAULT_TIMEOUT, bootstrapStoredRefreshToken, refreshStoredAccessToken } from './api.bootstrapStoredRefreshToken';
import { cache } from './api.clearApiCache';
import { emitAuthRequired } from './api.emitAuthRequired';
import { apiMockHandler } from './api.setApiMockHandler';
import { ApiError, CACHE_TTL, MAX_RETRIES, RETRY_DELAY, getCacheKey, isDev, shouldTriggerAuthRequired, sleep } from './api.shared';
export { ApiError } from './api.shared';
export { AUTH_REQUIRED_EVENT } from './api.emitAuthRequired';
export type { ApiCallOptions, ApiMockHandler } from './api.types';
export { setApiMockHandler } from './api.setApiMockHandler';
export { getApiBaseUrl } from './api.bootstrapStoredRefreshToken';
export { clearApiCache } from './api.clearApiCache';

export async function apiCall<T = unknown>({
  endpoint,
  method = 'GET',
  data,
  headers: customHeaders = {},
  params,
  timeout = DEFAULT_TIMEOUT,
  signal,
  useCache = false,
  retry = false,
  maxRetries = MAX_RETRIES,
  isFormData = false
}: ApiCallOptions<T>): Promise<T> {
  if (apiMockHandler) {
    const mocked = await apiMockHandler({ endpoint, method, data, headers: customHeaders, params, timeout, useCache, retry, maxRetries, isFormData });
    if (typeof mocked !== 'undefined') {
      return mocked as T;
    }
  }

  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  // Auth endpoints can be either global (/auth/*) or module-scoped (/<module>/auth/*).
  const isAuthEndpoint = normalizedEndpoint.includes('/auth/');

  if (method === 'GET' && useCache) {
    const cached = cache.get(getCacheKey(normalizedEndpoint, params));
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      if (isDev) appLogger.log('[api] cache hit', normalizedEndpoint);
      return cached.data as T;
    }
  }

  const token = getAuthToken();
  if (token && !isAuthEndpoint && !getAuthRefreshToken()) {
    await bootstrapStoredRefreshToken(token);
  }

  const headers: Record<string, string> = { ...customHeaders };
  if (isAuthEndpoint && !headers[AUTH_TRANSPORT_HEADER]) {
    headers[AUTH_TRANSPORT_HEADER] = 'cookie';
  }

  if (!isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  // If caller explicitly provided Authorization (ex: public agenda customer token), do not override it.
  // Also avoid attaching Authorization automatically to login/auth endpoints.
  if (token && !headers.Authorization && !isAuthEndpoint) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (isDev) {
    appLogger.log(`[api] ${method} ${API_BASE_URL}${normalizedEndpoint}`);
  }

  let attempt = 0;
  const attempts = retry ? maxRetries : 1;
  let lastError: unknown;
  let lastBackendMessage: unknown;
  let didRefreshToken = false;

  while (attempt < attempts) {
    try {
      const response = await axios({
        url: `${API_BASE_URL}${normalizedEndpoint}`,
        method,
        data,
        headers,
        params,
        timeout,
        signal,
        withCredentials: true,
      });

      // Alguns gateways/serviços respondem HTTP 200 com um envelope de erro
      // (ex: { httpError: false, httpStatus: 200, code: 403, ... }).
      // Padroniza para o fluxo de erro normal.
      const payload: any = response?.data;
      const isObject = !!payload && typeof payload === 'object' && !Array.isArray(payload);
      const looksLikeErrorEnvelope =
        isObject &&
        (payload.httpError !== undefined || payload.httpStatus !== undefined || payload.httpStatusText !== undefined || payload.success === false);
      const code = Number(isObject ? payload.code : NaN);
      if (looksLikeErrorEnvelope && Number.isFinite(code) && code >= 400) {
        const message =
          typeof payload?.message === 'string' && payload.message
            ? payload.message
            : typeof payload?.error === 'string' && payload.error
              ? payload.error
              : 'Erro na API';
        throw new ApiError(message, {
          status: code,
          data: payload,
          endpoint,
          method,
        });
      }

      if (method === 'GET' && useCache) {
        cache.set(getCacheKey(normalizedEndpoint, params), { data: response.data, timestamp: Date.now() });
      }

      return response.data as T;
    } catch (error) {
      lastError = error;

      // Se já foi normalizado para ApiError (ex: envelope HTTP 200), não faz retry.
      if (error instanceof ApiError) {
        break;
      }
      const status = (error as { response?: { status?: number } }).response?.status;
      const backendPayload = (error as any)?.response?.data;
      lastBackendMessage = backendPayload?.message ?? backendPayload?.error;

      const errorCode = String((error as any)?.code || '');
      const errorName = String((error as any)?.name || '');
      const errorMessage = String((error as any)?.message || '');
      const isCanceled = errorCode === 'ERR_CANCELED' || errorName === 'CanceledError' || /canceled/i.test(errorMessage);
      const isTimeout = errorCode === 'ECONNABORTED' || /timeout/i.test(errorMessage);

      // Auth handling: backend uses 401 when token missing and 403 when token inválido.
      // Avoid logging out on generic 403 (role/permissions) unless it explicitly indicates an invalid token.
      if (typeof window !== 'undefined') {
        const hasToken = !!token;
        const shouldAttemptCookieRefresh = status === 401 && !isAuthEndpoint;

        if (
          (hasToken || shouldAttemptCookieRefresh) &&
          !didRefreshToken &&
          !isAuthEndpoint &&
          shouldTriggerAuthRequired(status, lastBackendMessage)
        ) {
          const refreshedToken = await refreshStoredAccessToken();
          if (refreshedToken) {
            if (refreshedToken === '__cookie__') {
              delete headers.Authorization;
            } else {
              headers.Authorization = `Bearer ${refreshedToken}`;
            }
            didRefreshToken = true;
            continue;
          }
        }
        // UX: sugerir re-login quando a sessão/token não é mais aceito.
        // Não faz logout automático (requisito), só sinaliza para a UI.
        if (hasToken && !isAuthEndpoint && shouldTriggerAuthRequired(status, lastBackendMessage)) {
          emitAuthRequired({ status, endpoint: normalizedEndpoint, method });
        }

        // Billing handling: allow modules to handle in-app redirection when backend requires payment.
        if (status === 402 && hasToken && !isAuthEndpoint) {
          try {
            const payload = backendPayload as any;
            const code = String(payload?.code || 'PAYMENT_REQUIRED');
            const message =
              typeof payload?.message === 'string' && payload.message
                ? payload.message
                : code === 'TRIAL_ENDED'
                  ? 'Seu período de teste acabou. Para continuar usando o sistema, ative um plano.'
                  : 'Acesso bloqueado. Pagamento necessário para continuar.';

            const billing = payload?.billing;
            const ev = new CustomEvent('studiotime:billingBlocked', {
              detail: { code, message, billing, status },
              cancelable: true,
            });

            const shouldFallbackRedirect = window.dispatchEvent(ev);
            if (!shouldFallbackRedirect) {
              // A module handled navigation; stop further processing for this request.
              throw error;
            }

            // Fallback: try to send the user to a plans screen.
            const path = window.location.pathname || '';
            const isAlreadyOnPlano = path.includes('/plano') || path.includes('/planos');
            if (isAlreadyOnPlano) throw error;

            if (path === '/painel' || path.startsWith('/painel/')) {
              window.location.href = '/painel/plano';
              throw error;
            }
          } catch {
            // ignore
          }
        }

        // IMPORTANT: do NOT auto-logout.
        // The user must only be logged out when explicitly clicking "Sair".
        // So on 401/invalid token, we keep the stored session and let callers show an error.
      }

      const shouldRetry = !status || status >= 500 || status === 429;

      // Do not retry when the request was canceled (navigation/StrictMode) or timed out.
      // Retrying timeouts tends to amplify backend slowness and causes duplicate logs in dev.
      if (isCanceled || isTimeout) {
        break;
      }

      if (!shouldRetry || attempt === attempts - 1) {
        break;
      }

      attempt += 1;
      if (isDev) appLogger.warn(`[api] retry ${attempt}/${attempts}`);
      await sleep(RETRY_DELAY * attempt);
    }
  }

  if (isDev) {
    const errorCode = String((lastError as any)?.code || '');
    const errorName = String((lastError as any)?.name || '');
    const errorMessage = String((lastError as any)?.message || '');
    const isCanceled = errorCode === 'ERR_CANCELED' || errorName === 'CanceledError' || /canceled/i.test(errorMessage);
    if (!isCanceled) {
      if (lastBackendMessage) {
        appLogger.error('[api] request failed', { message: lastBackendMessage, error: lastError });
      } else {
        appLogger.error('[api] request failed', lastError);
      }
    }
  }

  if (lastError instanceof ApiError) {
    throw lastError;
  }

  if (lastError instanceof Error) {
    const status = (lastError as any)?.response?.status;
    const data = (lastError as any)?.response?.data;

    // Prefer backend-provided message when available
    const message =
      lastBackendMessage && typeof lastBackendMessage === 'string'
        ? lastBackendMessage
        : String(lastError.message || 'Erro desconhecido na API');

    throw new ApiError(message, {
      status,
      data,
      endpoint,
      method,
      cause: lastError,
    });
  }

  const fallbackMessage = typeof lastBackendMessage === 'string' && lastBackendMessage ? lastBackendMessage : 'Erro desconhecido na API';
  throw new ApiError(fallbackMessage, { endpoint, method, cause: lastError });
}
