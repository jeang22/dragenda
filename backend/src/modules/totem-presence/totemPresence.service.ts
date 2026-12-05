import { PrismaClient } from '@prisma/client';
import { getRedisClient } from '../../infra/redis';
import { ensureTotemPresenceTables, redisLastSeenKey } from './totemPresence.service.ensureTotemPresenceTables';
import { redisLastFlushKey, redisLastHashKey } from './totemPresence.service.shared';
export type { TotemPresenceUpsert, TotemPresenceRow, TotemMediaEventInsert, TotemMediaEventRow } from './totemPresence.service.types';
export { TOTEM_PRESENCE_TTL_MS, isPresenceOnline } from './totemPresence.service.isPresenceOnline';
export { ensureTotemPresenceTables, getTotemPresenceByCompany, getTotemPresenceByTotemId, upsertTotemPresence, insertTotemMediaEvent } from './totemPresence.service.ensureTotemPresenceTables';
export { listTotemMediaEventsByTotemId } from './totemPresence.service.ensureTotemPresenceTables2';

export async function recordTotemHeartbeat(prisma: PrismaClient, params: {
  companyId: string;
  totemId: string;
  slug: string;
  deviceId: string;
  now: Date;
  screenOn?: boolean | null;
  activeCampaignId?: string | null;
  activeCampaignName?: string | null;
  activeMediaUrl?: string | null;
  activeMediaType?: string | null;
  audioEnabled?: boolean | null;
  audioVolume?: number | null;
  segment?: string | null;
  appVersion?: string | null;
  payloadHash?: string | null;
  tickIntervalSeconds?: number;
  tickSeconds?: number;
}) {
  await ensureTotemPresenceTables(prisma);

  const tickIntervalSeconds = Number.isFinite(params.tickIntervalSeconds)
    ? Number(params.tickIntervalSeconds)
    : 5 * 60;
  const tickSeconds = Number.isFinite(params.tickSeconds) ? Number(params.tickSeconds) : 5 * 60;
  const nowMs = Number(params.now?.getTime?.() ?? (Number.isFinite(params.now) ? Number(params.now) : Date.now()));

  await prisma.$executeRaw`
    WITH old AS (
      SELECT last_payload_hash, last_tick_at
      FROM totem_presence
      WHERE totem_id = ${params.totemId}
    ),
    decision AS (
      SELECT
        COALESCE((SELECT last_payload_hash FROM old), '') AS prev_hash,
        COALESCE(${params.payloadHash ?? ''}, '') AS next_hash,
        (SELECT last_tick_at FROM old) AS prev_tick_at
    ),
    ins_change AS (
      INSERT INTO totem_media_events (
        company_id,
        totem_id,
        at,
        kind,
        payload_hash,
        tick_seconds,
        campaign_id,
        campaign_name,
        media_url,
        media_type,
        screen_on,
        audio_enabled,
        audio_volume,
        segment,
        app_version
      )
      SELECT
        ${params.companyId},
        ${params.totemId},
        TO_TIMESTAMP(${nowMs} / 1000.0),
        'heartbeat_change',
        NULLIF(decision.next_hash, ''),
        NULL,
        ${params.activeCampaignId ?? null},
        ${params.activeCampaignName ?? null},
        ${params.activeMediaUrl ?? null},
        ${params.activeMediaType ?? null},
        ${params.screenOn ?? null},
        ${params.audioEnabled ?? null},
        ${params.audioVolume ?? null},
        ${params.segment ?? null},
        ${params.appVersion ?? null}
      FROM decision
      WHERE decision.next_hash <> '' AND decision.next_hash <> decision.prev_hash
      RETURNING 1
    ),
    ins_tick AS (
      INSERT INTO totem_media_events (
        company_id,
        totem_id,
        at,
        kind,
        payload_hash,
        tick_seconds,
        campaign_id,
        campaign_name,
        media_url,
        media_type,
        screen_on,
        audio_enabled,
        audio_volume,
        segment,
        app_version
      )
      SELECT
        ${params.companyId},
        ${params.totemId},
        TO_TIMESTAMP(${nowMs} / 1000.0),
        'heartbeat_tick',
        NULLIF(decision.next_hash, ''),
        ${tickSeconds},
        ${params.activeCampaignId ?? null},
        ${params.activeCampaignName ?? null},
        ${params.activeMediaUrl ?? null},
        ${params.activeMediaType ?? null},
        ${params.screenOn ?? null},
        ${params.audioEnabled ?? null},
        ${params.audioVolume ?? null},
        ${params.segment ?? null},
        ${params.appVersion ?? null}
      FROM decision
      WHERE (SELECT COUNT(*) FROM ins_change) = 0
        AND decision.next_hash <> ''
        AND (
          decision.prev_tick_at IS NULL OR
          EXTRACT(EPOCH FROM (TO_TIMESTAMP(${nowMs} / 1000.0) - decision.prev_tick_at)) >= ${tickIntervalSeconds}
        )
      RETURNING 1
    ),
    upsert AS (
      INSERT INTO totem_presence (
        company_id,
        totem_id,
        slug,
        device_id,
        last_seen_at,
        last_tick_at,
        screen_on,
        active_campaign_id,
        active_campaign_name,
        active_media_url,
        active_media_type,
        segment,
        app_version,
        last_payload_hash,
        created_at,
        updated_at
      ) VALUES (
        ${params.companyId},
        ${params.totemId},
        ${params.slug},
        ${params.deviceId},
        TO_TIMESTAMP(${nowMs} / 1000.0),
        CASE WHEN (SELECT COUNT(*) FROM ins_change) > 0 OR (SELECT COUNT(*) FROM ins_tick) > 0 THEN TO_TIMESTAMP(${nowMs} / 1000.0) ELSE NULL END,
        ${params.screenOn ?? null},
        ${params.activeCampaignId ?? null},
        ${params.activeCampaignName ?? null},
        ${params.activeMediaUrl ?? null},
        ${params.activeMediaType ?? null},
        ${params.segment ?? null},
        ${params.appVersion ?? null},
        ${params.payloadHash ?? null},
        NOW(),
        NOW()
      )
      ON CONFLICT (totem_id)
      DO UPDATE SET
        company_id = EXCLUDED.company_id,
        slug = EXCLUDED.slug,
        device_id = EXCLUDED.device_id,
        last_seen_at = EXCLUDED.last_seen_at,
        last_tick_at = CASE
          WHEN (SELECT COUNT(*) FROM ins_change) > 0 OR (SELECT COUNT(*) FROM ins_tick) > 0 THEN TO_TIMESTAMP(${nowMs} / 1000.0)
          ELSE totem_presence.last_tick_at
        END,
        screen_on = EXCLUDED.screen_on,
        active_campaign_id = EXCLUDED.active_campaign_id,
        active_campaign_name = EXCLUDED.active_campaign_name,
        active_media_url = EXCLUDED.active_media_url,
        active_media_type = EXCLUDED.active_media_type,
        segment = EXCLUDED.segment,
        app_version = EXCLUDED.app_version,
        last_payload_hash = EXCLUDED.last_payload_hash,
        updated_at = NOW()
      RETURNING totem_id
    )
    SELECT totem_id FROM upsert;
  `;
}

