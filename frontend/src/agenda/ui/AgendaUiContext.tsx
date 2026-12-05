import { createContext, useContext, useMemo } from 'react';

import { type AgendaUiVariant } from '@/agenda/services/agendaUi.service';
import { useAuth } from '@/contexts/AuthContext';
import { setActiveProfile } from '@/agenda/profile/terms';
import type { AgendaProfile } from '@/agenda/profile/profiles';

export type AgendaUiTerms = {
  servicesPlural: string;
  serviceSingular: string;
};

export type AgendaUi = {
  loading: boolean;
  variant: AgendaUiVariant;
  terms: AgendaUiTerms;
  panelStoragePrefix: string;
  panelTitle: string;
  /** Perfil da empresa (agenda | barbearia | studio): nomenclatura, tema e presets */
  profile: AgendaProfile;
};

const AgendaUiContext = createContext<AgendaUi | null>(null);

export function AgendaUiProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const segment = currentUser?.segment;

  const value = useMemo<AgendaUi>(() => {
    // O perfil é fixo na sessão: ativa a nomenclatura antes de renderizar o painel.
    const profile = setActiveProfile(segment);
    return {
      loading: false,
      variant: 'estetica',
      terms: { servicesPlural: profile.terms.menuServices, serviceSingular: 'Serviço' },
      panelStoragePrefix: profile.storagePrefix,
      // O nome exibido no painel vem do branding da empresa (Configurações > Aparência);
      // este é só o fallback do perfil.
      panelTitle: profile.terms.menuDashboard,
      profile,
    };
  }, [segment]);

  return <AgendaUiContext.Provider value={value}>{children}</AgendaUiContext.Provider>;
}

export function useAgendaUi() {
  const ctx = useContext(AgendaUiContext);
  if (!ctx) throw new Error('useAgendaUi must be used within AgendaUiProvider');
  return ctx;
}
