import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicAgendaHours, getPublicAgendaProfessionals, getPublicAgendaServices, getPublicAgendaUi, peekPublicAgendaUi } from '@/services/publicAgenda';
import { setActiveProfile } from '@/agenda/profile/terms';
import { HeroSkeleton } from '@/pages/public-booking/SiteSkeletons';

const loadBookingPage = () => import('@/pages/PublicBookingPage');
const BookingPage = lazy(loadBookingPage);
const QueuePage = lazy(() => import('@/pages/PublicQueuePage'));

type Mode = 'appointments' | 'walkin';
const modeOf = (r: { serviceMode?: string } | null | undefined): Mode => (r?.serviceMode === 'walkin' ? 'walkin' : 'appointments');

/** Entrada do site público: a empresa decide se atende com hora marcada ou por ordem de chegada. */
export default function PublicSitePage() {
  const { companyId } = useParams();
  const cid = String(companyId || '').trim();
  // Com o /ui embutido no HTML (ou guardado de outra visita) a página já sabe o modo e a cor.
  const [mode, setMode] = useState<Mode | null>(() => {
    const known = peekPublicAgendaUi(cid);
    if (!known) return null;
    setActiveProfile(known.profile);
    return modeOf(known);
  });

  useEffect(() => {
    let alive = true;
    // Baixa o código e os dados da página junto com o /ui, em vez de um depois do outro.
    if (peekPublicAgendaUi(cid)?.serviceMode !== 'walkin') {
      void loadBookingPage();
      for (const get of [getPublicAgendaServices, getPublicAgendaProfessionals, getPublicAgendaHours]) get(cid).catch(() => undefined);
    }
    getPublicAgendaUi(cid)
      .then((r) => { if (alive) { setActiveProfile(r?.profile); setMode(modeOf(r)); } })
      .catch(() => { if (alive) setMode((m) => m || 'appointments'); }); // sem resposta: o site de agendamento mostra o erro
    return () => { alive = false; };
  }, [cid]);

  if (!mode) return <HeroSkeleton />;
  return (
    <Suspense fallback={<HeroSkeleton />}>
      {mode === 'walkin' ? <QueuePage /> : <BookingPage />}
    </Suspense>
  );
}
