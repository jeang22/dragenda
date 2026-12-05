

export function canonicalTime(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(11, 16);
  return String(value || '').slice(0, 5);
}
