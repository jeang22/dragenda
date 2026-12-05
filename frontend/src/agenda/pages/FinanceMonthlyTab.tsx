import { useState, useEffect } from 'react';
import { getFinanceMonthly } from '@/agenda/services/agendaFinance.service';
import { appLogger } from '@/utils/logger';
import { toast } from 'sonner';
import { Calendar as CalendarIcon, RefreshCw } from 'lucide-react';
import { Card } from './FinancePage.statCard';
import { formatBRL } from './FinancePage.shared';

export function FinanceMonthlyTab() {
  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const resp = await getFinanceMonthly({ year });
        if (!alive) return;
        setItems(Array.isArray((resp as any)?.items) ? (resp as any).items : []);
      } catch (e: any) {
        appLogger.error(e);
        if (alive) toast.error(String(e?.message || 'Falha ao carregar evolução mensal'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [year]);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full">
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
          <div className="p-2.5 sm:p-3 bg-indigo-50/50 text-indigo-600 rounded-xl border border-indigo-100/50 shrink-0">
            <CalendarIcon size={20} className="w-5 h-5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">Evolução Mensal</h4>
            <p className="text-[10px] sm:text-sm text-slate-500 truncate">Acompanhamento consolidado do ano</p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <label className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-500 sm:normal-case sm:font-medium sm:text-slate-600 hidden sm:block">Ano Referência:</label>
          <input 
            type="number" 
            value={year} 
            onChange={(e) => setYear(Number(e.target.value))} 
            className="w-full sm:w-32 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all text-center" 
            inputMode="numeric"
          />
        </div>
      </Card>

      <Card className="w-full">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/30 w-full">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate pr-2">Histórico de Movimentações</h3>
          {loading && <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-sm text-slate-500 font-medium shrink-0"><RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> <span className="hidden sm:inline">Atualizando...</span></div>}
        </div>
        <div className="w-full overflow-x-auto custom-scrollbar">
          <div className="min-w-[600px] w-full">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-100 text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-4 sm:px-6 py-3 sm:py-4">Mês/Ano</th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 text-emerald-600">Receita Total</th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4 text-rose-600">Despesas Totais</th>
                  <th className="px-4 sm:px-6 py-3 sm:py-4">Saldo Líquido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {items.map((r: any) => {
                  const m = Number(r?.month || 0) || 0;
                  const revenue = Number(r?.revenueGross || 0) + Number(r?.incomeManual || 0);
                  const expenses = Number(r?.expensesManual || 0) + Number(r?.recurringExpenses || 0) + Number(r?.fixedSalaries || 0);
                  const net = Number(r?.net || 0) || 0;
                  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(new Date(2000, m - 1, 1));

                  return (
                    <tr key={m} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-4 sm:px-6 py-3 sm:py-4">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-slate-100 text-slate-600 font-bold flex items-center justify-center uppercase text-[10px] sm:text-xs flex-shrink-0">
                            {monthName}
                          </div>
                          <span className="font-bold text-slate-900 text-xs sm:text-sm whitespace-nowrap">{String(m).padStart(2, '0')}/{year}</span>
                        </div>
                      </td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 font-bold text-emerald-600 text-xs sm:text-sm whitespace-nowrap">{formatBRL(revenue)}</td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 font-bold text-rose-600 text-xs sm:text-sm whitespace-nowrap">{formatBRL(expenses)}</td>
                      <td className="px-4 sm:px-6 py-3 sm:py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 sm:px-3 py-1 rounded-md sm:rounded-lg font-bold text-[11px] sm:text-sm ${net >= 0 ? 'bg-slate-100 text-slate-900' : 'bg-rose-50 text-rose-700'}`}>
                          {formatBRL(net)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 sm:px-6 py-12 sm:py-16 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400">
                        <CalendarIcon className="w-8 h-8 sm:w-10 sm:h-10 mb-2 sm:mb-3 opacity-50" />
                        <p className="text-sm sm:text-base font-medium max-w-[200px] sm:max-w-none">Nenhum dado financeiro consolidado para {year}.</p>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  );
}
