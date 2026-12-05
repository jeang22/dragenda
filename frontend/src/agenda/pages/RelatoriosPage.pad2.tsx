

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}
export function toYYYYMMDD(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
