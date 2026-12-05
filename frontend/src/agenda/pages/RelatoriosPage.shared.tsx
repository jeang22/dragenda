

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export function parseHHMM(raw: string): number | null {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}
export function formatBRL(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number.isFinite(v) ? v : 0);
}
export function formatPct(v: number) {
  if (!Number.isFinite(v)) return '—';
  return `${v.toFixed(0)}%`;
}
export function isCancelledStatus(status: unknown) {
  const s = String(status || '').trim().toUpperCase();
  return s === 'CANCELLED' || s === 'CANCELED';
}
export function toCsv(rows: string[][]) {
  const esc = (v: string) => {
    const s = String(v ?? '');
    if (/[";\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return rows.map((r) => r.map(esc).join(';')).join('\n');
}
export function ChartTooltip({ active, payload, label, valueFormatter }: any) {
  if (!active || !payload || !payload.length) return null;
  const v = payload[0]?.value;
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3 shadow-xl z-50">
      <div className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-sm font-bold text-slate-900 mt-1">{valueFormatter ? valueFormatter(v) : String(v)}</div>
    </div>
  );
}
