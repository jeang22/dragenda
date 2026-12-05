import { idbGetKv, idbPutKv } from './idb';

export type KvCacheOptions = {
  maxAgeMs?: number;
};

export function buildKvKey(parts: Array<string | undefined | null>) {
  return parts
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .join(':');
}

export async function kvGetJson<T = any>(key: string, opts?: KvCacheOptions): Promise<T | null> {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) return null;

  const rec = await idbGetKv<T>(normalizedKey);
  if (!rec) return null;

  if (opts?.maxAgeMs && Number.isFinite(opts.maxAgeMs)) {
    const savedAtMs = Date.parse(String((rec as any)?.savedAt || ''));
    if (Number.isFinite(savedAtMs)) {
      const age = Date.now() - savedAtMs;
      if (age > Number(opts.maxAgeMs)) return null;
    }
  }

  return (rec as any)?.value ?? null;
}

export async function kvSetJson(key: string, value: any): Promise<void> {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) return;
  await idbPutKv({ key: normalizedKey, value, savedAt: new Date().toISOString() });
}
