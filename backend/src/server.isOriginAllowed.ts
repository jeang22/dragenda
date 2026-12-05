

export function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '');
}
export function isOriginAllowed(allowlist: string[], requestOrigin: string): boolean {
  const origin = normalizeOrigin(requestOrigin);
  if (!origin) return false;

  let parsed: URL | null = null;
  try {
    parsed = new URL(origin);
  } catch {
    parsed = null;
  }

  for (const rawRule of allowlist) {
    const rule = normalizeOrigin(rawRule);
    if (!rule) continue;
    if (rule === origin) return true;

    // Support basic wildcard subdomains, ex:
    // - https://*.seudominio.com
    // - *.seudominio.com (any protocol)
    if (rule.includes('*')) {
      if (!parsed) continue;

      // Protocol-specific rule
      const protocolMatch = /^(https?:)\/\/\*\.(.+)$/i.exec(rule);
      if (protocolMatch) {
        const wantedProtocol = protocolMatch[1].toLowerCase();
        const wantedBase = protocolMatch[2].toLowerCase();
        if (parsed.protocol.toLowerCase() !== wantedProtocol) continue;
        const host = parsed.hostname.toLowerCase();
        if (host === wantedBase) continue; // requires a subdomain
        if (host.endsWith(`.${wantedBase}`)) return true;
        continue;
      }

      // Any-protocol rule
      const anyProtoMatch = /^\*\.(.+)$/i.exec(rule);
      if (anyProtoMatch) {
        const wantedBase = anyProtoMatch[1].toLowerCase();
        const host = parsed.hostname.toLowerCase();
        if (host === wantedBase) continue; // requires a subdomain
        if (host.endsWith(`.${wantedBase}`)) return true;
        continue;
      }
    }
  }

  return false;
}
export function isPrivateHostname(hostname: string): boolean {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1') return true;

  // Basic RFC1918 ranges for IPv4
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  const m = /^172\.(\d{1,3})\./.exec(h);
  if (m) {
    const second = Number(m[1]);
    if (Number.isFinite(second) && second >= 16 && second <= 31) return true;
  }
  return false;
}
export function isPrivateDevOrigin(origin: string): boolean {
  try {
    const parsed = new URL(normalizeOrigin(origin));
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    if (!isPrivateHostname(parsed.hostname)) return false;
    const port = Number(parsed.port || (protocol === 'https:' ? 443 : 80));
    return port === 5173 || port === 5174 || port === 4173;
  } catch {
    return false;
  }
}
export const corsAllowlist = String(process.env.CORS_ALLOW_ORIGINS || '')
  .split(',')
  .map((s) => normalizeOrigin(s))
  .filter(Boolean);
