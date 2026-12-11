import React from 'react';
import { useEffect } from 'react';
import { getPublicAgendaBusy, PublicAgendaBusyInterval, getPublicAgendaHours, getPublicAgendaUi, getPublicAgendaServices, getPublicAgendaProfessionals, getPublicAgendaCustomerProfiles } from '@/services/publicAgenda';
import { setActiveProfile } from '@/agenda/profile/terms';

export function usePublicAgendaLoaders({ resolvedCompanyId, items, selections, busyKey, busyCache, setBusyCache, setLoading, setError, setUi, setServices, setProfessionals, setCompanyWorkingHours, setModalAddQty, modalServiceId, step, customerSession, setProfilesError, setProfilesLoading, setProfiles }: { resolvedCompanyId: string; items: import("@/pages/public-booking/types").BookingItem[]; selections: import("@/pages/public-booking/types").SelectionState; busyKey: (date: string, proId: string) => string; busyCache: Record<string, import("@/services/publicAgenda").PublicAgendaBusyInterval[]>; setBusyCache: React.Dispatch<React.SetStateAction<Record<string, import("@/services/publicAgenda").PublicAgendaBusyInterval[]>>>; setLoading: React.Dispatch<React.SetStateAction<boolean>>; setError: React.Dispatch<React.SetStateAction<string>>; setUi: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaUiConfig>>; setServices: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaService[]>>; setProfessionals: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaProfessional[]>>; setCompanyWorkingHours: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaWorkingHoursDay[]>>; setModalAddQty: React.Dispatch<React.SetStateAction<number>>; modalServiceId: string; step: number; customerSession: import("@/pages/public-booking/types").CustomerSession; setProfilesError: React.Dispatch<React.SetStateAction<string>>; setProfilesLoading: React.Dispatch<React.SetStateAction<boolean>>; setProfiles: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaCustomerProfile[]>> }) {


  useEffect(() => {
    if (!resolvedCompanyId) return;
    const pairs = new Set<string>();
    for (const it of items) {
      const sel = selections[it.id];
      if (!sel?.date || !sel?.proId) continue;
      pairs.add(busyKey(sel.date, sel.proId));
    }
    if (pairs.size === 0) return;

    let alive = true;
    (async () => {
      const missing = Array.from(pairs).filter((k) => busyCache[k] == null);
      if (missing.length === 0) return;

      for (const k of missing) {
        if (!alive) return;
        const [date, proId] = k.split('::');
        try {
          const resp = await getPublicAgendaBusy({ companyId: resolvedCompanyId, date, professionalKey: proId || null });
          if (!alive) return;
          const list = Array.isArray((resp as any)?.busy) ? ((resp as any).busy as PublicAgendaBusyInterval[]) : [];
          setBusyCache((prev) => ({ ...prev, [k]: list }));
        } catch (e) {
          if (!alive) return;
          setBusyCache((prev) => ({ ...prev, [k]: [] }));
        }
      }
    })();

    return () => { alive = false; };
  }, [resolvedCompanyId, items, selections, busyCache]);


  // --- Business Logic ---

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!resolvedCompanyId) return;
      setLoading(true);
      setError(null);
      try {
        const hoursPromise = getPublicAgendaHours(resolvedCompanyId).catch(() => ({ workingHours: [] } as any));
        const [uiResp, servicesResp, professionalsResp, hoursResp] = await Promise.all([
          getPublicAgendaUi(resolvedCompanyId),
          getPublicAgendaServices(resolvedCompanyId),
          getPublicAgendaProfessionals(resolvedCompanyId),
          hoursPromise,
        ]);

        if (!alive) return;
        setUi(uiResp?.ui || {});
        setActiveProfile((uiResp as any)?.profile);
        const priceMode = servicesResp?.priceMode || 'fixo';
        const filteredServices = (servicesResp?.services || [])
          .filter((s) => (s?.active ?? true) !== false)
          .map((s) => ({ ...s, quoteOnly: priceMode === 'orcamento' || (priceMode === 'misto' && s.quoteOnly === true) }));
        setServices(filteredServices);
        const filteredProfessionals = (professionalsResp?.professionals || []).filter((p) => (p?.active ?? true) !== false);
        setProfessionals(filteredProfessionals);
        setCompanyWorkingHours(Array.isArray(hoursResp?.workingHours) ? hoursResp.workingHours : []);
      } catch (err: any) {
        if (!alive) return;
        setError(String(err?.message || 'Falha ao carregar agenda'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [resolvedCompanyId]);


  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const rootEl = typeof document !== 'undefined' ? (document.getElementById('root') as HTMLElement | null) : null;
    const previousRootOverflow = rootEl?.style.overflow;
    const previousRootOverflowY = rootEl?.style.overflowY;
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'auto';
    if (rootEl) {
      rootEl.style.overflow = 'auto';
      rootEl.style.overflowY = 'auto';
      (rootEl.style as any).WebkitOverflowScrolling = 'touch';
    }
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      if (rootEl) {
        rootEl.style.overflow = previousRootOverflow ?? '';
        rootEl.style.overflowY = previousRootOverflowY ?? '';
      }
    };
  }, []);


  useEffect(() => {
    setModalAddQty(1);
  }, [modalServiceId]);


  useEffect(() => {
    let alive = true;
    (async () => {
      if (step !== 3) return;
      if (!resolvedCompanyId) return;
      if (!customerSession?.token) return;

      setProfilesError(null);
      setProfilesLoading(true);
      try {
        const resp = await getPublicAgendaCustomerProfiles({ companyId: resolvedCompanyId, token: customerSession.token });
        if (!alive) return;
        setProfiles(Array.isArray(resp?.profiles) ? resp.profiles : []);
      } catch (err: any) {
        if (!alive) return;
        setProfilesError(String(err?.message || 'Falha ao carregar perfis'));
      } finally {
        if (alive) setProfilesLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [customerSession?.token, resolvedCompanyId, step]);


  useEffect(() => {
    if (step > 1) {
      const timer = setTimeout(() => {
        document.getElementById('agendamento')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [step]);

  return {  };
}
