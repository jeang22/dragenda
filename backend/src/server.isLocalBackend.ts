import { env } from './config/env';

export const isLocalBackend = (() => {
  const base = String(env.baseUrl || '').toLowerCase();
  const host = String(env.host || '').toLowerCase();
  return (
    base.includes('localhost') ||
    base.includes('127.0.0.1') ||
    base.includes('0.0.0.0') ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0'
  );
})();
// NOTE: allow localhost dev origins whenever the backend itself is running locally,
// even if NODE_ENV=production (common when testing prod-like configs on a dev machine).
// In a real VPS/baseUrl environment, this stays strict.
export const devAllowlist = env.nodeEnv === 'production' && !isLocalBackend
  ? []
  : [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5174',
      'http://localhost:4173',
      'http://127.0.0.1:4173',
    ];
export const defaultAllowlist = [env.vitePublicUrl, ...devAllowlist].filter(Boolean);
