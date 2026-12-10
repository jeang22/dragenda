/**
 * Perfis do Studio Time. O perfil de uma empresa é o próprio `Company.segment`:
 *  - agenda    → agendamentos genéricos (clínicas, serviços, salões)
 *  - barbearia → perfil Barbearia
 *  - studio    → perfil Studio
 * Todos usam as mesmas APIs; o perfil só muda nomenclatura, tema e presets no frontend.
 */
export const AGENDA_PROFILES = ['agenda', 'barbearia', 'studio', 'tatuagem'] as const;
export type AgendaProfile = (typeof AGENDA_PROFILES)[number];

/** Tipo de um plano SaaS: um perfil ou `todos` (vale para qualquer perfil). */
export const PLAN_SEGMENTS = ['barbearia', 'studio', 'tatuagem', 'agenda', 'todos'] as const;
export type PlanSegment = (typeof PLAN_SEGMENTS)[number];

export function normalizeSegment(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

/** Tipos de plano que uma empresa pode ver/comprar: o dela e `todos`. */
export function planSegmentsFor(companySegment: unknown): string[] {
  const s = normalizeSegment(companySegment);
  return isAgendaSegment(s) ? [s, 'todos'] : ['todos'];
}

/** Cupom sem tipo (ou `todos`) vale para qualquer empresa; com tipo, só para aquele. */
export function couponAppliesToSegment(couponSegment: string | null | undefined, companySegment: unknown): boolean {
  const c = normalizeSegment(couponSegment);
  return !c || c === 'todos' || c === normalizeSegment(companySegment);
}

export function isAgendaSegment(value: unknown): boolean {
  return (AGENDA_PROFILES as readonly string[]).includes(normalizeSegment(value));
}

// Compat com os módulos de agenda/avaliação herdados: aqui os dois significam "é uma empresa do Studio Time".
export const isAgendaOrAvaliacaoSegment = isAgendaSegment;
