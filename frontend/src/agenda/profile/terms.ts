import { PROFILES, resolveProfileKey, type AgendaProfile, type AgendaTerms } from './profiles';

/**
 * Perfil ativo da sessão. O perfil é fixo durante a sessão (vem do segmento da empresa),
 * por isso um objeto de módulo é suficiente: os componentes leem `T.professional`, etc.
 * sem precisar de hooks. `setActiveProfile` é chamado uma vez, antes de renderizar o painel.
 */
let active: AgendaProfile = PROFILES.agenda;

export function setActiveProfile(segment: unknown): AgendaProfile {
  active = PROFILES[resolveProfileKey(segment)];
  return active;
}

export function getActiveProfile(): AgendaProfile {
  return active;
}

function makeTerms(): AgendaTerms {
  const out = {} as AgendaTerms;
  for (const key of Object.keys(PROFILES.agenda.terms) as Array<keyof AgendaTerms>) {
    Object.defineProperty(out, key, { enumerable: true, get: () => active.terms[key] });
  }
  return out;
}

/** Nomenclatura do perfil ativo (ex.: `T.professionals` → "Barbeiros" | "Profissionais"). */
export const T: AgendaTerms = makeTerms();
