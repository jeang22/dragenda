

export function normalizeRole(role: unknown) {
  return String(role || '').trim().toLowerCase();
}
