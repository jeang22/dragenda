

export const WAITLIST_EXPIRE_TICK_LIMIT = 50;
export function isOfferExpired(offerCreatedAtIso: string | null | undefined, now: Date, ttlMinutes: number) {
  const createdAt = offerCreatedAtIso ? new Date(String(offerCreatedAtIso)) : null;
  if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
  return now.getTime() - createdAt.getTime() > ttlMinutes * 60_000;
}
export function isExpiredByExpiresAt(expiresAtIso: unknown, now: Date) {
  const s = String(expiresAtIso || '').trim();
  if (!s) return false;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() <= now.getTime();
}
export function buildPhoneMatchCandidates(rawDigits: string) {
  const digits = String(rawDigits || '').replace(/\D+/g, '').trim();
  if (!digits) return [];

  const set = new Set<string>();
  set.add(digits);
  if (!digits.startsWith('55') && (digits.length === 10 || digits.length === 11)) set.add(`55${digits}`);
  if (digits.startsWith('55')) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) set.add(stripped);
  }
  if (digits.length > 11) {
    const last11 = digits.slice(-11);
    const last10 = digits.slice(-10);
    if (last11.length === 11) set.add(last11);
    if (last10.length === 10) set.add(last10);
  }
  return Array.from(set);
}
export function isYes(text: string) {
  const t = String(text || '').trim().toLowerCase();
  return t === '1' || t === 'sim' || t === 's' || t === 'ok' || t === 'confirmo' || t === 'confirmar';
}
export function isNo(text: string) {
  const t = String(text || '').trim().toLowerCase();
  return t === '2' || t === 'não' || t === 'nao' || t === 'n' || t === 'cancelar' || t === 'recusar';
}
