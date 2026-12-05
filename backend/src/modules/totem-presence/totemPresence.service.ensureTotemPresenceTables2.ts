import { PrismaClient } from '@prisma/client';
import { ensureTotemPresenceTables } from './totemPresence.service.ensureTotemPresenceTables';
import { TotemMediaEventRow } from './totemPresence.service.types';

export async function listTotemMediaEventsByTotemId(
  prisma: PrismaClient,
  params: { companyId: string; totemId: string; limit?: number }
) {
  await ensureTotemPresenceTables(prisma);
  const limit = Number.isFinite(params.limit) ? Math.max(1, Math.min(200, Math.floor(Number(params.limit)))) : 50;

  const rows = (await prisma.$queryRaw`
    SELECT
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
    FROM totem_media_events
    WHERE company_id = ${params.companyId} AND totem_id = ${params.totemId}
    ORDER BY at DESC
    LIMIT ${limit}
  `) as TotemMediaEventRow[];

  return rows.map((r) => ({
    at: new Date(r.at).toISOString(),
    kind: String(r.kind || ''),
    payloadHash: r.payload_hash,
    tickSeconds: r.tick_seconds,
    campaignId: r.campaign_id,
    campaignName: r.campaign_name,
    mediaUrl: r.media_url,
    mediaType: r.media_type,
    screenOn: r.screen_on,
    audioEnabled: r.audio_enabled,
    audioVolume: r.audio_volume,
    segment: r.segment,
    appVersion: r.app_version,
  }));
}
