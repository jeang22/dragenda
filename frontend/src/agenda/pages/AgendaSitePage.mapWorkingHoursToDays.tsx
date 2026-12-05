

export const WEEKDAYS: Array<{ id: number; label: string }> = [
  { id: 1, label: 'Segunda-feira' },
  { id: 2, label: 'Terça-feira' },
  { id: 3, label: 'Quarta-feira' },
  { id: 4, label: 'Quinta-feira' },
  { id: 5, label: 'Sexta-feira' },
  { id: 6, label: 'Sábado' },
  { id: 0, label: 'Domingo' },
];
export function buildDefaultWorkingDays() {
  const map: Record<number, { enabled: boolean; start: string; end: string }> = {};
  for (const d of WEEKDAYS) {
    map[d.id] = { enabled: d.id >= 1 && d.id <= 5, start: '09:00', end: '18:00' };
  }
  return map;
}
export function mapWorkingHoursToDays(workingHours?: Array<{ weekday: number; start: string; end: string }>) {
  const base = buildDefaultWorkingDays();
  if (!Array.isArray(workingHours) || workingHours.length === 0) return base;
  for (const w of workingHours) {
    const weekday = Number(w?.weekday);
    if (!Number.isFinite(weekday) || weekday < 0 || weekday > 6) continue;
    base[weekday] = { enabled: true, start: String(w?.start || '09:00'), end: String(w?.end || '18:00') };
  }
  return base;
}
