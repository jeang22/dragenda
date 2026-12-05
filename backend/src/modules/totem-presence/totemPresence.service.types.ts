

export type TotemPresenceUpsert = {
  companyId: string;
  totemId: string;
  slug: string;
  deviceId: string;
  lastSeenAt: Date;
  screenOn?: boolean | null;
  activeCampaignId?: string | null;
  activeCampaignName?: string | null;
  activeMediaUrl?: string | null;
  activeMediaType?: string | null;
  segment?: string | null;
  appVersion?: string | null;
  payloadHash?: string | null;
};
export type TotemPresenceRow = {
  company_id: string;
  totem_id: string;
  slug: string;
  device_id: string;
  last_seen_at: Date;
  last_tick_at?: Date | null;
  screen_on: boolean | null;
  active_campaign_id: string | null;
  active_campaign_name: string | null;
  active_media_url: string | null;
  active_media_type: string | null;
  segment: string | null;
  app_version: string | null;
  last_payload_hash: string | null;
  created_at: Date;
  updated_at: Date;
};
export type TotemMediaEventInsert = {
  companyId: string;
  totemId: string;
  at: Date;
  kind: string;
  payloadHash?: string | null;
  tickSeconds?: number | null;
  campaignId?: string | null;
  campaignName?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
  screenOn?: boolean | null;
  audioEnabled?: boolean | null;
  audioVolume?: number | null;
  segment?: string | null;
  appVersion?: string | null;
};
export type TotemMediaEventRow = {
  at: Date;
  kind: string;
  payload_hash: string | null;
  tick_seconds: number | null;
  campaign_id: string | null;
  campaign_name: string | null;
  media_url: string | null;
  media_type: string | null;
  screen_on: boolean | null;
  audio_enabled: boolean | null;
  audio_volume: number | null;
  segment: string | null;
  app_version: string | null;
};
