

// --- Helpers de Lógica ---

export function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `stk_${Date.now()}_${Math.floor(Math.random() * 1e9)}`;
  }
}
export function toNumber(v: string) {
  const s = String(v || '').trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function toIsoDateFromInput(v: string) {
  const s = String(v || '').trim();
  if (!s) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export function fromIsoToDateInput(v: string | null | undefined) {
  const s = String(v || '').trim();
  if (!s) return '';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
export function calcMarginPercent(averageCost: number | null | undefined, salePrice: number | null | undefined) {
  const c = averageCost == null ? null : Number(averageCost);
  const p = salePrice == null ? null : Number(salePrice);
  if (c == null || p == null) return null;
  if (!Number.isFinite(c) || !Number.isFinite(p) || p <= 0) return null;
  const m = ((p - c) / p) * 100;
  return Number.isFinite(m) ? m : null;
}
export function formatQty(n: number) {
  if (!Number.isFinite(n)) return '0';
  const s = String(n);
  return s.includes('.') ? n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '') : s;
}
export function formatCurrency(n: number | null | undefined) {
  if (n == null) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
}
// --- Componentes de UI Auxiliares ---

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full ${className}`}>
    {children}
  </div>
);
