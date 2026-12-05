

export function getCompanyIdFromUser(user: any) {
  return String(user?.companyId || user?.company_id || user?.company || '').trim();
}
export function centsToReaisInput(cents?: number | null) {
  const safe = Number(cents ?? 0);
  if (!Number.isFinite(safe) || safe <= 0) return '';
  const reais = safe / 100;
  return reais.toFixed(2);
}
export function reaisInputToCents(raw: string) {
  const cleaned = String(raw || '').replace(',', '.').trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(0, Math.round(n * 100));
}
export const InputStyle =
  'w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all';
