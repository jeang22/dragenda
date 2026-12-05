

export const TOTEM_PRESENCE_TTL_MS = 60_000;
export function isPresenceOnline(lastSeenAt: Date | null | undefined, now = new Date()) {
  if (!lastSeenAt) return false;
  const delta = now.getTime() - new Date(lastSeenAt).getTime();
  return Number.isFinite(delta) && delta >= 0 && delta <= TOTEM_PRESENCE_TTL_MS;
}
