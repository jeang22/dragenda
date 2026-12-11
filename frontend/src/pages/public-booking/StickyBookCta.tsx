import { useEffect, useState } from 'react';
import { CalendarCheck } from 'lucide-react';

/** Botão "Agendar" fixo no celular enquanto a seção de agendamento não está na tela. */
export function StickyBookCta({ enabled, label, onClick }: { enabled: boolean; label: string; onClick: () => void }) {
  const [bookingVisible, setBookingVisible] = useState(true);

  useEffect(() => {
    const el = document.getElementById('agendamento');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setBookingVisible(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!enabled || bookingVisible) return null;
  return (
    <div className="fixed bottom-0 inset-x-0 z-40 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:hidden bg-gradient-to-t from-white via-white/80 to-transparent pt-10 pointer-events-none">
      <button
        type="button"
        onClick={onClick}
        className="pointer-events-auto w-full h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-lg shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)] flex items-center justify-center gap-2"
      >
        <CalendarCheck size={20} /> {label}
      </button>
    </div>
  );
}
