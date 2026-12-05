

export function normalizePhone(raw: string) {
  return String(raw || '').replace(/\D+/g, '');
}
export function isValidPhone(phone: string) {
  const digits = normalizePhone(phone);
  return digits.length >= 8 && digits.length <= 15;
}
