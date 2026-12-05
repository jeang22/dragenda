import { useMemo } from 'react';
import { PublicAgendaWorkingHoursDay } from '@/services/publicAgenda';

export function useScheduleHelpers() {

  const timeToMinutes = (timeStr: string) => {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  };

  const minutesToTime = (minutes: number) => {
    const h = Math.floor(minutes / 60).toString().padStart(2, '0');
    const m = (minutes % 60).toString().padStart(2, '0');
    return `${h}:${m}`;
  };

  const todayString = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const isPastDate = (dateStr: string) => {
    if (!dateStr) return false;
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return false;
    const date = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    date.setHours(0, 0, 0, 0);
    return date.getTime() < today.getTime();
  };

  const getWeekday = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d).getDay();
  };

  const getRangesForDay = (hours: PublicAgendaWorkingHoursDay[], weekday: number | null) => {
    if (weekday == null) return [];
    return hours.filter((h) => h.weekday === weekday).map((h) => ({ start: h.start, end: h.end })).filter((h) => h.start && h.end);
  };

  const intersectRanges = (a: Array<{ start: string; end: string }>, b: Array<{ start: string; end: string }>) => {
    const out: Array<{ start: string; end: string }> = [];
    for (const ra of a) {
      for (const rb of b) {
        const start = Math.max(timeToMinutes(ra.start), timeToMinutes(rb.start));
        const end = Math.min(timeToMinutes(ra.end), timeToMinutes(rb.end));
        if (end > start) out.push({ start: minutesToTime(start), end: minutesToTime(end) });
      }
    }
    return out;
  };

  return { getWeekday, getRangesForDay, intersectRanges, isPastDate, todayString, timeToMinutes, minutesToTime };
}
