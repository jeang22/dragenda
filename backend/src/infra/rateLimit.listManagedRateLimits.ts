import { MemoryStore } from 'express-rate-limit';
import { getRedisClient } from './redis';
import type { Request } from 'express';
import { ManagedRateLimitEntry, ManagedRateLimitOptions } from './rateLimit.types';

export const fallbackStores = new Map<string, MemoryStore>();
export const fallbackMeta = new Map<string, Record<string, string>>();
export function getFallbackStore(scope: string, windowMs: number) {
  const key = `${scope}:${windowMs}`;
  const existing = fallbackStores.get(key);
  if (existing) return existing;
  const store = new MemoryStore();
  store.init?.({ windowMs } as any);
  fallbackStores.set(key, store);
  return store;
}
export function normalizeIp(value: unknown): string {
  const raw = String(value || '').trim();
  const first = raw.split(',')[0]?.trim() || 'unknown';
  return first.replace(/^::ffff:/, '');
}
export function ipKey(ip: string): string {
  return encodeURIComponent(ip);
}
export function counterKey(scope: string, key: string) {
  return `rate-limit:${scope}:${key}`;
}
export function metaKey(scope: string, key: string) {
  return `rate-limit-meta:${scope}:${key}`;
}
export function indexKey() {
  return 'rate-limit:index';
}
export function bypassIpsFromEnv() {
  return String(process.env.RATE_LIMIT_BYPASS_IPS || '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);
}
export async function isBypassedIp(ip: string): Promise<boolean> {
  if (bypassIpsFromEnv().includes(ip)) return true;
  const redis = await getRedisClient();
  if (!redis) return false;
  try {
    return (await redis.sIsMember('rate-limit:bypass:ips', ip)) === true;
  } catch {
    return false;
  }
}
export function getRequestIp(req: Request): string {
  return normalizeIp(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.ip || req.socket.remoteAddress);
}
export async function recordRateLimitMeta(req: Request, options: ManagedRateLimitOptions, blocked = false) {
  const ip = getRequestIp(req);
  const key = ipKey(ip);
  const now = new Date().toISOString();
  const ttlSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));
  const data: Record<string, string> = {
    ip,
    ipKey: key,
    scope: options.scope,
    limit: String(options.max),
    windowMs: String(options.windowMs),
    route: String(req.originalUrl || req.url || ''),
    method: String(req.method || ''),
    userAgent: String(req.headers['user-agent'] || ''),
    lastSeen: now,
  };
  if (blocked) data.blockedAt = now;

  const redis = await getRedisClient();
  const mKey = metaKey(options.scope, key);
  if (!redis) {
    const previous = fallbackMeta.get(mKey) || {};
    fallbackMeta.set(mKey, { ...previous, firstSeen: previous.firstSeen || now, ...data });
    return;
  }

  try {
    await redis.sAdd(indexKey(), mKey);
    const previous = await redis.hGetAll(mKey);
    await redis.hSet(mKey, { ...data, firstSeen: previous.firstSeen || now });
    await redis.expire(mKey, ttlSeconds);
  } catch {
    const previous = fallbackMeta.get(mKey) || {};
    fallbackMeta.set(mKey, { ...previous, firstSeen: previous.firstSeen || now, ...data });
  }
}
export async function scanMetaKeys(pattern = 'rate-limit-meta:*'): Promise<string[]> {
  const redis = await getRedisClient();
  if (!redis) return Array.from(fallbackMeta.keys()).filter((key) => key.startsWith('rate-limit-meta:'));

  const keys: string[] = [];
  try {
    for await (const key of redis.scanIterator({ MATCH: pattern, COUNT: 100 })) {
      keys.push(String(key));
    }
  } catch {
    return [];
  }
  return keys;
}
export async function listManagedRateLimits(filters: { scope?: string; ip?: string } = {}) {
  const redis = await getRedisClient();
  const keys = await scanMetaKeys(filters.scope ? `rate-limit-meta:${filters.scope}:*` : undefined);
  const entries: ManagedRateLimitEntry[] = [];

  for (const key of keys) {
    const meta = redis ? await redis.hGetAll(key) : fallbackMeta.get(key);
    if (!meta?.scope || !meta?.ipKey) continue;
    if (filters.ip && meta.ip !== filters.ip) continue;

    const limit = Number(meta.limit || 0);
    const fullCounterKey = counterKey(meta.scope, meta.ipKey);
    const attempts = redis
      ? Number((await redis.get(fullCounterKey)) || 0)
      : Number((await getFallbackStore(meta.scope, Number(meta.windowMs || 60000)).get(meta.ip || ''))?.totalHits || 0);
    const ttlMs = redis ? await redis.pTTL(fullCounterKey) : null;
    if (redis && ttlMs === -2 && attempts <= 0) {
      await redis.del(key);
      await redis.sRem(indexKey(), key);
      continue;
    }

    entries.push({
      ip: meta.ip || '',
      ipKey: meta.ipKey || '',
      scope: meta.scope || '',
      attempts,
      limit,
      remaining: Math.max(limit - attempts, 0),
      blocked: Boolean(limit && attempts > limit),
      route: meta.route || null,
      method: meta.method || null,
      userAgent: meta.userAgent || null,
      firstSeen: meta.firstSeen || null,
      lastSeen: meta.lastSeen || null,
      blockedAt: meta.blockedAt || null,
      ttlMs: ttlMs && ttlMs > 0 ? ttlMs : null,
      expiresAt: ttlMs && ttlMs > 0 ? new Date(Date.now() + ttlMs).toISOString() : null,
    });
  }

  entries.sort((a, b) => String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')));
  return {
    redisAvailable: Boolean(redis),
    bypassIps: await listRateLimitBypassIps(),
    entries,
  };
}
export async function deleteManagedRateLimit(scope: string, ip: string) {
  const redis = await getRedisClient();
  const key = ipKey(normalizeIp(ip));
  if (!redis) {
    fallbackMeta.delete(metaKey(scope, key));
    await getFallbackStore(scope, 60000).resetKey(normalizeIp(ip));
    return { deleted: 1 };
  }

  const deleted = await redis.del([counterKey(scope, key), metaKey(scope, key)]);
  await redis.sRem(indexKey(), metaKey(scope, key));
  return { deleted };
}
export async function deleteManagedRateLimitsByIp(ip: string) {
  const normalized = normalizeIp(ip);
  const redis = await getRedisClient();
  const all = await listManagedRateLimits({ ip: normalized });
  let deleted = 0;
  for (const entry of all.entries) {
    const result = await deleteManagedRateLimit(entry.scope, normalized);
    deleted += Number(result.deleted || 0);
  }
  if (!redis) {
    for (const key of Array.from(fallbackMeta.keys())) {
      if (fallbackMeta.get(key)?.ip === normalized) {
        fallbackMeta.delete(key);
        deleted += 1;
      }
    }
  }
  return { deleted };
}
export async function listRateLimitBypassIps() {
  const redis = await getRedisClient();
  const fromEnv = bypassIpsFromEnv();
  if (!redis) return fromEnv;
  try {
    const fromRedis = await redis.sMembers('rate-limit:bypass:ips');
    return Array.from(new Set([...fromEnv, ...fromRedis])).sort();
  } catch {
    return fromEnv;
  }
}
export async function addRateLimitBypassIp(ip: string) {
  const normalized = normalizeIp(ip);
  const redis = await getRedisClient();
  if (!redis) return { ip: normalized, stored: false };
  await redis.sAdd('rate-limit:bypass:ips', normalized);
  return { ip: normalized, stored: true };
}
export async function removeRateLimitBypassIp(ip: string) {
  const normalized = normalizeIp(ip);
  const redis = await getRedisClient();
  if (!redis) return { ip: normalized, removed: 0 };
  const removed = await redis.sRem('rate-limit:bypass:ips', normalized);
  return { ip: normalized, removed };
}
