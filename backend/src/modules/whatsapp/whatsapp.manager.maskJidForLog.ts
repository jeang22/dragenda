

export function normalizeJidToPhone(jidRaw?: string | null) {
  if (!jidRaw) return '';
  const raw = String(jidRaw).split(':')[0];
  // Baileys can emit `@lid` (Linked Device ID) chats; those are not stable phone numbers.
  // When that happens, we must rely on senderPn/participant to resolve the real phone.
  if (/@lid$/i.test(raw)) return '';
  // Groups and broadcast JIDs are NOT phone numbers. Treat them as unresolved.
  // Otherwise we may accidentally interpret the group numeric id as a phone and reply to a non-existent contact.
  if (/@g\.us$/i.test(raw)) return '';
  if (/@broadcast$/i.test(raw)) return '';
  return raw.replace(/@s\.whatsapp\.net$/, '').replace(/\D+/g, '').trim();
}
export function maskPhoneForLog(phoneRaw: unknown) {
  const digits = String(phoneRaw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
}
export function maskJidForLog(jidRaw: unknown) {
  const raw = String(jidRaw || '').trim();
  if (!raw) return '';
  if (/@lid$/i.test(raw)) return '@lid';
  if (/@g\.us$/i.test(raw)) {
    const base = raw.replace(/@g\.us$/i, '').trim();
    if (!base) return '@g.us';
    const cleaned = base.replace(/[^a-zA-Z0-9\-]/g, '');
    if (cleaned.length <= 8) return `${cleaned.replace(/\d/g, '*')}@g.us`;
    return `${cleaned.slice(0, 4)}…${cleaned.slice(-4)}@g.us`;
  }
  if (/@broadcast$/i.test(raw)) return '@broadcast';
  const phone = normalizeJidToPhone(raw);
  return phone ? `${maskPhoneForLog(phone)}@s.whatsapp.net` : raw.replace(/\d/g, '*');
}
