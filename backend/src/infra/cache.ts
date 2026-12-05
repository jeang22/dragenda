import { getRedisClient } from './redis';
import { appLogger } from './logger';

// Plano B sem Redis (instância única): guarda em memória só o que tem TTL, como o estado das conversas
// do WhatsApp. Sem isso, cada mensagem recomeçava a conversa do zero.
// shortcut: não é compartilhado entre processos, usar Redis (REDIS_URL) com mais de uma instância.
const memory = new Map<string, { raw: string; exp: number }>();

function memoryGet(key: string): string | null {
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.exp <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return hit.raw;
}

export type CacheSetOptions = {
  ttlSeconds?: number; // se omitido, mantém sem TTL ("infinito")
};

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  try {
    const client = await getRedisClient();
    if (!client) {
      const local = memoryGet(key);
      return local ? (JSON.parse(local) as T) : null;
    }
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    appLogger.warn('[cache] get failed', { key, err });
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, options: CacheSetOptions = {}): Promise<void> {
  try {
    const client = await getRedisClient();
    const payload = JSON.stringify(value);
    if (!client) {
      if (typeof options.ttlSeconds === 'number' && Number.isFinite(options.ttlSeconds) && options.ttlSeconds > 0) {
        memory.set(key, { raw: payload, exp: Date.now() + options.ttlSeconds * 1000 });
      }
      return;
    }

    if (typeof options.ttlSeconds === 'number' && Number.isFinite(options.ttlSeconds) && options.ttlSeconds > 0) {
      await client.set(key, payload, { EX: Math.floor(options.ttlSeconds) });
      return;
    }

    await client.set(key, payload);
  } catch (err) {
    appLogger.warn('[cache] set failed', { key, err });
  }
}

export async function cacheDel(keys: string | string[]): Promise<void> {
  try {
    const list = Array.isArray(keys) ? keys : [keys];
    if (!list.length) return;
    for (const k of list) memory.delete(k);
    const client = await getRedisClient();
    if (!client) return;
    await client.del(list);
  } catch (err) {
    appLogger.warn('[cache] del failed', { err });
  }
}

export async function cacheSAdd(key: string, member: string): Promise<void> {
  try {
    const client = await getRedisClient();
    if (!client) return;
    await client.sAdd(key, member);
  } catch (err) {
    appLogger.warn('[cache] sadd failed', { key, err });
  }
}

export async function cacheSMembers(key: string): Promise<string[]> {
  try {
    const client = await getRedisClient();
    if (!client) return [];
    return await client.sMembers(key);
  } catch (err) {
    appLogger.warn('[cache] smembers failed', { key, err });
    return [];
  }
}
