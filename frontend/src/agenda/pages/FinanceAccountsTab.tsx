import { useState, useEffect, useMemo } from 'react';
import { type AccountItem, listAccounts, createAccount, updateAccount, deleteAccount } from '@/agenda/services/agendaFinance.service';
import { appLogger } from '@/utils/logger';
import { toast } from 'sonner';
import { FileText, Plus, RefreshCw, X } from 'lucide-react';
import { Card } from './FinancePage.statCard';
import { Modal, formatBRL, inputClass, labelClass } from './FinancePage.shared';

export function FinanceAccountsTab() {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AccountItem[]>([]);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [saving, setSaving] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const resp = await listAccounts();
      setItems(Array.isArray((resp as any)?.items) ? ((resp as any).items as AccountItem[]) : []);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar contas fixas'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
  }, []);

  const total = useMemo(() => items.filter((i) => i.active).reduce((s, i) => s + Number(i.amount || 0), 0), [items]);

  const handleCreate = async () => {
    const v = Number(String(amount || '').replace(',', '.'));
    if (!name.trim()) return toast.error('Informe o nome da conta.');
    if (!Number.isFinite(v) || v <= 0) return toast.error('Informe um valor válido.');

    setSaving(true);
    try {
      await createAccount({ name: name.trim(), amount: v, category: category.trim() || undefined });
      toast.success('Conta fixa cadastrada com sucesso.');
      setName('');
      setAmount('');
      setCategory('');
      setOpen(false);
      await reload();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao criar conta'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700 w-full">
      <Card className="p-4 sm:p-5 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full">
          <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
            <div className="p-2 sm:p-3 bg-indigo-50/50 text-indigo-600 rounded-xl border border-indigo-100/50 shrink-0">
              <FileText size={20} className="w-5 h-5 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">Contas Fixas e Recorrentes</h4>
              <p className="text-[10px] sm:text-sm text-slate-500 truncate">Gerencie aluguel, internet, sistemas, etc.</p>
            </div>
          </div>
          <div className="flex items-center justify-between sm:justify-start gap-4 w-full sm:w-auto bg-slate-50 px-3 sm:px-4 py-2 rounded-xl border border-slate-100">
            <div className="flex flex-col min-w-0">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-wider truncate">Total Ativo Mês</span>
              <span className="text-base sm:text-lg font-bold text-rose-600 truncate">{formatBRL(total)}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="hidden sm:block h-8 w-px bg-slate-200 mx-1"></div>
              <button 
                type="button" 
                onClick={() => setOpen(true)} 
                className="flex items-center justify-center gap-2 px-3 sm:px-4 min-h-[40px] sm:min-h-[36px] rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 focus:ring-2 focus:ring-slate-900/10 transition-all shadow-sm"
              >
                <Plus size={14} className="sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden sm:inline">Nova Conta</span>
                <span className="sm:hidden">Nova</span>
              </button>
            </div>
          </div>
        </div>
      </Card>

      <Card className="w-full">
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/30 w-full">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate pr-2">Lista de Contas</h3>
          {loading && <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-sm text-slate-500 font-medium shrink-0"><RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> <span className="hidden sm:inline">Atualizando...</span></div>}
        </div>
        
        <div className="p-2 sm:p-2 w-full">
          {items.length === 0 && !loading ? (
            <div className="py-12 sm:py-16 flex flex-col items-center justify-center text-center w-full px-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mb-3 sm:mb-4 border border-slate-100">
                <FileText size={20} className="sm:w-6 sm:h-6" />
              </div>
              <p className="text-xs sm:text-sm text-slate-500 font-medium max-w-[200px] sm:max-w-none">Nenhuma conta fixa cadastrada no sistema.</p>
            </div>
          ) : (
            <div className="space-y-2 w-full">
              {items.map((a) => (
                <div key={a.id} className={`group p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 rounded-xl border transition-all w-full ${a.active ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm sm:hover:shadow-md' : 'bg-slate-50 border-slate-100 opacity-80 sm:opacity-75'}`}>
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0 w-full">
                    <div className={`w-1.5 sm:w-2 h-10 sm:h-10 rounded-full shrink-0 ${a.active ? 'bg-rose-500' : 'bg-slate-300'}`}></div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm sm:text-base font-bold text-slate-900 truncate">{a.name}</div>
                      <div className="text-[10px] sm:text-xs font-medium text-slate-500 mt-0.5 sm:mt-1 flex items-center gap-2 truncate w-full">
                        <span className="inline-flex items-center px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 truncate max-w-[120px] sm:max-w-none">
                          {a.category || 'Sem categoria'}
                        </span>
                        {!a.active && <span className="text-slate-400 font-bold uppercase tracking-wider text-[9px] sm:text-[10px] shrink-0">• Inativa</span>}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0 pl-4 sm:pl-0 w-full sm:w-auto mt-1 sm:mt-0">
                    <div className={`text-base sm:text-lg font-bold truncate ${a.active ? 'text-rose-600' : 'text-slate-400'}`}>
                      {formatBRL(Number(a.amount || 0) || 0)}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateAccount(a.id, { active: !a.active });
                            await reload();
                          } catch (e: any) {
                            appLogger.error(e);
                            toast.error(String(e?.message || 'Falha ao atualizar'));
                          }
                        }}
                        className={`min-h-[36px] sm:min-h-[32px] px-3 py-1.5 text-[10px] sm:text-xs font-semibold rounded-lg transition-colors border ${a.active ? 'border-slate-200 text-slate-600 hover:bg-slate-100' : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'}`}
                      >
                        {a.active ? 'Desativar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if(!window.confirm('Excluir esta conta fixa definitivamente?')) return;
                          try {
                            await deleteAccount(a.id);
                            toast.success('Conta removida.');
                            await reload();
                          } catch (e: any) {
                            appLogger.error(e);
                            toast.error(String(e?.message || 'Falha ao remover'));
                          }
                        }}
                        className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 p-1.5 sm:p-2 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors bg-slate-50 sm:bg-transparent border border-slate-100 sm:border-transparent"
                        title="Remover"
                        aria-label="Remover conta"
                      >
                        <X size={16} className="sm:w-[18px] sm:h-[18px]" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Modal 
        isOpen={open} 
        onClose={() => setOpen(false)}
        title="Nova Conta Fixa"
        subtitle="Cadastro de despesa mensal recorrente"
      >
        <div className="space-y-4 sm:space-y-5 w-full">
          <div className="w-full">
            <label className={labelClass}>Nome da Conta</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Ex: Aluguel da Cadeira, Mensalidade..." />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 w-full">
            <div className="w-full">
              <label className={labelClass}>Categoria <span className="text-slate-400 font-normal lowercase">(Opcional)</span></label>
              <input value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass} placeholder="Ex: Operacional, Infraestrutura" />
            </div>
            <div className="w-full">
              <label className={labelClass}>Valor Fixo Mensal</label>
              <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} placeholder="0,00" inputMode="decimal" />
            </div>
          </div>
          <div className="pt-2 sm:pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-slate-100 mt-4 sm:mt-6 w-full">
            <button type="button" onClick={() => setOpen(false)} className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors">
              Cancelar
            </button>
            <button type="button" disabled={saving} onClick={() => void handleCreate()} className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 focus:ring-2 focus:ring-slate-900/10 transition-all disabled:opacity-70 flex items-center justify-center gap-2">
              {saving && <RefreshCw className="w-4 h-4 animate-spin shrink-0" />}
              {saving ? 'Salvando...' : 'Cadastrar Conta'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
