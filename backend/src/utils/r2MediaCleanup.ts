import { deleteObject, type R2Config } from './r2Client';
import { getCompanyR2Account } from '../services/r2Router.service';
import { appLogger } from '../infra/logger';

export type R2Pointer = {
  companyId: string;
  key: string;
};

function stripQueryAndHash(url: string): string {
  return url.split('#')[0].split('?')[0];
}

function normalizeCompanyId(value: string): string {
  return String(value || '').trim().toLowerCase();
}

function normalizeKey(value: string): string {
  return String(value || '').trim().replace(/^\/+/, '');
}

function tryParseProxyUrl(raw: string): R2Pointer | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // Matches:
  //  - /api/public/media/:companyId/<tail>
  //  - https://host/api/public/media/:companyId/<tail>
  const match = s.match(/(?:^|https?:\/\/[^/]+)\/api\/public\/media\/([^/]+)\/(.+)$/i);
  if (!match) return null;

  const companyId = normalizeCompanyId(decodeURIComponent(match[1] || ''));
  const tailRaw = String(match[2] || '').replace(/^\/+/, '');
  if (!companyId || !tailRaw) return null;

  const tail = tailRaw
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })
    .join('/');

  const key = normalizeKey(tail.startsWith(`${companyId}/`) ? tail : `${companyId}/${tail}`);
  if (!key.toLowerCase().startsWith(`${companyId}/`)) return null;

  return { companyId, key };
}

function tryParseRawKey(raw: string): R2Pointer | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // Don't treat full URLs as keys.
  if (/^[a-z]+:\/\//i.test(s)) return null;
  if (/^(data:|blob:)/i.test(s)) return null;

  const key = normalizeKey(s);
  if (!key.includes('/')) return null;

  const companyId = normalizeCompanyId(key.split('/')[0]);
  if (!companyId) return null;
  if (!key.toLowerCase().startsWith(`${companyId}/`)) return null;

  return { companyId, key };
}

function tryParseDirectR2Url(raw: string, r2Config?: R2Config): R2Pointer | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) return null;

  const clean = stripQueryAndHash(s);

  // If we have a known publicBaseUrl, prefer it (fast & reliable)
  if (r2Config?.publicBaseUrl) {
    const base = String(r2Config.publicBaseUrl).replace(/\/+$/, '');
    if (base && clean.toLowerCase().startsWith(base.toLowerCase() + '/')) {
      const key = normalizeKey(clean.slice(base.length + 1));
      const companyId = normalizeCompanyId(key.split('/')[0]);
      if (companyId && key.toLowerCase().startsWith(`${companyId}/`)) return { companyId, key };
    }
  }

  // If we have endpoint + bucket, match that format: <endpoint>/<bucket>/<key>
  if (r2Config?.endpoint && r2Config?.bucket) {
    const endpoint = String(r2Config.endpoint).replace(/\/+$/, '');
    const bucket = String(r2Config.bucket).replace(/^\/+/, '').replace(/\/+$/, '');
    const prefix = `${endpoint}/${bucket}/`;
    if (clean.toLowerCase().startsWith(prefix.toLowerCase())) {
      const key = normalizeKey(clean.slice(prefix.length));
      const companyId = normalizeCompanyId(key.split('/')[0]);
      if (companyId && key.toLowerCase().startsWith(`${companyId}/`)) return { companyId, key };
    }
  }

  // Fallback: parse path and try to remove leading bucket
  try {
    const u = new URL(clean);
    const path = normalizeKey(u.pathname);

    let keyCandidate = path;
    if (r2Config?.bucket) {
      const bucket = String(r2Config.bucket).replace(/^\/+/, '').replace(/\/+$/, '');
      if (bucket && keyCandidate.toLowerCase().startsWith(bucket.toLowerCase() + '/')) {
        keyCandidate = keyCandidate.slice(bucket.length + 1);
      }
    }

    const key = normalizeKey(keyCandidate);
    const companyId = normalizeCompanyId(key.split('/')[0]);
    if (companyId && key.toLowerCase().startsWith(`${companyId}/`)) return { companyId, key };
  } catch {
    // ignore
  }

  return null;
}

export function extractR2Pointer(value: unknown, opts?: { r2Config?: R2Config }): R2Pointer | null {
  if (typeof value !== 'string') return null;
  const raw = String(value || '').trim();
  if (!raw) return null;

  return (
    tryParseProxyUrl(raw) ||
    tryParseRawKey(raw) ||
    tryParseDirectR2Url(raw, opts?.r2Config)
  );
}

export function extractR2PointersFromJson(value: unknown, opts?: { r2Config?: R2Config }): R2Pointer[] {
  const pointers: R2Pointer[] = [];
  const visited = new Set<any>();

  const walk = (node: any) => {
    if (node == null) return;
    if (typeof node === 'string') {
      const p = extractR2Pointer(node, opts);
      if (p) pointers.push(p);
      return;
    }

    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    for (const key of Object.keys(node)) {
      walk((node as any)[key]);
    }
  };

  walk(value);

  // Dedup
  const uniq = new Map<string, R2Pointer>();
  for (const p of pointers) {
    const id = `${p.companyId}|${p.key}`;
    if (!uniq.has(id)) uniq.set(id, p);
  }
  return Array.from(uniq.values());
}

export async function deleteR2PointersBestEffort(pointers: R2Pointer[]): Promise<{ deleted: number; errors: number }> {
  if (!Array.isArray(pointers) || pointers.length === 0) return { deleted: 0, errors: 0 };

  const byCompany = new Map<string, Set<string>>();
  for (const p of pointers) {
    const companyId = normalizeCompanyId(p.companyId);
    const key = normalizeKey(p.key);
    if (!companyId || !key) continue;
    if (!key.toLowerCase().startsWith(`${companyId}/`)) continue;

    const set = byCompany.get(companyId) ?? new Set<string>();
    set.add(key);
    byCompany.set(companyId, set);
  }

  let deleted = 0;
  let errors = 0;

  for (const [companyId, keys] of byCompany.entries()) {
    let r2Config: R2Config;
    try {
      r2Config = await getCompanyR2Account(companyId);
    } catch (e: any) {
      errors += keys.size;
      appLogger.warn('[R2 CLEANUP] Falha ao resolver conta R2 da empresa', companyId, e?.message || e);
      continue;
    }

    for (const key of keys) {
      try {
        await deleteObject(key, r2Config);
        deleted += 1;
      } catch (e: any) {
        errors += 1;
        appLogger.warn('[R2 CLEANUP] Falha ao deletar objeto', { companyId, key, err: e?.message || e });
      }
    }
  }

  return { deleted, errors };
}
