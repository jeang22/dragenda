

export function normalizePhoneForWhatsapp(raw: unknown): string | null {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return null;
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}
