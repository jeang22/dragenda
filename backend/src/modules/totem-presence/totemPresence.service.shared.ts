

export function redisLastHashKey(totemId: string) {
  return `totem:presence:${totemId}:last_payload_hash`;
}
export function redisLastFlushKey(totemId: string) {
  return `totem:presence:${totemId}:last_flush_ms`;
}
