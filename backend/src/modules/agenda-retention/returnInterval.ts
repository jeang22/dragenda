// Intervalo de retorno de cada cliente, calculado pelas visitas (puro, sem banco).
// Datas são chaves de dia 'AAAA-MM-DD' já no fuso do app; a aritmética é em UTC para não sofrer horário de verão.

export const RETURN_MIN_DAYS = 7;
export const RETURN_MAX_DAYS = 90;
export const RETURN_MIN_VISITS = 3;
export const RETURN_LAST_VISITS = 6;

const DAY_MS = 24 * 60 * 60 * 1000;
const keyToMs = (key: string) => Date.parse(`${key}T00:00:00Z`);

export function addDaysToKey(key: string, n: number): string {
  return new Date(keyToMs(key) + n * DAY_MS).toISOString().slice(0, 10);
}

export function diffDayKeys(a: string, b: string): number {
  return Math.round((keyToMs(a) - keyToMs(b)) / DAY_MS);
}

export function computeReturnInterval(visitDayKeys: string[], fallbackDays: number): { days: number; fromHistory: boolean } {
  const visits = [...new Set(visitDayKeys)].sort().slice(-RETURN_LAST_VISITS);
  if (visits.length < RETURN_MIN_VISITS) return { days: fallbackDays, fromHistory: false };
  const gaps = visits.slice(1).map((key, i) => diffDayKeys(key, visits[i])).sort((x, y) => x - y);
  const mid = Math.floor(gaps.length / 2);
  const median = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
  return { days: Math.min(RETURN_MAX_DAYS, Math.max(RETURN_MIN_DAYS, Math.round(median))), fromHistory: true };
}

export type VisitRow = { phone: string; dayKey: string; name: string | null; serviceKey: string | null };

export type ReturnProfile = {
  phone: string;
  name: string | null;
  lastVisitKey: string;
  lastServiceKey: string | null;
  intervalDays: number;
  fromHistory: boolean;
  dueKey: string;
};

export function buildReturnProfiles(rows: VisitRow[], fallbackDays: number): ReturnProfile[] {
  const byPhone = new Map<string, VisitRow[]>();
  for (const r of rows) {
    const list = byPhone.get(r.phone);
    if (list) list.push(r);
    else byPhone.set(r.phone, [r]);
  }
  return [...byPhone.entries()].map(([phone, visits]) => {
    const last = visits.reduce((a, b) => (b.dayKey >= a.dayKey ? b : a));
    const { days, fromHistory } = computeReturnInterval(visits.map((v) => v.dayKey), fallbackDays);
    return {
      phone,
      name: last.name,
      lastVisitKey: last.dayKey,
      lastServiceKey: last.serviceKey,
      intervalDays: days,
      fromHistory,
      dueKey: addDaysToKey(last.dayKey, days),
    };
  });
}
