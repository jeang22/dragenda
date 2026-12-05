import { useState, useEffect, useMemo } from 'react';
import { apiCall } from '@/utils/api';
import { appLogger } from '@/utils/logger';
import { toast } from 'sonner';
import { Filter, History } from 'lucide-react';
import { MarketingCampaign } from './MarketingPage.types';
import { Card } from './MarketingPage.dateRangeControls';

export function HistoryTab() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<MarketingCampaign[]>([]);
  const [query, setQuery] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiCall<{ ok: boolean; items: MarketingCampaign[] }>({
        endpoint: '/avaliacao/marketing/campaigns',
        method: 'GET',
        params: { limit: 100, offset: 0, includeStats: 1 },
        retry: true,
      });
      setItems(Array.isArray((res as any)?.items) ? ((res as any).items as MarketingCampaign[]) : []);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar histórico'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const visible = useMemo(() => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) => String(c.name || '').toLowerCase().includes(q) || String(c.id || '').toLowerCase().includes(q));
  }, [items, query]);

  return (
    <Card className="overflow-hidden w-full">
      <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Histórico de Disparos</h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">Acompanhe o status dos envios em massa.</p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Filter className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar campanha..."
              className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              disabled={loading}
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all disabled:opacity-50 flex justify-center items-center shrink-0"
          >
            Atualizar
          </button>
        </div>
      </div>

      <div className="p-0 sm:p-4 md:p-6 w-full">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Buscando dados...</div>
        ) : visible.length === 0 ? (
          <div className="p-8 sm:p-12 text-center flex flex-col items-center justify-center">
            <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-slate-100">
              <History className="h-8 w-8 text-slate-300" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1">Nada por aqui</h3>
            <p className="text-sm text-slate-500">Crie sua primeira campanha para ver o histórico.</p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto custom-scrollbar sm:rounded-xl sm:border sm:border-slate-200">
            <div className="min-w-[800px] w-full">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Campanha</th>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider text-center">Status</th>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Total</th>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Enviados</th>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Fila</th>
                    <th className="px-4 py-3 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider text-right">Erros</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {visible.map((c) => {
                    const s = c.stats || { total: 0, pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 };
                    const pending = s.pending + s.sending;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-3 max-w-[200px]">
                          <div className="font-bold text-slate-900 truncate" title={c.name}>{c.name}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{c.createdAt ? new Date(c.createdAt).toLocaleDateString('pt-BR') : '—'}</div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest border
                            ${c.status === 'active' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 
                              c.status === 'draft' ? 'bg-slate-100 text-slate-600 border-slate-200' : 
                              'bg-amber-50 text-amber-700 border-amber-200'}`}
                          >
                            {String(c.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-700">{s.total}</td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-600">{s.sent}</td>
                        <td className="px-4 py-3 text-right font-medium text-amber-600">{pending > 0 ? pending : '-'}</td>
                        <td className="px-4 py-3 text-right font-medium text-rose-500">{s.failed > 0 ? s.failed : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
