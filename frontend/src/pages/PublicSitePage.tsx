import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicAgendaUi } from '@/services/publicAgenda';
import { HeroSkeleton } from '@/pages/public-booking/SiteSkeletons';

const BookingPage = lazy(() => import('@/pages/PublicBookingPage'));
const QueuePage = lazy(() => import('@/pages/PublicQueuePage'));

/** Entrada do site público: a empresa decide se atende com hora marcada ou por ordem de chegada. */
export default function PublicSitePage() {
  const { companyId } = useParams();
  const [mode, setMode] = useState<'appointments' | 'walkin' | null>(null);

  useEffect(() => {
    let alive = true;
    getPublicAgendaUi(String(companyId || '').trim())
      .then((r) => { if (alive) setMode(r?.serviceMode === 'walkin' ? 'walkin' : 'appointments'); })
      .catch(() => { if (alive) setMode('appointments'); }); // sem resposta: o site de agendamento mostra o erro
    return () => { alive = false; };
  }, [companyId]);

  if (!mode) return <HeroSkeleton />;
  return (
    <Suspense fallback={<HeroSkeleton />}>
      {mode === 'walkin' ? <QueuePage /> : <BookingPage />}
    </Suspense>
  );
}
