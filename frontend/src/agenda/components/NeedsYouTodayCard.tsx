import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, FileText, Wallet, CalendarCheck, type LucideIcon } from 'lucide-react';

import { PRODUCT } from '@/config/product';
import { getAttentionCounts, type AttentionCounts } from '@/agenda/services/agendaAttention.service';
import { appLogger } from '@/utils/logger';

type Item = { key: keyof AttentionCounts; label: string; path: string; Icon: LucideIcon };

const ITEMS: Item[] = [
  { key: 'conversations', label: 'Conversas pra responder', path: 'conversas', Icon: MessageCircle },
  { key: 'quotes', label: 'Orçamentos a enviar', path: 'quadro', Icon: FileText },
  { key: 'deposits', label: 'Sinais pendentes', path: 'agenda', Icon: Wallet },
  { key: 'toConfirm', label: 'A confirmar hoje', path: 'agenda', Icon: CalendarCheck },
];

/** "Precisa de você hoje": some quando não há nada esperando o dono. */
export function NeedsYouTodayCard() {
  const [counts, setCounts] = useState<AttentionCounts | null>(null);

  useEffect(() => {
    let alive = true;
    getAttentionCounts()
      .then((r) => { if (alive) setCounts(r); })
      .catch((err) => appLogger.warn('attention_counts_failed', { err: String(err?.message || err) }));
    return () => { alive = false; };
  }, []);

  if (!counts) return null;
  const visible = ITEMS.filter((i) => (counts[i.key] || 0) > 0);
  if (!visible.length) return null;

  return (
    <section aria-labelledby="needs-you-title" className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5">
      <h2 id="needs-you-title" className="text-sm font-bold text-slate-900 mb-3">Precisa de você hoje</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {visible.map(({ key, label, path, Icon }) => (
          <Link
            key={key}
            to={`${PRODUCT.basePath}/${path}`}
            className="flex items-center gap-3 rounded-xl bg-white border border-amber-100 px-3 py-3 hover:border-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <span className="w-10 h-10 shrink-0 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center"><Icon size={18} aria-hidden="true" /></span>
            <span className="min-w-0">
              <span className="block text-2xl font-black text-slate-900 tnum leading-none">{counts[key]}</span>
              <span className="block text-xs font-semibold text-slate-600 mt-1">{label}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
