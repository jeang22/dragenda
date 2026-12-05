import { AgendaBlock } from './agendaAttendance.routes.types';

export function hasBlockConflict(blocks: AgendaBlock[], startsAt: Date, professionalKey: string | null) {
  // Backwards-compatible wrapper (kept for safety). Use the interval-aware overload below.
  const end = new Date(startsAt.getTime() + 1);
  return hasBlockConflictInterval(blocks, startsAt, end, professionalKey);
}
export function hasBlockConflictInterval(blocks: AgendaBlock[], startsAt: Date, endsAt: Date, professionalKey: string | null) {
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return false;

  for (const b of blocks) {
    if (b.professionalKey && professionalKey && b.professionalKey !== professionalKey) continue;
    if (b.professionalKey && !professionalKey) continue;

    const bStart = new Date(b.startsAt).getTime();
    const bEnd = new Date(b.endsAt).getTime();
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd) || bEnd <= bStart) continue;
    // overlap check: [start,end) vs [bStart,bEnd)
    if (startMs < bEnd && bStart < endMs) return true;
  }

  return false;
}
