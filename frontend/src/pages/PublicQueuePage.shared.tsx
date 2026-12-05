import { type QueueProfessional } from '@/services/agendaQueue';

export const POLL_MS = 6000;
export const pad3 = (n: number) => String(n).padStart(3, '0');
export const money = (n: number) => (n > 0 ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '');
export function fmtWait(min: number | null | undefined) {
  if (min == null) return '—';
  if (min <= 2) return 'agora';
  const r = Math.max(5, Math.round(min / 5) * 5);
  return r < 60 ? `~${r} min` : `~${Math.floor(r / 60)}h${r % 60 ? String(r % 60).padStart(2, '0') : ''}`;
}
export const clockAt = (min: number) => new Date(Date.now() + min * 60000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const STATE_LABEL: Record<QueueProfessional['state'], string> = { free: 'Livre', busy: 'Atendendo', paused: 'Em pausa', closed: 'Fora do expediente' };
