import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Tag, Plus, RefreshCw, Ticket, Users, CheckCircle2, XCircle } from 'lucide-react';

import { 
  createAgendaCoupon, 
  getCouponAfterReviewConfig,
  listAgendaCoupons, 
  saveCouponAfterReviewConfig,
  updateAgendaCoupon, 
  type AgendaCoupon,
  type CouponAfterReviewConfig,
} from '@/agenda/services/agendaCoupons.service';
import { appLogger } from '@/utils/logger';
import { Badge, formatDateTime } from './CouponsPage.shared';
import { LoyaltySettingsCard } from '@/agenda/components/LoyaltySettingsCard';

export function CouponsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [coupons, setCoupons] = useState<AgendaCoupon[]>([]);

  const [autoConfigLoading, setAutoConfigLoading] = useState(true);
  const [autoConfigSaving, setAutoConfigSaving] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoPercent, setAutoPercent] = useState('10');

  const [code, setCode] = useState('');
  const [percent, setPercent] = useState('10');
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [active, setActive] = useState(true);

  const normalizedPercent = useMemo(() => {
    const n = Number(percent);
    if (!Number.isFinite(n)) return 0;
    return Math.max(1, Math.min(95, Math.round(n)));
  }, [percent]);

  const normalizedAutoPercent = useMemo(() => {
    const n = Number(autoPercent);
    if (!Number.isFinite(n)) return 10;
    return Math.max(1, Math.min(95, Math.round(n)));
  }, [autoPercent]);

  const normalizedMaxRedemptions = useMemo(() => {
    const v = String(maxRedemptions || '').trim();
    if (!v) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(1, Math.round(n));
  }, [maxRedemptions]);

  const load = async () => {
    setLoading(true);
    try {
      const resp = await listAgendaCoupons();
      setCoupons(Array.isArray((resp as any)?.coupons) ? ((resp as any).coupons as AgendaCoupon[]) : []);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar cupons'));
      setCoupons([]);
    } finally {
      setLoading(false);
    }
  };

  const loadAutoConfig = async () => {
    setAutoConfigLoading(true);
    try {
      const resp = await getCouponAfterReviewConfig();
      const cfg = (resp as any)?.config as CouponAfterReviewConfig | undefined;
      setAutoEnabled(Boolean(cfg?.enabled));
      setAutoPercent(String(cfg?.percent ?? 10));
    } catch (e: any) {
      appLogger.error(e);
      // silent: not critical for the page
    } finally {
      setAutoConfigLoading(false);
    }
  };

  useEffect(() => {
    void load();
    void loadAutoConfig();
  }, []);

  const saveAutoConfig = async () => {
    setAutoConfigSaving(true);
    try {
      const resp = await saveCouponAfterReviewConfig({
        enabled: autoEnabled,
        percent: normalizedAutoPercent,
      });

      if (!(resp as any)?.success) throw new Error('Falha ao salvar configuração');
      toast.success('Configuração salva com sucesso.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar configuração'));
    } finally {
      setAutoConfigSaving(false);
    }
  };

  const create = async () => {
    setSaving(true);
    try {
      const resp = await createAgendaCoupon({
        code: String(code || '').trim() || null,
        percent: normalizedPercent,
        maxRedemptions: normalizedMaxRedemptions,
        active,
      });

      if (!(resp as any)?.success) throw new Error('Falha ao criar cupom');

      toast.success('Cupom criado com sucesso.');
      setCode('');
      setPercent('10');
      setMaxRedemptions('');
      setActive(true);
      await load();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao criar cupom'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: AgendaCoupon) => {
    setSaving(true);
    try {
      await updateAgendaCoupon(coupon.id, { active: !coupon.active });
      toast.success(coupon.active ? 'Cupom desativado.' : 'Cupom ativado.');
      await load();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao atualizar cupom'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 font-sans pb-20">
      
      {/* Header Section */}
      <div className="mx-auto max-w-7xl flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
        <div className="flex items-start gap-3 sm:gap-4 w-full">
          <div className="h-10 w-10 sm:h-12 sm:w-12 bg-indigo-600 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-200 shrink-0">
            <Ticket className="text-white h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">Cupom pós avaliação</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:mt-1 leading-tight sm:leading-normal">Gere e envie automaticamente um cupom após o cliente avaliar</p>
          </div>
        </div>
        
        <button
          type="button"
          disabled={loading || saving}
          onClick={() => void load()}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 active:scale-95 disabled:opacity-50 shadow-sm shrink-0"
        >
          <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
          Atualizar Lista
        </button>
      </div>

      <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 w-full items-start">
        
        {/* Form Section */}
        <div className="lg:col-span-4 space-y-6 w-full">
          {/* Cupom pós avaliação */}
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 truncate">
                <Users className="h-4 w-4 text-indigo-600 shrink-0" />
                Automação (Pós-Avaliação)
              </h3>
            </div>
            <div className="p-4 sm:p-6 space-y-4 w-full">
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">Enviar cupom após avaliação</p>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Usa o template "Pós-Avaliação"</p>
                </div>
                <button
                  type="button"
                  disabled={autoConfigLoading || autoConfigSaving}
                  onClick={() => setAutoEnabled((v) => !v)}
                  className={`min-h-[40px] px-3 sm:px-4 rounded-xl text-[10px] sm:text-xs font-bold border transition-all active:scale-95 disabled:opacity-50 shrink-0 ${
                    autoEnabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {autoEnabled ? 'Ativado' : 'Desativado'}
                </button>
              </div>

              <div className="space-y-1.5 w-full">
                <label className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Desconto do cupom (%)</label>
                <div className="relative w-full">
                  <input
                    value={autoPercent}
                    onChange={(e) => setAutoPercent(e.target.value)}
                    className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                    inputMode="numeric"
                    disabled={autoConfigLoading}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">%</span>
                </div>
                <p className="text-[10px] text-slate-400 ml-1">
                  Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{cupom}}'}</span> e <span className="font-mono bg-slate-100 px-1 rounded">{'{{desconto}}'}</span>
                </p>
              </div>

              <button
                type="button"
                disabled={autoConfigLoading || autoConfigSaving}
                onClick={() => void saveAutoConfig()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-md shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {autoConfigSaving ? 'Salvando...' : 'Salvar Automação'}
              </button>
            </div>
          </div>

          <LoyaltySettingsCard />

          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 truncate">
                <Plus className="h-4 w-4 text-indigo-600 shrink-0" />
                Cupom Manual
              </h3>
            </div>
            
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 w-full">
              <div className="space-y-1.5 w-full">
                <label className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Código Promocional</label>
                <div className="relative w-full">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none placeholder:text-slate-400 font-mono uppercase"
                    placeholder="Ex: AGENDA10"
                  />
                </div>
                <p className="text-[10px] text-slate-400 ml-1">Deixe vazio para gerar automaticamente</p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
                <div className="space-y-1.5 w-full">
                  <label className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Desconto (%)</label>
                  <div className="relative w-full">
                    <input
                      value={percent}
                      onChange={(e) => setPercent(e.target.value)}
                      className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                      inputMode="numeric"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-medium">%</span>
                  </div>
                </div>

                <div className="space-y-1.5 w-full">
                  <label className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Limite (Usos)</label>
                  <input
                    value={maxRedemptions}
                    onChange={(e) => setMaxRedemptions(e.target.value)}
                    className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none"
                    placeholder="∞"
                    inputMode="numeric"
                  />
                </div>
              </div>

              <div className="space-y-1.5 w-full">
                <label className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1">Status Inicial</label>
                <div className="relative w-full">
                  <select
                    value={active ? 'active' : 'inactive'}
                    onChange={(e) => setActive(e.target.value === 'active')}
                    className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none appearance-none cursor-pointer pr-10"
                  >
                    <option value="active">✓ Ativo</option>
                    <option value="inactive">✕ Inativo</option>
                  </select>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={saving || loading}
                onClick={() => void create()}
                className="w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white font-bold text-sm shadow-md shadow-slate-200 hover:bg-slate-800 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? 'Processando...' : 'Criar Cupom Agora'}
              </button>
            </div>
          </div>

          {/* Quick Stats/Tip */}
          <div className="bg-indigo-50 rounded-2xl p-4 sm:p-5 border border-indigo-100 flex items-start gap-3 sm:gap-4 w-full">
            <div className="h-8 w-8 sm:h-10 sm:w-10 bg-white rounded-xl flex items-center justify-center shadow-sm shrink-0">
              <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-indigo-600" />
            </div>
            <p className="text-[11px] sm:text-xs text-indigo-900 leading-relaxed font-medium">
              <strong>Dica da casa:</strong> Cupons entre 10% e 15% aumentam a conversão sem comprometer severamente sua margem de lucro.
            </p>
          </div>
        </div>

        {/* List Section */}
        <div className="lg:col-span-8 w-full">
          <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-white w-full">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider truncate pr-2">Cupons (Histórico)</h3>
              <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2 py-0.5 rounded-md sm:rounded-full uppercase shrink-0">
                {coupons.length} Registros
              </span>
            </div>

            <div className="p-0 overflow-x-auto w-full">
              {loading ? (
                <div className="p-12 flex flex-col items-center justify-center gap-4 w-full">
                  <div className="h-8 w-8 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin" />
                  <span className="text-sm font-medium text-slate-400">Sincronizando dados...</span>
                </div>
              ) : coupons.length === 0 ? (
                <div className="p-12 sm:p-16 flex flex-col items-center justify-center text-center w-full">
                  <div className="h-14 w-14 sm:h-16 sm:w-16 bg-slate-50 rounded-full flex items-center justify-center mb-3 sm:mb-4 border border-slate-100">
                    <Ticket className="h-6 w-6 sm:h-8 sm:w-8 text-slate-300" />
                  </div>
                  <h4 className="text-slate-900 font-bold text-sm sm:text-base">Nenhum cupom ativo</h4>
                  <p className="text-slate-500 text-xs sm:text-sm mt-1 max-w-[250px] sm:max-w-xs">Use o formulário para criar seu primeiro código de desconto.</p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto custom-scrollbar">
                  <div className="min-w-[600px] w-full">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-slate-100">
                          <th className="px-4 sm:px-6 py-3">Código</th>
                          <th className="px-4 sm:px-6 py-3 text-center">Desconto</th>
                          <th className="px-4 sm:px-6 py-3">Uso / Limite</th>
                          <th className="px-4 sm:px-6 py-3 text-center">Status</th>
                          <th className="px-4 sm:px-6 py-3 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {coupons.map((c) => {
                          const isFull = c.maxRedemptions !== null && c.used >= c.maxRedemptions;
                          return (
                            <tr key={c.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="px-4 sm:px-6 py-3 sm:py-4">
                                <div className="flex items-center gap-3">
                                  <div className="h-8 w-8 sm:h-9 sm:w-9 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors shrink-0">
                                    <Tag className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm block truncate">{c.code}</span>
                                    <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium truncate block">Criado: {formatDateTime(c.createdAt)}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-black text-indigo-600 text-center">
                                {Number(c.percent || 0)}%
                              </td>
                              <td className="px-4 sm:px-6 py-3 sm:py-4">
                                <div className="flex flex-col gap-1 w-24 sm:w-32">
                                  <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-bold text-slate-700">
                                    <span>{c.used} resgates</span>
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                    <div 
                                      className={`h-full transition-all duration-500 ${isFull ? 'bg-rose-500' : 'bg-indigo-500'}`} 
                                      style={{ width: c.maxRedemptions ? `${Math.min(100, (c.used / c.maxRedemptions) * 100)}%` : '5%' }}
                                    />
                                  </div>
                                  {c.maxRedemptions && (
                                    <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium truncate">Limite: {c.maxRedemptions}</span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 sm:px-6 py-3 sm:py-4 text-center">
                                <Badge active={c.active} />
                              </td>
                              <td className="px-4 sm:px-6 py-3 sm:py-4 text-right">
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void toggleActive(c)}
                                  className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 sm:px-4 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold transition-all active:scale-95 disabled:opacity-50 whitespace-nowrap ${
                                    c.active 
                                      ? 'bg-white border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 shadow-sm' 
                                      : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm shadow-indigo-100'
                                  }`}
                                >
                                  {c.active ? (
                                    <>
                                      <XCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                                      Desativar
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                                      Ativar
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}