import { useState, useEffect } from 'react';
import { getFinanceDre } from '@/agenda/services/agendaFinance.service';
import { appLogger } from '@/utils/logger';
import { toast } from 'sonner';
import { PieChart, Calendar as CalendarIcon, RefreshCw } from 'lucide-react';
import { Card } from './FinancePage.statCard';
import { formatBRL } from './FinancePage.shared';

export function FinanceDreTab() {
  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [loading, setLoading] = useState(false);
  const [dre, setDre] = useState<any>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const resp = await getFinanceDre({ month, year });
        if (!alive) return;
        setDre(resp as any);
      } catch (e: any) {
        appLogger.error(e);
        if (alive) toast.error(String(e?.message || 'Falha ao carregar DRE'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [month, year]);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full">
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full">
        <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
          <div className="p-2.5 sm:p-3 bg-indigo-50/50 text-indigo-600 rounded-xl border border-indigo-100/50 shrink-0">
            <PieChart size={20} className="w-5 h-5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">DRE Gerencial</h4>
            <p className="text-[10px] sm:text-sm text-slate-500 truncate">Demonstrativo de Resultado Simplificado</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-40 min-w-0">
            <select 
              value={month} 
              onChange={(e) => setMonth(Number(e.target.value))} 
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all appearance-none cursor-pointer pr-8"
            >
              {Array.from({ length: 12 }).map((_, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2000, idx, 1)).replace(/^\w/, c => c.toUpperCase())}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-500">
              <CalendarIcon size={14} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <input 
            type="number" 
            value={year} 
            onChange={(e) => setYear(Number(e.target.value))} 
            className="w-20 sm:w-28 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all text-center shrink-0" 
            inputMode="numeric"
          />
        </div>
      </Card>

      <div className="max-w-4xl mx-auto w-full">
        <Card className="overflow-hidden w-full">
          <div className="px-4 sm:px-8 py-4 sm:py-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50/30 gap-2 w-full">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">Relatório de Resultado • {String(month).padStart(2, '0')}/{year}</h3>
            {loading && <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-sm text-slate-500 font-medium shrink-0"><RefreshCw className="w-3.5 h-3.5 sm:w-4 h-4 animate-spin" /> Processando...</div>}
          </div>
          
          <div className="p-4 sm:p-8 space-y-6 w-full bg-white">
            {/* Bloco de Receitas */}
            <div className="w-full">
              <h4 className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-emerald-600 mb-3 sm:mb-4 flex items-center gap-2">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 shrink-0"></span>
                Receitas Operacionais
              </h4>
              <div className="space-y-3 sm:space-y-4 pl-2 sm:pl-4 text-xs sm:text-base w-full">
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Receita Bruta (Atendimentos)</span>
                  <span className="font-bold text-slate-900 shrink-0">{formatBRL(Number(dre?.revenueGross || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Receitas Manuais e Extras</span>
                  <span className="font-bold text-slate-900 shrink-0">{formatBRL(Number(dre?.incomeManual || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between pt-2 sm:pt-3 border-t border-slate-100/60 mt-1 sm:mt-2 gap-2">
                  <span className="text-slate-800 font-bold uppercase tracking-wider text-[10px] sm:text-sm">Total de Receitas</span>
                  <span className="font-bold text-emerald-600 text-sm sm:text-base shrink-0">{formatBRL((Number(dre?.revenueGross || 0) || 0) + (Number(dre?.incomeManual || 0) || 0))}</span>
                </div>
              </div>
            </div>

            <div className="h-px bg-slate-200/60 my-4 sm:my-6 w-full"></div>

            {/* Bloco de Despesas */}
            <div className="w-full">
              <h4 className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-rose-600 mb-3 sm:mb-4 flex items-center gap-2">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500 shrink-0"></span>
                Custos e Despesas
              </h4>
              <div className="space-y-3 sm:space-y-4 pl-2 sm:pl-4 text-xs sm:text-base w-full">
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Contas Fixas e Recorrentes</span>
                  <span className="font-bold text-slate-900 shrink-0">-{formatBRL(Number(dre?.recurringExpenses || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Folha de Pagamento (Fixos)</span>
                  <span className="font-bold text-slate-900 shrink-0">-{formatBRL(Number(dre?.fixedSalaries || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Comissionamento (Projeção)</span>
                  <span className="font-bold text-slate-900 shrink-0">-{formatBRL(Number(dre?.commissionsProjected || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium break-words pr-2">Despesas Manuais (Variáveis)</span>
                  <span className="font-bold text-slate-900 shrink-0">-{formatBRL(Number(dre?.expensesManual || 0) || 0)}</span>
                </div>
                <div className="flex items-start sm:items-center justify-between pt-2 sm:pt-3 border-t border-slate-100/60 mt-1 sm:mt-2 gap-2">
                  <span className="text-slate-800 font-bold uppercase tracking-wider text-[10px] sm:text-sm">Total de Despesas</span>
                  <span className="font-bold text-rose-600 text-sm sm:text-base shrink-0">
                    -{formatBRL((Number(dre?.recurringExpenses || 0) || 0) + (Number(dre?.fixedSalaries || 0) || 0) + (Number(dre?.commissionsProjected || 0) || 0) + (Number(dre?.expensesManual || 0) || 0))}
                  </span>
                </div>
              </div>
            </div>

            <div className="h-1 bg-slate-100 rounded-full my-4 sm:my-6 w-full"></div>

            {/* Resultado Final */}
            <div className={`p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 transition-colors w-full
              ${Number(dre?.netProfit || 0) >= 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}>
              <div className="w-full sm:w-auto">
                <span className="text-[10px] sm:text-sm font-bold uppercase tracking-wider text-slate-500">Resultado Operacional</span>
                <h3 className={`text-xl sm:text-3xl font-black tracking-tight mt-0.5 sm:mt-1 ${Number(dre?.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  Lucro Líquido
                </h3>
              </div>
              <span className={`text-2xl sm:text-4xl font-black truncate w-full sm:w-auto text-left sm:text-right ${Number(dre?.netProfit || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatBRL(Number(dre?.netProfit || 0) || 0)}
              </span>
            </div>
            
          </div>
        </Card>
      </div>
    </div>
  );
}
