

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}
export function toYYYYMMDD(d: Date) {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
export function buildMonthGrid(anchorUTC: Date) {
  const year = anchorUTC.getUTCFullYear();
  const month = anchorUTC.getUTCMonth();

  const first = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(year, month + 1, 0));
  const startOffset = first.getUTCDay();

  const gridStart = new Date(first);
  gridStart.setUTCDate(first.getUTCDate() - startOffset);

  const days: Array<{ date: Date; inMonth: boolean; key: string }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setUTCDate(gridStart.getUTCDate() + i);
    const inMonth = d.getUTCMonth() === month;
    days.push({ date: d, inMonth, key: toYYYYMMDD(d) });
  }

  return {
    start: toYYYYMMDD(first),
    end: toYYYYMMDD(last),
    days,
  };
}
export function timeHHMM(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