export async function recordTotemHeartbeatWriteBehind(prisma: PrismaClient, params: {
  companyId: string;
  totemId: string;
  slug: string;
  deviceId: string;
  now: Date;
  ttlSeconds?: number;
  flushIntervalSeconds?: number;
  screenOn?: boolean | null;
  activeCampaignId?: string | null;
  activeCampaignName?: string | null;
  activeMediaUrl?: string | null;
  activeMediaType?: string | null;
  audioEnabled?: boolean | null;
  audioVolume?: number | null;
  segment?: string | null;
  appVersion?: string | null;
  payloadHash?: string | null;
  tickIntervalSeconds?: number;
  tickSeconds?: number;
}) {
  const client = await getRedisClient();
  if (!client) {
    await recordTotemHeartbeat(prisma, params);
    return;
  }

  const ttlSeconds = Number.isFinite(params.ttlSeconds) ? Number(params.ttlSeconds) : 90;
  const flushIntervalSeconds = Number.isFinite(params.flushIntervalSeconds)
    ? Number(params.flushIntervalSeconds)
    : 5 * 60;

  const nowMs = params.now.getTime();
  const nextHash = String(params.payloadHash || '').trim();

  // Sempre atualiza "last seen" no Redis (barato, sem disco)
  await client.set(redisLastSeenKey(params.totemId), String(nowMs), { EX: Math.max(10, Math.floor(ttlSeconds)) });

  // Decide se precisa flush no Postgres (mudança de hash ou intervalo)
  const [prevHashRaw, lastFlushRaw] = await client.mGet([
    redisLastHashKey(params.totemId),
    redisLastFlushKey(params.totemId),
  ]);

  const prevHash = String(prevHashRaw || '').trim();
  const lastFlushMs = lastFlushRaw ? Number(lastFlushRaw) : NaN;

  const hashChanged = nextHash !== '' && nextHash !== prevHash;
  const flushDue = !Number.isFinite(lastFlushMs) || nowMs - lastFlushMs >= flushIntervalSeconds * 1000;

  // Atualiza o hash no Redis para próxima comparação
  if (nextHash !== '') {
    await client.set(redisLastHashKey(params.totemId), nextHash, { EX: 24 * 60 * 60 });
  }

  if (hashChanged || flushDue) {
    await recordTotemHeartbeat(prisma, params);
    await client.set(redisLastFlushKey(params.totemId), String(nowMs), { EX: 24 * 60 * 60 });
  }
}
