

export let botFollowUpTickRunning = false;

// RECOVERED after a tooling mishap: getBotFollowUp15mMinutes, isBarberOrStudioSegment and parseIsoDate are copies of the
// identical helpers in agendaWhatsAppAgent.state.ts / agendaWhatsAppReminderReplies.service.ts; getReminderWindow is
// reconstructed from the same window math inlined in whatsapp.routes.ts (reminder preview). Review against production behavior.
export function getBotFollowUp15mMinutes(): number {
  const rawGeneric = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_MINUTES || '').trim();
  const rawLegacy = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_15M_MINUTES || '').trim();
  const raw = rawGeneric || rawLegacy;

  const n = raw ? Number(raw) : 20;
  if (!Number.isFinite(n)) return 20;
  return Math.max(1, Math.round(n));
}

export function isBarberOrStudioSegment(segmentRaw: unknown): boolean {
  const s = String(segmentRaw || '').trim().toLowerCase();
  return s === 'barbearia' || s === 'barber' || s === 'studio' || s === 'tatuagem';
}

export function parseIsoDate(raw: unknown): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function getReminderWindow(now: Date, minutesBefore: number): { windowStart: Date; windowEnd: Date } {
  const gracePastMinutesRaw = String(process.env.AGENDA_WHATSAPP_REMINDER_GRACE_PAST_MINUTES || '').trim();
  const gracePastMinutes = gracePastMinutesRaw ? Number(gracePastMinutesRaw) : 15;
  const gracePastMs = Number.isFinite(gracePastMinutes) && gracePastMinutes > 0 ? gracePastMinutes * 60_000 : 0;

  const windowFutureMinutesRaw = String(process.env.AGENDA_WHATSAPP_REMINDER_WINDOW_FUTURE_MINUTES || '').trim();
  const windowFutureMinutes = windowFutureMinutesRaw ? Number(windowFutureMinutesRaw) : 5;
  const futureMs = Number.isFinite(windowFutureMinutes) && windowFutureMinutes > 0 ? windowFutureMinutes * 60_000 : 5 * 60_000;

  const target = new Date(now.getTime() + minutesBefore * 60_000);
  return { windowStart: new Date(target.getTime() - gracePastMs), windowEnd: new Date(target.getTime() + futureMs) };
}
