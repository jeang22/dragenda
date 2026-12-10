import { AxiosRequestConfig } from 'axios';

export const AUTH_REQUIRED_EVENT = 'studiotime:authRequired';
export let lastAuthRequiredAt = 0;
export const AUTH_REQUIRED_THROTTLE_MS = 15_000;
export function emitAuthRequired(payload: { status?: number; endpoint: string; method?: AxiosRequestConfig['method'] }) {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastAuthRequiredAt < AUTH_REQUIRED_THROTTLE_MS) return;
  lastAuthRequiredAt = now;
  try {
    window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT, { detail: payload }));
  } catch {
    // ignore
  }
}
