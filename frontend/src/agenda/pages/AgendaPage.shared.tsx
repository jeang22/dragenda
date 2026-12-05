import { type AgendaBooking } from '@/agenda/services/agendaAttendance.service';

// --- Ícones Inline (Linear Style) ---
export const Icons = {
  ChevronLeft: () => <svg width="24" height="24" className="w-6 h-6 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>,
  ChevronRight: () => <svg width="24" height="24" className="w-6 h-6 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>,
  Calendar: () => <svg width="20" height="20" className="w-5 h-5 sm:w-[18px] sm:h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>,
  Lock: () => <svg width="20" height="20" className="w-5 h-5 sm:w-[18px] sm:h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>,
  Plus: () => <svg width="20" height="20" className="w-5 h-5 sm:w-[18px] sm:h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>,
  Close: () => <svg width="24" height="24" className="w-6 h-6 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>,
  User: () => <svg width="20" height="20" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  Clock: () => <svg width="16" height="16" className="w-4 h-4 sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  Trash: () => <svg width="16" height="16" className="w-4 h-4 sm:w-3.5 sm:h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
};
export function monthLabel(d: Date) {
  const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  return `${months[d.getMonth()]} ${d.getFullYear()}`;
}
export function initials(name: string) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^(dr|dra|sr|sra)\.?$/i.test(w));
  const a = parts[0]?.[0] || '';
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] || '' : '';
  return (a + b).toUpperCase();
}
export function minutesOfDay(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getHours() * 60 + d.getMinutes();
}
export function isCancelledStatus(status: unknown) {
  return ['CANCELLED', 'CANCELED'].includes(String(status || '').toUpperCase());
}
/** Rótulo e estilo do status real do agendamento. */
export function statusInfo(status: unknown): { label: string; cls: string } {
  const s = String(status || '').toUpperCase();
  if (s === 'CONFIRMED') return { label: 'Confirmado', cls: 'ui-status-confirmed' };
  if (s === 'COMPLETED' || s === 'DONE') return { label: 'Concluído', cls: 'ui-status-done' };
  if (s === 'PENDING_PAYMENT') return { label: 'Aguardando pagamento', cls: 'ui-status-pending' };
  if (s === 'CANCELLED' || s === 'CANCELED') return { label: 'Cancelado', cls: 'ui-status-cancelled' };
  if (s === 'NO_SHOW') return { label: 'Não compareceu', cls: 'ui-status-cancelled' };
  return { label: 'A confirmar', cls: 'ui-status-pending' };
}
export function buildRescheduledIso(targetDateKey: string, booking: AgendaBooking) {
  const [y, m, d] = targetDateKey.split('-').map((v) => Number(v));
  const origin = new Date(booking.startsAt);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (Number.isNaN(origin.getTime())) return null;
  const next = new Date(y, m - 1, d, origin.getHours(), origin.getMinutes(), origin.getSeconds(), 0);
  return Number.isNaN(next.getTime()) ? null : next.toISOString();
}
export function buildRescheduledIsoWithTime(booking: AgendaBooking, time: string) {
  const origin = new Date(booking.startsAt);
  if (Number.isNaN(origin.getTime())) return null;

  const m = String(time || '').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;

  const next = new Date(origin.getFullYear(), origin.getMonth(), origin.getDate(), hh, mm, 0, 0);
  return Number.isNaN(next.getTime()) ? null : next.toISOString();
}
export const ALL = '__all__';
