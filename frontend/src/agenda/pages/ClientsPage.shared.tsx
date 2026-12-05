import { type AgendaClient } from '@/agenda/services/agendaClients.service';

// --- Helpers (Mantidos intactos) ---

export function normalizePhone(raw: string) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export function fmtPhone(phone: string) {
  const p = String(phone || '').replace(/\D+/g, '');
  if (p.length === 11) return `(${p.slice(0, 2)}) ${p.slice(2, 7)}-${p.slice(7)}`;
  if (p.length === 10) return `(${p.slice(0, 2)}) ${p.slice(2, 6)}-${p.slice(6)}`;
  return p;
}
export function fmtDateTime(iso: string | null | undefined) {
  const s = String(iso || '').trim();
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}
export function originLabel(o: AgendaClient['originLast']) {
  if (o === 'totem_checkin') return 'Totem (check-in)';
  if (o === 'totem_booking') return 'Totem (agendamento)';
  if (o === 'totem_review') return 'Totem (avaliação)';
  if (o === 'site_booking') return 'Site (agendamento)';
  if (o === 'ai_booking') return 'IA (agendamento)';
  if (o === 'whatsapp') return 'WhatsApp';
  if (o === 'atendimento') return 'Atendimento';
  if (o === 'importacao') return 'Importação';
  return String(o || '—');
}
export function fmtDateOnly(isoOrYmd: string | null | undefined) {
  const s = String(isoOrYmd || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
export function toIsoFromDateInput(v: string) {
  const s = String(v || '').trim();
  if (!s) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export function newNowIso() {
  return new Date().toISOString();
}
// --- Componentes Visuais Auxiliares (Inline para manter arquivo único) ---

export const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-sm uppercase tracking-wider font-bold text-slate-400 mb-4 mt-2 px-1">
    {children}
  </h3>
);
export const InputGroup = ({ label, children, subLabel }: { label: string; subLabel?: string; children: React.ReactNode }) => (
  <div className="flex flex-col gap-1.5 w-full">
    <label className="text-sm font-medium text-slate-700 ml-1">
      {label} {subLabel && <span className="text-xs font-normal text-slate-400 ml-1">{subLabel}</span>}
    </label>
    {children}
  </div>
);
