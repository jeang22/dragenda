

export function formatMoney(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function formatDate(value: string | null | undefined) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR');
}
export function resolvePlanAmount(plan: any) {
  const validity = String(plan?.validity || 'MONTHLY').toUpperCase();
  const vp = plan?.validityPrice != null ? Number(plan.validityPrice) : NaN;
  const mp = plan?.monthlyPrice != null ? Number(plan.monthlyPrice) : NaN;
  const ap = plan?.annualPrice != null ? Number(plan.annualPrice) : NaN;

  if (Number.isFinite(vp) && vp > 0) return vp;
  if (validity === 'ANNUAL' && Number.isFinite(ap) && ap > 0) return ap;
  return Number.isFinite(mp) ? mp : 0;
}
