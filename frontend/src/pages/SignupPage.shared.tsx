import { PlanRow } from './SignupPage.types';

export function formatMoney(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function isTrialPlan(plan: PlanRow) {
  const m = plan.modules as any;
  const days = Number(m?.trial?.days ?? m?.trialDays ?? NaN);
  if (Number.isFinite(days) && days > 0) return true;
  const name = String(plan.name || '').toLowerCase();
  return name.includes('teste') && (name.includes('gr') || name.includes('grat'));
}
export function slugifyCompanyId(value: unknown) {
  const raw = String(value || '').trim().toLowerCase();
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}
export function isValidCompanyId(value: string) {
  if (!value) return false;
  if (value.length < 3 || value.length > 64) return false;
  return /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(value);
}
