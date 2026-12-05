// Previsão da fila (função pura, testada em agendaQueue.sim.test.ts).

export type SimBarber = { key: string; freeAtMin: number };
export type SimTicket = { id: string; professionalKey: string | null; durationMin: number };
export type SimResult = { professionalKey: string; waitMin: number; ahead: number };

/** Percorre a fila na ordem e entrega cada senha ao profissional elegível que ficaria livre primeiro. */
export function simulateQueue(barbers: SimBarber[], tickets: SimTicket[]): Map<string, SimResult> {
  const free = new Map(barbers.map((b) => [b.key, Math.max(0, b.freeAtMin)]));
  const order = barbers.map((b) => b.key);
  const out = new Map<string, SimResult>();
  const starts: number[] = [];
  for (const t of tickets) {
    const eligible = order.filter((k) => !t.professionalKey || k === t.professionalKey);
    if (eligible.length === 0) continue;
    const key = eligible.reduce((best, k) => (free.get(k)! < free.get(best)! ? k : best), eligible[0]);
    const wait = free.get(key)!;
    out.set(t.id, { professionalKey: key, waitMin: wait, ahead: starts.filter((s) => s < wait).length });
    starts.push(wait);
    free.set(key, wait + Math.max(5, t.durationMin));
  }
  return out;
}

