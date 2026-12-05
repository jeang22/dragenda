import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { TrendingUp, TrendingDown, Wallet, Users, Calendar as CalendarIcon, ArrowUpRight, Filter, DollarSign, PieChart, FileText, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { getAgendaProfessionals } from '@/agenda/services/agendaProfessionals.service';
import { createLedgerEntry, deleteLedgerEntry, getFinanceSummary, listLedger, type FinanceSummary, type LedgerEntry } from '@/agenda/services/agendaFinance.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { FinanceTabId } from './FinancePage.types';
import { FinanceMonthlyTab } from './FinanceMonthlyTab';
import { FinanceAccountsTab } from './FinanceAccountsTab';
import { FinanceDreTab } from './FinanceDreTab';
import { Card, StatCard } from './FinancePage.statCard';
import { Modal, formatBRL, inputClass, labelClass } from './FinancePage.shared';

// --- Sub-pestañas (Tabs) ---

function FinanceSummaryTab() {
  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [professionals, setProfessionals] = useState<any[]>([]);

  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);

  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerExpenses, setLedgerExpenses] = useState<LedgerEntry[]>([]);

  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [addIncomeOpen, setAddIncomeOpen] = useState(false);
  
  const [expenseDate, setExpenseDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseSaving, setExpenseSaving] = useState(false);

  const [incomeDate, setIncomeDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [incomeDesc, setIncomeDesc] = useState('');
  const [incomeCategory, setIncomeCategory] = useState('');
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeSaving, setIncomeSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await getAgendaProfessionals();
        if (!alive) return;
        setProfessionals(list.filter((p: any) => p?.active !== false));
      } catch {
        // Silencioso
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setSummaryLoading(true);
      try {
        const resp = await getFinanceSummary({ month, year });
        if (!alive) return;
        setSummary(resp as any);
      } catch (e: any) {
        appLogger.error(e);
        if (alive) toast.error(String(e?.message || 'Falha ao carregar resumo financeiro'));
      } finally {
        if (alive) setSummaryLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [month, year]);

  const reloadLedger = async () => {
    setLedgerLoading(true);
    try {
      const resp = await listLedger({ month, year, type: 'expense', limit: 10, offset: 0 });
      const items = Array.isArray((resp as any)?.items) ? ((resp as any).items as LedgerEntry[]) : [];
      setLedgerExpenses(items);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar despesas'));
    } finally {
      setLedgerLoading(false);
    }
  };

  useEffect(() => {
    void reloadLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  const totals = useMemo(() => {
    const fixedSalaryMonthly = professionals
      .filter((p: any) => p?.contractType === 'fixed_salary' || p?.contractType === 'commission_plus_fixed')
      .map((p: any) => Number(p?.fixedSalaryMonthly || 0))
      .filter((v: any) => Number.isFinite(v) && v > 0)
      .reduce((a: number, b: number) => a + b, 0);

    const commissionRules = professionals.filter(
      (p: any) =>
        (p?.contractType === 'commission_percent' || p?.contractType === 'commission_plus_fixed') &&
        ((Number(p?.commissionPercent || 0) > 0 && Number.isFinite(Number(p?.commissionPercent || 0))) ||
          (Number(p?.commissionFixedValue || 0) > 0 && Number.isFinite(Number(p?.commissionFixedValue || 0))))
    );

    return {
      fixedSalaryMonthly,
      commissionRulesCount: commissionRules.length,
      professionalsCount: professionals.length,
      commissionRules,
    };
  }, [professionals]);

  const kpis = useMemo(() => {
    const gross = Number((summary as any)?.revenue?.gross || 0) || 0;
    const expensesTotal = Number((summary as any)?.expenses?.total || 0) || 0;
    const net = Number((summary as any)?.netProfit || 0) || 0;
    const incomeManual = Number((summary as any)?.income?.manual || 0) || 0;
    const expenseManual = Number((summary as any)?.expenses?.manual || 0) || 0;
    return { gross, expensesTotal, net, incomeManual, expenseManual };
  }, [summary]);

  const handleAddExpense = async () => {
    const amount = Number(String(expenseAmount || '').replace(',', '.'));
    if (!expenseDate) return toast.error('Informe a data.');
    if (!expenseDesc.trim()) return toast.error('Informe a descrição.');
    if (!Number.isFinite(amount) || amount <= 0) return toast.error('Informe um valor válido.');

    setExpenseSaving(true);
    try {
      await createLedgerEntry({
        date: new Date(`${expenseDate}T12:00:00.000Z`).toISOString(),
        type: 'expense',
        amount,
        description: expenseDesc.trim(),
        category: expenseCategory.trim() || undefined,
      });
      toast.success('Despesa registrada com sucesso.');
      setExpenseDesc('');
      setExpenseCategory('');
      setExpenseAmount('');
      setAddExpenseOpen(false);
      await reloadLedger();
      const resp = await getFinanceSummary({ month, year });
      setSummary(resp as any);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao registrar despesa'));
    } finally {
      setExpenseSaving(false);
    }
  };

  const handleAddIncome = async () => {
    const amount = Number(String(incomeAmount || '').replace(',', '.'));
    if (!incomeDate) return toast.error('Informe a data.');
    if (!incomeDesc.trim()) return toast.error('Informe a descrição.');
    if (!Number.isFinite(amount) || amount <= 0) return toast.error('Informe um valor válido.');

    setIncomeSaving(true);
    try {
      await createLedgerEntry({
        date: new Date(`${incomeDate}T12:00:00.000Z`).toISOString(),
        type: 'income',
        amount,
        description: incomeDesc.trim(),
        category: incomeCategory.trim() || undefined,
      });
      toast.success('Receita registrada com sucesso.');
      setIncomeDesc('');
      setIncomeCategory('');
      setIncomeAmount('');
      setAddIncomeOpen(false);
      await reloadLedger();
      const resp = await getFinanceSummary({ month, year });
      setSummary(resp as any);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao registrar receita'));
    } finally {
      setIncomeSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full">
      {/* Filtros e Topbar do Tab */}
      <Card className="p-4 sm:p-5 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="p-2 sm:p-3 bg-indigo-50/50 text-indigo-600 rounded-xl border border-indigo-100/50 shrink-0">
              <Filter size={20} className="w-5 h-5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">Período de Análise</h4>
              <p className="text-[10px] sm:text-sm text-slate-500 truncate">Filtrando resultados por mês e ano</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-40 min-w-0">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all appearance-none cursor-pointer pr-8"
              >
                {Array.from({ length: 12 }).map((_, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date(2000, idx, 1)).replace(/^\w/, c => c.toUpperCase())}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                <CalendarIcon size={14} className="sm:w-4 sm:h-4" />
              </div>
            </div>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-20 sm:w-28 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-2 sm:px-4 text-xs sm:text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white transition-all text-center shrink-0"
              inputMode="numeric"
            />
          </div>
        </div>
      </Card>

      {/* Grid de KPIs Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 w-full">
        <StatCard 
          label="Receita Bruta" 
          value={summaryLoading ? '—' : formatBRL(kpis.gross)} 
          subtext={`Ref. ${String(month).padStart(2, '0')}/${year}`} 
          icon={TrendingUp} 
          trend="up" 
        />
        <StatCard 
          label="Despesas Totais" 
          value={summaryLoading ? '—' : formatBRL(kpis.expensesTotal)} 
          subtext="Fixas + variáveis" 
          icon={TrendingDown} 
          trend="down" 
        />
        <StatCard 
          label="Lucro Líquido" 
          value={summaryLoading ? '—' : formatBRL(kpis.net)} 
          subtext="Saldo do período" 
          icon={Wallet} 
          trend={kpis.net >= 0 ? 'up' : 'down'}
        />
      </div>

      {/* Seção de Profissionais e Custos Automáticos */}
      <Card className="w-full">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50/30 gap-2">
          <div className="flex items-center gap-3">
            <div className="p-2 sm:p-2.5 bg-amber-50 text-amber-600 rounded-lg sm:rounded-xl shrink-0">
              <Users size={18} className="sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">Custos de Operação (Equipe)</h3>
              <p className="text-[10px] sm:text-sm text-slate-500 mt-0.5 truncate">Baseado no cadastro de {T.professionalsLower} ativos</p>
            </div>
          </div>
          <div className="flex items-center self-start sm:self-auto">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg text-slate-600 shadow-sm whitespace-nowrap">
              {totals.professionalsCount} {T.professional}{totals.professionalsCount !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8 w-full">
          <div className="xl:col-span-4 flex flex-col gap-4 w-full">
            <div className="p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-white border border-slate-200/60 shadow-sm relative overflow-hidden group w-full">
              <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500 rounded-l-xl sm:rounded-l-2xl"></div>
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Folha de Pagamento</span>
              <div className="mt-1 sm:mt-2 text-2xl sm:text-3xl font-bold text-slate-900 truncate">{formatBRL(totals.fixedSalaryMonthly)}</div>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-1 sm:mt-2 truncate">Total de salários fixos mensais</p>
            </div>
            <div id="studio-commissions" className="p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-white border border-slate-200/60 shadow-sm relative overflow-hidden group w-full">
              <div className="absolute top-0 left-0 w-1 h-full bg-amber-500 rounded-l-xl sm:rounded-l-2xl"></div>
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Comissionamento</span>
              <div className="mt-1 sm:mt-2 text-2xl sm:text-3xl font-bold text-slate-900">{totals.commissionRulesCount}</div>
              <p className="text-[10px] sm:text-xs text-slate-500 mt-1 sm:mt-2 truncate">Regras ativas no sistema</p>
            </div>
          </div>

          <div className="xl:col-span-8 w-full">
            <h4 className="text-xs sm:text-sm font-semibold text-slate-700 mb-3 sm:mb-4 uppercase tracking-wider">Detalhamento de Regras de Comissão</h4>
            {totals.commissionRulesCount > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
                {totals.commissionRules.map((p: any) => (
                  <div key={p.id} className="group flex items-center justify-between p-3 sm:p-4 rounded-xl border border-slate-200/60 bg-white transition-all duration-300 hover:border-indigo-300 hover:shadow-sm w-full">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-indigo-100 border border-indigo-100 flex items-center justify-center text-indigo-700 text-xs sm:text-sm font-bold shadow-inner shrink-0">
                        {p.name.charAt(0)}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">{p.name}</span>
                        <span className="text-[10px] sm:text-xs font-medium text-slate-500 mt-0.5 truncate">
                          {Number(p.commissionPercent || 0) > 0 ? `${p.commissionPercent}%` : ''}
                          {Number(p.commissionPercent || 0) > 0 && Number(p.commissionFixedValue || 0) > 0 ? ' + ' : ''}
                          {Number(p.commissionFixedValue || 0) > 0 ? formatBRL(Number(p.commissionFixedValue || 0)) : ''}
                        </span>
                      </div>
                    </div>
                    <ArrowUpRight className="w-3 h-3 sm:w-4 sm:h-4 text-slate-300 group-hover:text-indigo-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-8 sm:py-12 px-4 bg-slate-50/50 rounded-xl sm:rounded-2xl border-2 border-dashed border-slate-200 w-full">
                <Users className="w-6 h-6 sm:w-8 sm:h-8 text-slate-300 mb-2 sm:mb-3" />
                <p className="text-xs sm:text-sm text-slate-500 font-medium text-center">Nenhuma regra de comissão configurada para a equipe atual.</p>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Grid Secundário: Despesas e Caixa */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 w-full">
        <Card className="w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 bg-rose-50 text-rose-600 rounded-lg shrink-0">
                <TrendingDown size={16} className="sm:w-[18px] sm:h-[18px]" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">Despesas Recentes</h3>
            </div>
            <button
              type="button"
              onClick={() => setAddExpenseOpen(true)}
              className="flex items-center justify-center gap-2 px-4 min-h-[40px] sm:min-h-[36px] text-xs sm:text-sm font-semibold text-white bg-slate-900 rounded-xl sm:rounded-lg hover:bg-slate-800 focus:ring-2 focus:ring-slate-900/10 transition-all shadow-sm w-full sm:w-auto"
            >
              <Plus size={14} className="sm:w-4 sm:h-4" />
              Adicionar
            </button>
          </div>
          
          <div className="p-2 sm:p-3 w-full overflow-x-hidden">
            {ledgerLoading ? (
              <div className="py-12 sm:py-16 flex flex-col items-center justify-center text-center w-full">
                <RefreshCw className="w-5 h-5 sm:w-6 sm:h-6 text-slate-300 animate-spin mb-2 sm:mb-3" />
                <p className="text-xs sm:text-sm text-slate-500 font-medium">Carregando registros...</p>
              </div>
            ) : ledgerExpenses.length === 0 ? (
              <div className="py-12 sm:py-16 flex flex-col items-center justify-center text-center w-full">
                <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mb-3 sm:mb-4 border border-slate-100">
                  <FileText size={20} className="sm:w-6 sm:h-6" />
                </div>
                <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-[200px] sm:max-w-none">Nenhuma despesa registrada para o período.</p>
              </div>
            ) : (
              <div className="space-y-1 w-full">
                {ledgerExpenses.map((e) => (
                  <div key={e.id} className="group p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100 w-full">
                    <div className="min-w-0 flex-1 w-full">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{e.description}</div>
                      <div className="text-[10px] sm:text-xs font-medium text-slate-500 mt-1 flex items-center gap-2">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 whitespace-nowrap">
                          {new Date(e.date).toLocaleDateString('pt-BR')}
                        </span>
                        {e.category && (
                          <span className="text-slate-400 truncate">• {e.category}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto mt-1 sm:mt-0">
                      <div className="text-xs sm:text-sm font-bold text-rose-600 bg-rose-50 px-2 sm:px-3 py-1 sm:py-1.5 rounded-md sm:rounded-lg">
                        -{formatBRL(Number(e.amount || 0) || 0)}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if(!window.confirm('Deseja realmente remover esta despesa?')) return;
                          try {
                            await deleteLedgerEntry(e.id);
                            toast.success('Despesa removida.');
                            await reloadLedger();
                            const resp = await getFinanceSummary({ month, year });
                            setSummary(resp as any);
                          } catch (err: any) {
                            appLogger.error(err);
                            toast.error(String(err?.message || 'Falha ao remover'));
                          }
                        }}
                        className="sm:opacity-0 sm:group-hover:opacity-100 px-3 py-1.5 min-h-[36px] sm:min-h-0 text-[10px] sm:text-xs font-semibold rounded-lg text-rose-600 hover:bg-rose-100 bg-rose-50 sm:bg-transparent transition-all"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card className="w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50/30 gap-3 w-full">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
                <DollarSign size={16} className="sm:w-[18px] sm:h-[18px]" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">Movimentação de Caixa</h3>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <button type="button" onClick={() => void reloadLedger()} className="p-2 min-h-[40px] sm:min-h-[36px] flex items-center justify-center rounded-lg sm:rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all border border-slate-200 sm:border-transparent bg-white sm:bg-transparent shrink-0">
                <RefreshCw size={16} className="sm:w-[18px] sm:h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => setAddIncomeOpen(true)}
                className="flex flex-1 sm:flex-none items-center justify-center gap-2 px-4 min-h-[40px] sm:min-h-[36px] text-xs sm:text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl sm:rounded-lg border border-emerald-100 hover:bg-emerald-100 focus:ring-2 focus:ring-emerald-500/10 transition-all"
              >
                <Plus size={14} className="sm:w-4 sm:h-4" />
                Nova Receita
              </button>
            </div>
          </div>
          
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 w-full">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 w-full">
              <div className="p-3 sm:p-5 rounded-xl sm:rounded-2xl bg-emerald-50/50 border border-emerald-100 w-full">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-600 truncate">Entradas</div>
                <div className="mt-1 sm:mt-2 text-base sm:text-2xl font-bold text-emerald-700 truncate">{summaryLoading ? '—' : formatBRL(Number((summary as any)?.income?.total || 0) || 0)}</div>
              </div>
              <div className="p-3 sm:p-5 rounded-xl sm:rounded-2xl bg-rose-50/50 border border-rose-100 w-full">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-rose-600 truncate">Saídas</div>
                <div className="mt-1 sm:mt-2 text-base sm:text-2xl font-bold text-rose-700 truncate">{summaryLoading ? '—' : formatBRL(Number((summary as any)?.expenses?.total || 0) || 0)}</div>
              </div>
              <div className="col-span-2 sm:col-span-1 p-3 sm:p-5 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-200/60 w-full flex flex-row sm:flex-col items-center sm:items-start justify-between sm:justify-start">
                <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">Saldo Atual</div>
                <div className={`sm:mt-2 text-lg sm:text-2xl font-bold truncate ${kpis.net >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>{summaryLoading ? '—' : formatBRL(kpis.net)}</div>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200/60 bg-white shadow-sm w-full">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 mb-3 sm:mb-4 uppercase tracking-wider">Detalhamento Operacional</h4>
              <div className="space-y-2 sm:space-y-3 text-[11px] sm:text-sm w-full">
                <div className="flex items-center justify-between pb-2 sm:pb-3 border-b border-slate-100">
                  <span className="text-slate-500 font-medium truncate pr-2">Receita (Atendimentos)</span>
                  <span className="font-bold text-slate-900 shrink-0">{summaryLoading ? '—' : formatBRL(kpis.gross)}</span>
                </div>
                <div className="flex items-center justify-between pb-2 sm:pb-3 border-b border-slate-100">
                  <span className="text-slate-500 font-medium truncate pr-2">Receitas Manuais</span>
                  <span className="font-bold text-slate-900 shrink-0">{summaryLoading ? '—' : formatBRL(kpis.incomeManual)}</span>
                </div>
                <div className="flex items-center justify-between pb-2 sm:pb-3 border-b border-slate-100">
                  <span className="text-slate-500 font-medium truncate pr-2">Despesas Manuais</span>
                  <span className="font-bold text-slate-900 shrink-0">{summaryLoading ? '—' : formatBRL(kpis.expenseManual)}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 font-medium truncate pr-2">Total de Atendimentos</span>
                  <span className="inline-flex px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md sm:rounded-lg bg-indigo-50 text-indigo-700 font-bold shrink-0">
                    {summaryLoading ? '—' : Number((summary as any)?.revenue?.count || 0) || 0}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Modal 
        isOpen={addExpenseOpen} 
        onClose={() => setAddExpenseOpen(false)}
        title="Adicionar Despesa"
        subtitle="Registre uma nova saída manual"
      >
        <div className="space-y-4 sm:space-y-5 w-full">
          <div className="w-full">
            <label className={labelClass}>Data do Pagamento</label>
            <input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className={inputClass} />
          </div>
          <div className="w-full">
            <label className={labelClass}>Descrição da Despesa</label>
            <input value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} className={inputClass} placeholder="Ex: Conta de Energia, Aluguel, etc." />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 w-full">
            <div className="w-full">
              <label className={labelClass}>Categoria <span className="text-slate-400 font-normal lowercase">(Opcional)</span></label>
              <input value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)} className={inputClass} placeholder="Ex: Operacional, Impostos" />
            </div>
            <div className="w-full">
              <label className={labelClass}>Valor (R$)</label>
              <input type="number" step="0.01" value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} className={inputClass} placeholder="0,00" inputMode="decimal" />
            </div>
          </div>
          <div className="pt-2 sm:pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-slate-100 mt-4 sm:mt-6 w-full">
            <button
              type="button"
              onClick={() => setAddExpenseOpen(false)}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={expenseSaving}
              onClick={() => void handleAddExpense()}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 focus:ring-2 focus:ring-slate-900/10 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {expenseSaving && <RefreshCw className="w-4 h-4 animate-spin shrink-0" />}
              {expenseSaving ? 'Salvando...' : 'Salvar Despesa'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal 
        isOpen={addIncomeOpen} 
        onClose={() => setAddIncomeOpen(false)}
        title="Adicionar Receita"
        subtitle="Registre uma nova entrada manual"
      >
        <div className="space-y-4 sm:space-y-5 w-full">
          <div className="w-full">
            <label className={labelClass}>Data do Recebimento</label>
            <input type="date" value={incomeDate} onChange={(e) => setIncomeDate(e.target.value)} className={inputClass} />
          </div>
          <div className="w-full">
            <label className={labelClass}>Descrição da Receita</label>
            <input value={incomeDesc} onChange={(e) => setIncomeDesc(e.target.value)} className={inputClass} placeholder="Ex: Venda de Produto, Consultoria extra" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 w-full">
            <div className="w-full">
              <label className={labelClass}>Categoria <span className="text-slate-400 font-normal lowercase">(Opcional)</span></label>
              <input value={incomeCategory} onChange={(e) => setIncomeCategory(e.target.value)} className={inputClass} placeholder="Ex: Produtos, Serviços" />
            </div>
            <div className="w-full">
              <label className={labelClass}>Valor (R$)</label>
              <input type="number" step="0.01" value={incomeAmount} onChange={(e) => setIncomeAmount(e.target.value)} className={inputClass} placeholder="0,00" inputMode="decimal" />
            </div>
          </div>
          <div className="pt-2 sm:pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-slate-100 mt-4 sm:mt-6 w-full">
            <button
              type="button"
              onClick={() => setAddIncomeOpen(false)}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={incomeSaving}
              onClick={() => void handleAddIncome()}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 focus:ring-2 focus:ring-emerald-600/10 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {incomeSaving && <RefreshCw className="w-4 h-4 animate-spin shrink-0" />}
              {incomeSaving ? 'Salvando...' : 'Salvar Receita'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// --- Página Principal ---

export function FinancePage() {
  const { currentUser } = useAuth();
  const companyId = String(currentUser?.company ?? '').trim();
  const [financeTab, setFinanceTab] = useState<FinanceTabId>('summary');
  const location = useLocation();

  useEffect(() => {
    const sp = new URLSearchParams(location.search || '');
    const tab = String(sp.get('tab') || '').trim();
    if (!tab) return;

    if (tab === 'summary' || tab === 'monthly' || tab === 'accounts' || tab === 'dre') {
      setFinanceTab(tab);
      return;
    }

    if (tab === 'commissions' || tab === 'comissoes') {
      setFinanceTab('summary');
      window.setTimeout(() => {
        const el = document.getElementById('studio-commissions');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  }, [location.search]);

  const tabs = useMemo(
    () => [
      { id: 'summary' as const, label: 'Painel Geral', icon: Wallet },
      { id: 'monthly' as const, label: 'Evolução', icon: CalendarIcon },
      { id: 'accounts' as const, label: 'Contas Fixas', icon: FileText },
      { id: 'dre' as const, label: 'Relatório DRE', icon: PieChart }
    ],
    []
  );

  return (
    <div className="w-full max-w-[100vw] min-h-screen overflow-x-hidden bg-slate-50 font-sans text-slate-900 p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 selection:bg-indigo-100 selection:text-indigo-900 pb-20">
      {/* Header da Página */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 pb-2 w-full mx-auto max-w-7xl">
        <div className="space-y-1.5 sm:space-y-2">
          <div className="flex items-center gap-2 text-indigo-600 mb-0.5 sm:mb-1">
            <Wallet size={20} className="sm:w-6 sm:h-6" strokeWidth={2.5} />
            <span className="text-[10px] sm:text-sm font-bold uppercase tracking-widest text-indigo-600">Módulo Financeiro</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Gestão Financeira
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-slate-500">
            <p className="text-xs sm:text-sm font-medium">Controle de entradas, saídas, folha e resultados</p>
            {companyId && (
              <div className="hidden sm:flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-slate-200 text-xs font-mono font-bold text-slate-500 shadow-sm">{companyId}</span>
              </div>
            )}
          </div>
        </div>

        {/* Tab Switcher - Mobile Scrollable */}
        <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0 sm:w-auto">
          <div className="inline-flex bg-slate-200/50 p-1.5 rounded-xl sm:rounded-2xl shadow-inner min-w-max w-full sm:w-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = financeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFinanceTab(tab.id)}
                  className={`
                    flex-1 sm:flex-none flex items-center justify-center whitespace-nowrap gap-1.5 sm:gap-2 px-4 sm:px-5 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-lg sm:rounded-xl text-xs sm:text-sm font-bold transition-all duration-300
                    ${isActive 
                      ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/50 scale-[1.02]' 
                      : 'text-slate-500 hover:text-slate-800 hover:bg-white/40 border border-transparent'
                    }
                  `}
                >
                  <Icon size={16} className={`shrink-0 ${isActive ? "text-indigo-600" : "text-slate-400"}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Conteúdo Dinâmico */}
      <main className="relative min-h-[60vh] mx-auto max-w-7xl w-full">
        {financeTab === 'summary' && <FinanceSummaryTab />}
        {financeTab === 'monthly' && <FinanceMonthlyTab />}
        {financeTab === 'accounts' && <FinanceAccountsTab />}
        {financeTab === 'dre' && <FinanceDreTab />}
      </main>

      {/* Footer / Info */}
      <footer className="mx-auto max-w-7xl pt-6 sm:pt-8 pb-4 mt-8 sm:mt-12 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left w-full">
        <p className="text-[9px] sm:text-[11px] text-slate-400 font-bold uppercase tracking-widest">
          Consolidação Financeira Inteligente
        </p>
        <p className="text-[9px] sm:text-[11px] text-slate-400 font-bold uppercase tracking-widest">
          SaaS Modern Interface • Todos os direitos reservados
        </p>
      </footer>
    </div>
  );
}