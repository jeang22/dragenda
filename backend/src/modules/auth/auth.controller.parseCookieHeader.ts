import { Request } from 'express';

export function parseCookieHeader(raw: unknown): Record<string, string> {
  const cookies: Record<string, string> = {};
  String(raw || '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx <= 0) return;
      const key = part.slice(0, idx).trim();
      const value = part.slice(idx + 1).trim();
      if (!key) return;
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    });
  return cookies;
}
export function readAuthCookie(req: Request, name: string) {
  return parseCookieHeader(req.headers.cookie)[name] || '';
}
