import { cacheDel, cacheSAdd, cacheSMembers } from '../../infra/cache';
import { companyBootstrapIndexKey, totemBootstrapKey } from '../../infra/cacheKeys';
import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';

function logBootstrapCache(type: string, payload: Record<string, unknown>) {
  try {
    appLogger.log(JSON.stringify({ type, scope: 'totem_bootstrap_cache', timestamp: new Date().toISOString(), ...payload }));
  } catch {
    // ignore logging failures
  }
}

export async function indexTotemForCompanyBootstrap(companyId: string, totemId: string) {
  if (!companyId || !totemId) return;
  await cacheSAdd(companyBootstrapIndexKey(companyId), String(totemId));
}

export async function invalidateTotemBootstrapCache(totemId: string, companyId?: string, logType = 'REDIS_CONFIG_INVALIDATED') {
  if (!totemId) return;
  const key = totemBootstrapKey(totemId);
  logBootstrapCache('TOTEM_INVALIDATION_REQUESTED', { totemId, companyId: companyId || null, reason: logType });
  await cacheDel(key);
  logBootstrapCache('TOTEM_INVALIDATION_KEY_DELETED', { totemId, companyId: companyId || null, key, reason: logType });
  logBootstrapCache(logType, { totemId, companyId: companyId || null });

  // Nao removemos do set para manter simples; o set e apenas um indice para
  // invalidacao em lote e pode conter IDs antigos sem quebrar o fluxo.
  if (companyId) {
    await indexTotemForCompanyBootstrap(companyId, totemId);
  }
}

export async function invalidateCompanyBootstrapCache(
  companyId: string,
  logType = 'REDIS_CONFIG_INVALIDATED',
  extra: Record<string, unknown> = {},
) {
  if (!companyId) return;

  const indexKey = companyBootstrapIndexKey(companyId);
  const indexedTotemIds = await cacheSMembers(indexKey);
  let dbTotemIds: string[] = [];

  try {
    const rows = await prisma.totem.findMany({
      where: { companyId },
      select: { id: true },
    });
    dbTotemIds = rows.map((row) => String(row.id || '').trim()).filter(Boolean);
  } catch (error: any) {
    logBootstrapCache('REDIS_CONFIG_INVALIDATION_DB_LOOKUP_FAILED', {
      companyId,
      error: String(error?.message || error || 'unknown_error'),
    });
  }

  const allTotemIds = Array.from(new Set([...indexedTotemIds, ...dbTotemIds].filter(Boolean)));
  const keys = allTotemIds.map((id) => totemBootstrapKey(id));

  logBootstrapCache('TOTEM_INVALIDATION_REQUESTED', {
    companyId,
    reason: logType,
    indexedTotemIds,
    dbTotemIds,
    ...extra,
  });
  logBootstrapCache('TOTEM_INVALIDATION_TARGETS', {
    companyId,
    reason: logType,
    totemIds: allTotemIds,
    keys,
    ...extra,
  });

  // Apaga tanto o indice quanto as chaves dos totens reais no banco. Isso evita
  // cache eterno quando o indice Redis estiver vazio/desatualizado em clientes ja instalados.
  await cacheDel(keys);
  for (const key of keys) {
    logBootstrapCache('TOTEM_INVALIDATION_KEY_DELETED', { companyId, key, reason: logType, ...extra });
  }
  await cacheDel(indexKey);
  logBootstrapCache(logType, {
    companyId,
    totemCount: allTotemIds.length,
    indexedTotemCount: indexedTotemIds.length,
    dbTotemCount: dbTotemIds.length,
    ...extra,
  });
  logBootstrapCache('TOTEM_INVALIDATION_DONE', {
    companyId,
    reason: logType,
    totemCount: allTotemIds.length,
    indexedTotemCount: indexedTotemIds.length,
    dbTotemCount: dbTotemIds.length,
    ...extra,
  });
}
