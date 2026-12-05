import type { RequestHandler } from 'express';
import rateLimit, { MemoryStore, type ClientRateLimitInfo, type IncrementResponse, type Store } from 'express-rate-limit';
import { getRedisClient } from './redis';
import { ManagedRateLimitOptions } from './rateLimit.types';
import { counterKey, getFallbackStore, getRequestIp, indexKey, ipKey, isBypassedIp, metaKey, recordRateLimitMeta } from './rateLimit.listManagedRateLimits';
import { sendRateLimitResponse } from './rateLimit.shared';
export type { ManagedRateLimitEntry } from './rateLimit.types';
export { listManagedRateLimits, deleteManagedRateLimit, deleteManagedRateLimitsByIp, listRateLimitBypassIps, addRateLimitBypassIp, removeRateLimitBypassIp } from './rateLimit.listManagedRateLimits';

class RedisRateLimitStore implements Store {
  localKeys = false;
  prefix: string;
  private fallback: MemoryStore;

  constructor(private readonly scope: string, private windowMs: number) {
    this.prefix = `rate-limit:${scope}:`;
    this.fallback = getFallbackStore(scope, windowMs);
  }

  init(options: any) {
    this.windowMs = Number(options?.windowMs || this.windowMs);
    this.fallback = getFallbackStore(this.scope, this.windowMs);
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const redis = await getRedisClient();
    if (!redis) {
      return this.fallback.get(key);
    }

    try {
      const fullKey = counterKey(this.scope, ipKey(key));
      const [hitsRaw, ttl] = await Promise.all([redis.get(fullKey), redis.pTTL(fullKey)]);
      const totalHits = Number(hitsRaw || 0);
      if (!totalHits || ttl === -2) return undefined;
      return {
        totalHits,
        resetTime: ttl > 0 ? new Date(Date.now() + ttl) : undefined,
      };
    } catch {
      return this.fallback.get(key);
    }
  }

  async increment(key: string): Promise<IncrementResponse> {
    const redis = await getRedisClient();
    if (!redis) {
      return this.fallback.increment(key);
    }

    try {
      const fullKey = counterKey(this.scope, ipKey(key));
      const totalHits = await redis.incr(fullKey);
      let ttl = await redis.pTTL(fullKey);
      if (totalHits === 1 || ttl < 0) {
        await redis.pExpire(fullKey, this.windowMs);
        ttl = this.windowMs;
      }
      return {
        totalHits,
        resetTime: new Date(Date.now() + Math.max(ttl, 0)),
      };
    } catch {
      return this.fallback.increment(key);
    }
  }

  async decrement(key: string): Promise<void> {
    const redis = await getRedisClient();
    if (!redis) {
      await this.fallback.decrement(key);
      return;
    }

    try {
      const fullKey = counterKey(this.scope, ipKey(key));
      const value = await redis.decr(fullKey);
      if (value <= 0) await redis.del(fullKey);
    } catch {
      await this.fallback.decrement(key);
    }
  }

  async resetKey(key: string): Promise<void> {
    const redis = await getRedisClient();
    if (!redis) {
      await this.fallback.resetKey(key);
      return;
    }

    try {
      await redis.del([counterKey(this.scope, ipKey(key)), metaKey(this.scope, ipKey(key))]);
      await redis.sRem(indexKey(), metaKey(this.scope, ipKey(key)));
    } catch {
      await this.fallback.resetKey(key);
    }
  }
}

export function createManagedRateLimit(options: ManagedRateLimitOptions): RequestHandler {
  const limiter = rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    validate: false,
    keyGenerator: (req) => getRequestIp(req),
    skip: async (req) => isBypassedIp(getRequestIp(req)),
    message: options.message || { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' },
    store: new RedisRateLimitStore(options.scope, options.windowMs),
    handler: async (req, res) => {
      await recordRateLimitMeta(req, options, true);
      return sendRateLimitResponse(res, options.message);
    },
  });

  return async (req, res, next) => {
    await recordRateLimitMeta(req, options);
    return limiter(req, res, next);
  };
}
