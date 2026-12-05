import { appLogger } from '../infra/logger';
type CacheEntry = {
  value: string;
  expiresAt?: number;
};

const memoryCache = new Map<string, CacheEntry>();

function isExpired(entry?: CacheEntry) {
  return Boolean(entry?.expiresAt && entry.expiresAt < Date.now());
}

export async function get(key: string) {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (isExpired(entry)) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

export async function set(key: string, value: string, ttlSeconds?: number) {
  const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined;
  memoryCache.set(key, { value, expiresAt });
  return true;
}

export async function del(key: string) {
  memoryCache.delete(key);
}

export async function delMany(keys: string[]) {
  keys.forEach((key) => memoryCache.delete(key));
}

export async function getJson<T>(key: string) {
  const raw = await get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    appLogger.warn('[cacheClient] Falha ao converter JSON para', key, error);
    await del(key);
    return null;
  }
}

export async function setJson(key: string, value: unknown, ttlSeconds?: number) {
  try {
    const payload = JSON.stringify(value);
    await set(key, payload, ttlSeconds);
    return true;
  } catch (error) {
    appLogger.warn('[cacheClient] Falha ao serializar JSON para', key, error);
    return false;
  }
}
