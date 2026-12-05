import { PrismaClient } from '@prisma/client';
import { getRedisClient } from '../../infra/redis';
import { TotemMediaEventInsert, TotemPresenceRow, TotemPresenceUpsert } from './totemPresence.service.types';

export let presenceTablesReady: Promise<void> | null = null;
export function redisLastSeenKey(totemId: string) {
  return `totem:presence:${totemId}:last_seen_ms`;
}
export async function ensureTotemPresenceTables(prisma: PrismaClient) {
  if (presenceTablesReady) return presenceTablesReady;
  presenceTablesReady = (async () => {
    // Sem migration: mantém o backend resiliente em ambientes antigos.
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS totem_presence (
        company_id text NOT NULL,
        totem_id text NOT NULL,
        slug text NOT NULL,
        device_id text NOT NULL,
        last_seen_at timestamptz NOT NULL,
        last_tick_at timestamptz NULL,
        screen_on boolean NULL,
        active_campaign_id text NULL,
        active_campaign_name text NULL,
        active_media_url text NULL,
        active_media_type text NULL,
        segment text NULL,
        app_version text NULL,
        last_payload_hash text NULL,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        PRIMARY KEY (totem_id)
      )
    `);

    // Compat: ambientes que já criaram a tabela sem as colunas novas
    await prisma.$executeRawUnsafe(`ALTER TABLE totem_presence ADD COLUMN IF NOT EXISTS last_tick_at timestamptz NULL`);

    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS totem_presence_company_last_seen_idx ON totem_presence(company_id, last_seen_at)`
    );

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS totem_media_events (
        id bigserial PRIMARY KEY,
        company_id text NOT NULL,
        totem_id text NOT NULL,
        at timestamptz NOT NULL,
        kind text NOT NULL,
        payload_hash text NULL,
        tick_seconds int NULL,
        campaign_id text NULL,
        campaign_name text NULL,
        media_url text NULL,
        media_type text NULL,
        screen_on boolean NULL,
        audio_enabled boolean NULL,
        audio_volume double precision NULL,
        segment text NULL,
        app_version text NULL
      )
    `);

    // Compat: ambientes que já criaram a tabela sem as colunas novas
    await prisma.$executeRawUnsafe(`ALTER TABLE totem_media_events ADD COLUMN IF NOT EXISTS payload_hash text NULL`);
    await prisma.$executeRawUnsafe(`ALTER TABLE totem_media_events ADD COLUMN IF NOT EXISTS tick_seconds int NULL`);
    await prisma.$executeRawUnsafe(`ALTER TABLE totem_media_events ADD COLUMN IF NOT EXISTS audio_enabled boolean NULL`);
    await prisma.$executeRawUnsafe(`ALTER TABLE totem_media_events ADD COLUMN IF NOT EXISTS audio_volume double precision NULL`);

    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS totem_media_events_company_at_idx ON totem_media_events(company_id, at)`
    );
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS totem_media_events_totem_at_idx ON totem_media_events(totem_id, at)`
    );
  })();

  return presenceTablesReady;
}
export async function getTotemPresenceByCompany(prisma: PrismaClient, companyId: string) {
  await ensureTotemPresenceTables(prisma);
  const rows = (await prisma.$queryRaw`
    SELECT
      company_id,
      totem_id,
      slug,
      device_id,
      last_seen_at,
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
    FROM totem_presence
    WHERE company_id = ${companyId}
  `) as TotemPresenceRow[];

  // Se Redis estiver disponível, usa last_seen mais fresco (write-behind).
  try {
    const client = await getRedisClient();
    if (client && rows.length) {
      const keys = rows.map((r) => redisLastSeenKey(String(r.totem_id)));
      const values = await client.mGet(keys);
      for (let i = 0; i < rows.length; i++) {
        const raw = values[i];
        const ms = raw ? Number(raw) : NaN;
        if (Number.isFinite(ms) && ms > 0) {
          rows[i].last_seen_at = new Date(ms);
        }
      }
    }
  } catch (_) {
    // best-effort
  }

  const map = new Map<string, TotemPresenceRow>();
  for (const r of rows) map.set(String(r.totem_id), r);
  return map;
}
export async function getTotemPresenceByTotemId(prisma: PrismaClient, totemId: string) {
  await ensureTotemPresenceTables(prisma);
  const rows = (await prisma.$queryRaw`
    SELECT
      company_id,
      totem_id,
      slug,
      device_id,
      last_seen_at,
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
    FROM totem_presence
    WHERE totem_id = ${totemId}
    LIMIT 1
  `) as TotemPresenceRow[];

  const row = rows[0] || null;
  if (!row) return null;

  // Se Redis estiver disponível, usa last_seen mais fresco (write-behind).
  try {
    const client = await getRedisClient();
    if (client) {
      const raw = await client.get(redisLastSeenKey(String(totemId)));
      const ms = raw ? Number(raw) : NaN;
      if (Number.isFinite(ms) && ms > 0) {
        row.last_seen_at = new Date(ms);
      }
    }
  } catch (_) {
    // best-effort
  }

  return row;
}
export async function upsertTotemPresence(prisma: PrismaClient, payload: TotemPresenceUpsert) {
  await ensureTotemPresenceTables(prisma);

  const existing = await getTotemPresenceByTotemId(prisma, payload.totemId);

  await prisma.$executeRaw`
    INSERT INTO totem_presence (
      company_id,
      totem_id,
      slug,
      device_id,
      last_seen_at,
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
      ${payload.companyId},
      ${payload.totemId},
      ${payload.slug},
      ${payload.deviceId},
      ${payload.lastSeenAt},
      ${payload.screenOn ?? null},
      ${payload.activeCampaignId ?? null},
      ${payload.activeCampaignName ?? null},
      ${payload.activeMediaUrl ?? null},
      ${payload.activeMediaType ?? null},
      ${payload.segment ?? null},
      ${payload.appVersion ?? null},
      ${payload.payloadHash ?? null},
      NOW(),
      NOW()
    )
    ON CONFLICT (totem_id)
    DO UPDATE SET
      company_id = EXCLUDED.company_id,
      slug = EXCLUDED.slug,
      device_id = EXCLUDED.device_id,
      last_seen_at = EXCLUDED.last_seen_at,
      screen_on = EXCLUDED.screen_on,
      active_campaign_id = EXCLUDED.active_campaign_id,
      active_campaign_name = EXCLUDED.active_campaign_name,
      active_media_url = EXCLUDED.active_media_url,
      active_media_type = EXCLUDED.active_media_type,
      segment = EXCLUDED.segment,
      app_version = EXCLUDED.app_version,
      last_payload_hash = EXCLUDED.last_payload_hash,
      updated_at = NOW()
  `;

  const prevHash = existing?.last_payload_hash ? String(existing.last_payload_hash) : '';
  const nextHash = payload.payloadHash ? String(payload.payloadHash) : '';

  return {
    shouldInsertEvent: !!nextHash && nextHash !== prevHash,
    previous: existing,
  };
}
export async function insertTotemMediaEvent(prisma: PrismaClient, evt: TotemMediaEventInsert) {
  await ensureTotemPresenceTables(prisma);
  await prisma.$executeRaw`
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
    ) VALUES (
      ${evt.companyId},
      ${evt.totemId},
      ${evt.at},
      ${evt.kind},
      ${evt.payloadHash ?? null},
      ${evt.tickSeconds ?? null},
      ${evt.campaignId ?? null},
      ${evt.campaignName ?? null},
      ${evt.mediaUrl ?? null},
      ${evt.mediaType ?? null},
      ${evt.screenOn ?? null},
      ${evt.audioEnabled ?? null},
      ${evt.audioVolume ?? null},
      ${evt.segment ?? null},
      ${evt.appVersion ?? null}
    )
  `;
}
