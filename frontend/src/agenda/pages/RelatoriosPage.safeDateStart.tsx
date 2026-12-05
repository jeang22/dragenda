

export function clampDate(d: Date) {
  return Number.isNaN(d.getTime()) ? null : d;
}
export function safeDateStart(yyyyMMdd: string) {
  const d = clampDate(new Date(`${yyyyMMdd}T00:00:00`));
  return d;
}
export function safeDateEnd(yyyyMMdd: string) {
  const d = clampDate(new Date(`${yyyyMMdd}T23:59:59.999`));
  return d;
}
