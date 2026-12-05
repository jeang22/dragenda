export type HourRange = { weekday: number; start: string; end: string };
export type DayBlock = { start: number; end: number; professionalKey: string | null };

const toMin = (t: string) => {
  const [h, m] = String(t || '').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/** Minutos de trabalho do dia somando os profissionais (mesma interseção de horários que getAvailableSlots), menos bloqueios. */
export function dayCapacityMinutes(input: {
  weekday: number;
  companyHours: HourRange[];
  professionals: Array<{ id: string; workingHours?: HourRange[] }>;
  blocks: DayBlock[];
}): number {
  const comp = input.companyHours.filter((w) => w.weekday === input.weekday);
  let total = 0;
  for (const p of input.professionals) {
    const prof = (p.workingHours || []).filter((w) => w.weekday === input.weekday);
    const ranges: Array<[number, number]> = [];
    if (prof.length && comp.length) {
      for (const a of prof) for (const c of comp) ranges.push([Math.max(toMin(a.start), toMin(c.start)), Math.min(toMin(a.end), toMin(c.end))]);
    } else {
      for (const r of prof.length ? prof : comp) ranges.push([toMin(r.start), toMin(r.end)]);
    }
    // Minuto a minuto: sobreposição de faixas e bloqueios conta uma vez só.
    const open = new Uint8Array(24 * 60);
    for (const [s, e] of ranges) for (let m = Math.max(0, s); m < Math.min(1440, e); m++) open[m] = 1;
    for (const b of input.blocks) {
      if (b.professionalKey && b.professionalKey !== p.id) continue;
      for (let m = Math.max(0, b.start); m < Math.min(1440, b.end); m++) open[m] = 0;
    }
    total += open.reduce((sum, v) => sum + v, 0);
  }
  return total;
}

export function bookedMinutes(bookings: Array<{ serviceKey: string | null }>, durationByService: Map<string, number>): number {
  return bookings.reduce((sum, b) => sum + (b.serviceKey && durationByService.get(b.serviceKey) ? durationByService.get(b.serviceKey)! : 30), 0);
}

export const WEAK_DAY_DROP = 0.3;
export const WEAK_DAY_MIN_WEEKS = 4;

/**
 * Fraco = ocupação de agora 30% ou mais abaixo da ocupação que as mesmas semanas tinham com a mesma antecedência.
 * Semana sem expediente ou sem nenhum agendamento no fim do dia não conta.
 */
export function evaluateWeakDay(input: {
  capacity: number;
  booked: number;
  samples: Array<{ capacity: number; bookedAtLead: number; bookedFinal: number }>;
}) {
  const occ = (booked: number, cap: number) => (cap > 0 ? Math.min(1, booked / cap) : 0);
  const occupancyNow = occ(input.booked, input.capacity);
  const valid = input.samples.filter((s) => s.capacity > 0 && s.bookedFinal > 0);
  const baseline = valid.length ? valid.reduce((sum, s) => sum + occ(s.bookedAtLead, s.capacity), 0) / valid.length : 0;
  const weak = input.capacity > 0 && valid.length >= WEAK_DAY_MIN_WEEKS && baseline > 0 && occupancyNow <= baseline * (1 - WEAK_DAY_DROP) + 1e-9;
  return { weak, occupancyNow, baseline, weeks: valid.length };
}

export function isCouponValidOn(metadata: unknown, dayKey: string): boolean {
  const validDate = metadata && typeof metadata === 'object' ? (metadata as any).validDate : null;
  return !validDate || String(validDate) === dayKey;
}

const WEEKDAY_CODE = ['DOMINGO', 'SEGUNDA', 'TERCA', 'QUARTA', 'QUINTA', 'SEXTA', 'SABADO'];
export const WEEKDAY_LABEL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function weekdayOfKey(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weakDayCouponCode(dayKey: string, percent: number): string {
  return `${WEEKDAY_CODE[weekdayOfKey(dayKey)]}${Math.round(percent)}`;
}
