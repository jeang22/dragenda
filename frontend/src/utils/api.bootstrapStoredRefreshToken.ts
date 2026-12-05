import { getAuthRefreshToken, setAuthRefreshToken, setAuthToken } from '@/services/authStorage';
import axios from 'axios';

export const envBase = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
export const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
export const isEnvHttp = envBase?.startsWith('http://');
export const envWithApi = envBase ? (envBase.endsWith('/api') ? envBase : `${envBase}/api`) : undefined;
// If the page is HTTPS but the env points to HTTP, use the Vite proxy (/api) to avoid mixed content.
// Otherwise, talk directly to the backend, ensuring we always include the /api prefix.
// In development, prefer same-origin + Vite proxy to avoid cross-host/proxy issues.
// Production default: prefer same-origin (/api) when VITE_API_URL is not set.
// This matches typical nginx setups (frontend + reverse proxy to backend) and
// avoids accidentally pointing browsers to their own localhost.
export const API_BASE_URL = import.meta.env.DEV ? '/api' : isHttpsPage && isEnvHttp ? '/api' : envWithApi || '/api';
export const configuredApiTimeout = Number(import.meta.env.VITE_API_TIMEOUT_MS || 90_000);
export const DEFAULT_TIMEOUT = Number.isFinite(configuredApiTimeout) && configuredApiTimeout > 0 ? configuredApiTimeout : 90_000;
export const AUTH_TRANSPORT_HEADER = 'X-Auth-Transport';
export let refreshInFlight: Promise<string | null> | null = null;
export let bootstrapRefreshInFlight: Promise<boolean> | null = null;
export let lastBootstrapRefreshAttemptAt = 0;
export const BOOTSTRAP_REFRESH_RETRY_MS = 60_000;
export async function bootstrapStoredRefreshToken(accessToken: string): Promise<boolean> {
  if (getAuthRefreshToken()) return true;
  if (bootstrapRefreshInFlight) return bootstrapRefreshInFlight;

  const now = Date.now();
  if (now - lastBootstrapRefreshAttemptAt < BOOTSTRAP_REFRESH_RETRY_MS) return false;
  lastBootstrapRefreshAttemptAt = now;

  bootstrapRefreshInFlight = (async () => {
    try {
      const response = await axios({
        url: `${API_BASE_URL}/auth/session/bootstrap`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [AUTH_TRANSPORT_HEADER]: 'cookie',
          Authorization: `Bearer ${accessToken}`,
        },
        withCredentials: true,
        timeout: DEFAULT_TIMEOUT,
      });

      const payload: any = response?.data;
      if (!payload?.success) return false;

      if (payload.refreshToken) {
        setAuthRefreshToken(String(payload.refreshToken));
      }
      return true;
    } catch {
      return false;
    } finally {
      bootstrapRefreshInFlight = null;
    }
  })();

  return bootstrapRefreshInFlight;
}
export async function refreshStoredAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const refreshToken = getAuthRefreshToken();

      const response = await axios({
        url: `${API_BASE_URL}/auth/refresh`,
        method: 'POST',
        data: refreshToken ? { refreshToken } : {},
        headers: { 'Content-Type': 'application/json', [AUTH_TRANSPORT_HEADER]: 'cookie' },
        withCredentials: true,
        timeout: DEFAULT_TIMEOUT,
      });

      const payload: any = response?.data;
      if (!payload?.success) return null;

      if (!payload.token) return '__cookie__';

      setAuthToken(String(payload.token));
      if (payload.refreshToken) {
        setAuthRefreshToken(String(payload.refreshToken));
      }

      return String(payload.token);
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}
export function getApiBaseUrl() {
  return API_BASE_URL;
}
