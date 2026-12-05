import { createManagedRateLimit } from '../../infra/rateLimit';

export function getIpKey(req: any): string {
  const xff = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0]?.trim();
  return xff || String(req?.ip || req?.connection?.remoteAddress || '').trim() || 'unknown_ip';
}
export const publicAuthLimiter = createManagedRateLimit({
  scope: 'public_auth:agenda',
  windowMs: 15 * 60 * 1000,
  // Keep conservative defaults; protects most brute-force attempts.
  // Do not expose whether identifier exists.
  max: 20,
  message: { success: false, message: 'Credenciais inválidas.' },
});
export const publicAuthIdentifierLimiter = createManagedRateLimit({
  scope: 'public_auth:agenda_identifier',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Credenciais inválidas.' },
});
export const publicAgendaWriteLimiter = createManagedRateLimit({
  scope: 'public_write:agenda',
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});
export function normalizeEtagToken(value: string): string {
  return String(value || '')
    .trim()
    .replace(/^W\//i, '')
    .replace(/^"|"$/g, '');
}
export function buildWeakEtag(parts: Array<string | number | null | undefined>): string {
  const normalized = parts
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(':');
  // Keep it stable and non-sensitive: based on identifiers + timestamps.
  return `W/"${normalized}"`;
}
export function ifNoneMatchHasEtag(ifNoneMatchHeader: unknown, currentEtag: string): boolean {
  const header = String(ifNoneMatchHeader || '').trim();
  if (!header) return false;
  if (header === '*') return true;

  const target = normalizeEtagToken(currentEtag);
  const tokens = header
    .split(',')
    .map((t) => normalizeEtagToken(t))
    .filter(Boolean);
  return tokens.includes(target);
}
export function setPublicMustRevalidateCacheHeaders(res: any, etag?: string | null) {
  // We want fast revalidation (ETag/304) and avoid stale content.
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  if (etag) res.setHeader('ETag', etag);
}
export function setNoStore(res: any) {
  // Critical / real-time endpoints must never be cached (browser/proxy/CDN).
  res.setHeader('Cache-Control', 'no-store');
}
