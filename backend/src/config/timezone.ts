export const APP_TIMEZONE = String(process.env.APP_TIMEZONE || process.env.TZ || 'America/Sao_Paulo').trim() || 'America/Sao_Paulo';

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function clampInt(n: unknown, min: number, max: number) {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function getPartsInAppTimeZone(date: Date): ZonedParts {
  const d = date instanceof Date ? date : new Date(date as any);
  if (!Number.isFinite(d.getTime())) return { year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0 };

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value;

  return {
    year: clampInt(get('year'), 1970, 9999),
    month: clampInt(get('month'), 1, 12),
    day: clampInt(get('day'), 1, 31),
    hour: clampInt(get('hour'), 0, 23),
    minute: clampInt(get('minute'), 0, 59),
    second: clampInt(get('second'), 0, 59),
  };
}

// Returns timeZone offset (minutes) for the given instant.
// Example: Sao Paulo usually returns -180.
export function getAppTimeZoneOffsetMinutes(date: Date): number {
  const d = date instanceof Date ? date : new Date(date as any);
  if (!Number.isFinite(d.getTime())) return 0;

  const p = getPartsInAppTimeZone(d);
  const utcGuess = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = (utcGuess - d.getTime()) / 60000;
  return Number.isFinite(offset) ? offset : 0;
}

export function makeDateInAppTimeZone(parts: Partial<ZonedParts> & Pick<ZonedParts, 'year' | 'month' | 'day'>): Date {
  const year = clampInt(parts.year, 1970, 9999);
  const month = clampInt(parts.month, 1, 12);
  const day = clampInt(parts.day, 1, 31);
  const hour = clampInt(parts.hour ?? 0, 0, 23);
  const minute = clampInt(parts.minute ?? 0, 0, 59);
  const second = clampInt(parts.second ?? 0, 0, 59);

  // Use midday to get a stable offset for the date.
  const offsetAtNoon = getAppTimeZoneOffsetMinutes(new Date(Date.UTC(year, month - 1, day, 12, 0, 0)));
  const utcMillis = Date.UTC(year, month - 1, day, hour, minute, second, 0) - offsetAtNoon * 60000;
  return new Date(utcMillis);
}

export function startOfDayInAppTimeZone(date: Date): Date {
  const p = getPartsInAppTimeZone(date);
  return makeDateInAppTimeZone({ year: p.year, month: p.month, day: p.day, hour: 0, minute: 0, second: 0 });
}

export function endOfDayInAppTimeZone(date: Date): Date {
  const p = getPartsInAppTimeZone(date);
  // 23:59:59.999 local
  const end = makeDateInAppTimeZone({ year: p.year, month: p.month, day: p.day, hour: 23, minute: 59, second: 59 });
  end.setMilliseconds(999);
  return end;
}

export function getWeekdayInAppTimeZone(date: Date): number {
  const p = getPartsInAppTimeZone(date);
  // Build a UTC date for the calendar day and get its weekday (0=Sun..6=Sat).
  return new Date(Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0, 0)).getUTCDay();
}

export function formatDateTimePtBr(date: Date, options?: Intl.DateTimeFormatOptions): string {
  const d = date instanceof Date ? date : new Date(date as any);
  if (!Number.isFinite(d.getTime())) return '';

  return d.toLocaleString('pt-BR', {
    timeZone: APP_TIMEZONE,
    ...(options || null),
  });
}

export function getHourInAppTimeZone(date: Date): number {
  const p = getPartsInAppTimeZone(date);
  return p.hour;
}
