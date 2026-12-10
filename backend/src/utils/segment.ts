/**
 * Perfis do DRAgenda. O perfil de uma empresa é o próprio `Company.segment`:
 *  - agenda    → agendamentos genéricos (clínicas, serviços, salões)
 *  - barbearia → perfil Barbearia
 *  - studio    → perfil Studio
 * Todos usam as mesmas APIs; o perfil só muda nomenclatura, tema e presets no frontend.
 */
export const AGENDA_PROFILES = ['agenda', 'barbearia', 'studio', 'tatuagem'] as const;
export type AgendaProfile = (typeof AGENDA_PROFILES)[number];

/** Todos os perfis compartilham os mesmos planos SaaS. */
export const PLAN_SEGMENT = 'agenda';

export function normalizeSegment(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

export function isAgendaSegment(value: unknown): boolean {
  return (AGENDA_PROFILES as readonly string[]).includes(normalizeSegment(value));
}

// Compat com os módulos de agenda/avaliação herdados: aqui os dois significam "é uma empresa do DRAgenda".
export const isAgendaOrAvaliacaoSegment = isAgendaSegment;
