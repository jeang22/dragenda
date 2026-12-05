

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}
export function toYYYYMMDDLocal(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function startOfWeekLocal(anchor: Date) {
  const d = new Date(anchor);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}
export function buildWeekDays(anchor: Date) {
  const start = startOfWeekLocal(anchor);
  const days: Array<{ date: Date; key: string }> = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push({ date: d, key: toYYYYMMDDLocal(d) });
  }
  return {
    start: toYYYYMMDDLocal(start),
    end: toYYYYMMDDLocal(days[6].date),
    days,
  };
}
export function buildMonthGrid(anchorLocal: Date) {
  const year = anchorLocal.getFullYear();
  const month = anchorLocal.getMonth();

  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startOffset = first.getDay();

  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - startOffset);

  const days: Array<{ date: Date; inMonth: boolean; key: string }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const inMonth = d.getMonth() === month;
    days.push({ date: d, inMonth, key: toYYYYMMDDLocal(d) });
  }

  return {
    start: toYYYYMMDDLocal(first),
    end: toYYYYMMDDLocal(last),
    days,
  };
}
export function timeHHMM(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function hhmm(min: number) {
  return `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
}
