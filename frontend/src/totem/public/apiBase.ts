export function getTotemApiBaseUrl(): string {
  const env = String((import.meta as any)?.env?.VITE_API_URL || '').trim();

  try {
    if ((import.meta as any)?.env?.DEV && env && typeof window !== 'undefined' && window.location) {
      const parsed = new URL(env);
      const envHost = parsed.hostname.toLowerCase();
      const appPort = String(window.location.port || '').trim();
      const envIsLocalBackend = envHost === 'localhost' || envHost === '127.0.0.1' || envHost === '0.0.0.0';
      const appIsViteServer = appPort === '5173';
      if (envIsLocalBackend && appIsViteServer) return '';
    }
  } catch {
    // ignore
  }

  // In dev, prefer same-origin so Vite's /api proxy handles backend calls.
  // This avoids browser CORS when .env points to a local backend.
  try {
    if ((import.meta as any)?.env?.DEV) {
      if (!env) return '';
      const parsed = new URL(env);
      const host = parsed.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return '';
      return env;
    }
  } catch {
    try {
      if ((import.meta as any)?.env?.DEV) return '';
    } catch {
      // ignore
    }
  }

  // If production or a remote backend was explicitly configured, respect it.
  if (env) return env;

  // Same-origin on the production app domain. Nginx proxies /api to backend.
  try {
    if (typeof window !== 'undefined' && window.location) {
      const host = String(window.location.hostname || '').toLowerCase();
      if (host === 'app.viaapp.digital') return '';
    }
  } catch {
    // ignore
  }

  return '';
}
