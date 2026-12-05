import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Tag, Filter } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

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
import { MarketingTabId } from './MarketingPage.types';
import { StatsTab } from './StatsTab';
import { ReactivationTab } from './ReactivationTab';
import { CampaignSend } from './CampaignSend';
import { HistoryTab } from './HistoryTab';
import { Card } from './MarketingPage.dateRangeControls';
import { InputLabel, MainTabs, inputClasses } from './MarketingPage.shared';

function CouponsTab() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [coupons, setCoupons] = useState<AgendaCoupon[]>([]);

  const [sourceFilter, setSourceFilter] = useState<'all' | 'after_review' | 'manual' | 'campaign' | 'other'>('all');
  const [query, setQuery] = useState('');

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

  const loadCoupons = async () => {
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
    } finally {
      setAutoConfigLoading(false);
    }
  };

  useEffect(() => {
    void loadCoupons();
    void loadAutoConfig();
  }, []);

  const saveAutoConfig = async () => {
    setAutoConfigSaving(true);
    try {
      await saveCouponAfterReviewConfig({ enabled: autoEnabled, percent: normalizedAutoPercent });
      toast.success('Automação salva.');
      await loadAutoConfig();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao salvar automação'));
    } finally {
      setAutoConfigSaving(false);
    }
  };

  const createCoupon = async () => {
    const cleanedCode = String(code || '').trim();
    if (!cleanedCode) {
      toast.error('Informe o código do cupom.');
      return;
    }
    setSaving(true);
    try {
      await createAgendaCoupon({
        code: cleanedCode,
        percent: normalizedPercent,
        maxRedemptions: normalizedMaxRedemptions,
        active,
        source: 'manual',
      });
      toast.success('Cupom criado.');
      setCode('');
      setPercent('10');
      setMaxRedemptions('');
      setActive(true);
      await loadCoupons();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao criar cupom'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: AgendaCoupon) => {
    setSaving(true);
    try {
      await updateAgendaCoupon(coupon.id, { active: !coupon.active });
      toast.success(coupon.active ? 'Cupom desativado.' : 'Cupom ativado.');
      await loadCoupons();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao atualizar cupom'));
    } finally {
      setSaving(false);
    }
  };

  const visibleCoupons = useMemo(() => {
    const q = String(query || '').trim().toUpperCase();
    return coupons.filter((c) => {
      const src = String(c.source || 'manual').toLowerCase();
      if (sourceFilter === 'after_review' && src !== 'after_review') return false;
      if (sourceFilter === 'manual' && src !== 'manual') return false;
      if (sourceFilter === 'campaign' && src !== 'campaign') return false;
      if (sourceFilter === 'other' && (src === 'after_review' || src === 'manual' || src === 'campaign')) return false;
      if (q && !String(c.code || '').toUpperCase().includes(q)) return false;
      return true;
    });
  }, [coupons, sourceFilter, query]);

  const sourceBadge = (sourceRaw: unknown) => {
    const src = String(sourceRaw || 'manual').toLowerCase();
    if (src === 'after_review') return { label: 'Pós-avaliação', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    if (src === 'campaign') return { label: 'Campanha', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
    if (src === 'manual') return { label: 'Manual', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    return { label: src || 'Outro', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
  };

  return (
    <div className="space-y-6 w-full">
      {/* Automação */}
      <Card className="p-4 sm:p-6 md:p-8 w-full">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="p-3 bg-indigo-600 rounded-xl sm:rounded-2xl text-white shadow-md shadow-indigo-200 shrink-0">
              <Tag className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Cupom Automático</h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">Envie após avaliação do cliente via totem</p>
            </div>
          </div>

          <button
            type="button"
            disabled={autoConfigLoading || autoConfigSaving}
            onClick={() => setAutoEnabled((v) => !v)}
            className={`min-h-[44px] sm:min-h-[36px] w-full sm:w-auto px-4 rounded-xl text-xs font-bold border transition-all active:scale-95 disabled:opacity-50 shrink-0 ${
              autoEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {autoEnabled ? 'Status: Ativado' : 'Status: Desativado'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-end w-full">
          <div className="md:col-span-8 w-full">
            <InputLabel>Desconto do cupom (%)</InputLabel>
            <input
              value={autoPercent}
              onChange={(e) => setAutoPercent(e.target.value)}
              className={inputClasses}
              inputMode="numeric"
              placeholder="Ex: 10"
              disabled={autoConfigLoading || autoConfigSaving || !autoEnabled}
            />
            <p className="mt-2 text-[10px] text-slate-500">
              Variáveis automáticas no disparo: <span className="font-mono bg-slate-100 px-1 rounded">{'{{cupom}}'}</span> e <span className="font-mono bg-slate-100 px-1 rounded">{'{{desconto}}'}</span>.
            </p>
          </div>

          <div className="md:col-span-4 w-full">
            <button
              type="button"
              onClick={() => void saveAutoConfig()}
              disabled={autoConfigLoading || autoConfigSaving}
              className="w-full min-h-[44px] px-6 rounded-xl bg-slate-900 text-white text-sm font-bold shadow-md shadow-slate-900/20 hover:bg-slate-800 transition-all disabled:opacity-50"
            >
              {autoConfigSaving ? 'Salvando…' : 'Salvar Automação'}
            </button>
          </div>
        </div>
      </Card>

      {/* Gestão de Cupons */}
      <Card className="p-4 sm:p-6 md:p-8 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Gerenciador de Cupons</h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">Crie regras e distribua manualmente</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
            <div className="relative w-full sm:w-56">
              <Filter className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar código..."
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                disabled={loading || saving}
              />
            </div>
            <div className="flex w-full sm:w-auto gap-2">
               <select
                 value={sourceFilter}
                 onChange={(e) => setSourceFilter(e.target.value as any)}
                 className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none transition-all"
                 disabled={loading || saving}
               >
                 <option value="all">Todas Origens</option>
                 <option value="after_review">Pós-avaliação</option>
                 <option value="manual">Manuais</option>
                 <option value="campaign">Campanhas</option>
                 <option value="other">Outros</option>
               </select>
               <button
                 type="button"
                 disabled={loading || saving}
                 onClick={() => void loadCoupons()}
                 className="min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all disabled:opacity-50 shrink-0"
               >
                 Atualizar
               </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full items-start">
          {/* Formulário Novo Cupom */}
          <div className="lg:col-span-4 space-y-4 bg-slate-50/50 p-4 sm:p-5 rounded-2xl border border-slate-100 w-full">
            <h3 className="text-sm font-bold text-slate-900 mb-2">Criar Cupom Manual</h3>
            <div className="w-full">
              <InputLabel>Código</InputLabel>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={inputClasses}
                placeholder="Ex: CLIENTE10"
                disabled={saving}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
               <div className="w-full">
                 <InputLabel>Desconto (%)</InputLabel>
                 <input
                   value={percent}
                   onChange={(e) => setPercent(e.target.value)}
                   className={inputClasses}
                   inputMode="numeric"
                   placeholder="10"
                   disabled={saving}
                 />
               </div>
               <div className="w-full">
                 <InputLabel>Usos (Máx)</InputLabel>
                 <input
                   value={maxRedemptions}
                   onChange={(e) => setMaxRedemptions(e.target.value)}
                   className={inputClasses}
                   inputMode="numeric"
                   placeholder="Ilimitado"
                   disabled={saving}
                 />
               </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <span className="text-sm font-semibold text-slate-700">Status Inicial</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => setActive((v) => !v)}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-bold border transition-all active:scale-95 disabled:opacity-50 ${
                  active
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {active ? 'Ativo' : 'Inativo'}
              </button>
            </div>

            <div className="pt-2">
               <button
                 type="button"
                 disabled={saving}
                 onClick={() => void createCoupon()}
                 className="w-full min-h-[44px] px-6 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 shadow-md shadow-indigo-200 transition-all disabled:opacity-50"
               >
                 Salvar Cupom
               </button>
            </div>
          </div>

          {/* Lista de Cupons */}
          <div className="lg:col-span-8 w-full">
            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Buscando cupons…</div>
            ) : coupons.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">Nenhum cupom cadastrado.</div>
            ) : visibleCoupons.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">Nenhum resultado para a busca.</div>
            ) : (
              <div className="space-y-3 w-full">
                <div className="flex flex-col sm:flex-row gap-3">
                   <div className="bg-white border border-slate-200 rounded-xl px-4 py-2 flex items-center justify-between flex-1">
                      <span className="text-xs font-bold text-slate-400 uppercase">Listados</span>
                      <span className="font-bold text-slate-900">{visibleCoupons.length}</span>
                   </div>
                </div>

                <div className="grid grid-cols-1 gap-3 w-full max-h-[500px] overflow-y-auto custom-scrollbar pr-1 sm:pr-2">
                  {visibleCoupons.map((c) => {
                    const badge = sourceBadge(c.source);
                    return (
                      <div key={c.id} className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-indigo-100 transition-colors w-full">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center flex-wrap gap-2 mb-1">
                            <span className="font-black text-lg sm:text-base tracking-widest text-indigo-700 uppercase break-all">{c.code}</span>
                            <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border shrink-0 ${c.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                              {c.active ? 'On' : 'Off'}
                            </span>
                            <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border shrink-0 ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                            <span className="font-semibold text-slate-700">-{c.percent}%</span>
                            <span>Usos: {c.used}{c.maxRedemptions != null ? `/${c.maxRedemptions}` : ''}</span>
                            {c.boundPhoneSuffix && <span>📞 ****{c.boundPhoneSuffix}</span>}
                            <span className="hidden sm:inline opacity-50">•</span>
                            <span className="opacity-70">{new Date(c.createdAt).toLocaleDateString('pt-BR')}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void toggleActive(c)}
                          className="min-h-[40px] px-4 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-all disabled:opacity-50 shrink-0 w-full sm:w-auto"
                        >
                          {c.active ? 'Desativar' : 'Reativar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

export function MarketingPage() {
  const { currentUser } = useAuth();
  const companyId = String(currentUser?.company ?? '').trim();
  const [searchParams] = useSearchParams();

  const parseTabParam = (raw: string | null): MarketingTabId | null => {
    const v = String(raw || '').trim();
    if (!v) return null;
    const allowed: MarketingTabId[] = ['stats', 'reactivation', 'custom', 'history', 'coupons'];
    return (allowed as string[]).includes(v) ? (v as MarketingTabId) : null;
  };

  const [activeTab, setActiveTab] = useState<MarketingTabId>(() => parseTabParam(searchParams.get('tab')) ?? 'stats');

  useEffect(() => {
    const t = parseTabParam(searchParams.get('tab'));
    if (t) setActiveTab(t);
  }, [searchParams]);

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 pb-20 font-sans text-slate-900">
      <div className="max-w-[1600px] mx-auto px-4 md:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 w-full animate-in fade-in duration-300">
        
        {/* Header Section */}
        <div className="flex flex-col gap-4 sm:gap-6 w-full">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="p-3 sm:p-4 bg-slate-900 rounded-2xl text-white shadow-xl shadow-slate-200 shrink-0">
               <MessageCircle className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="pt-1">
               <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-none">Marketing Intelligence</h1>
               <p className="text-sm sm:text-base text-slate-500 font-medium mt-1.5 sm:mt-2 max-w-xl">
                 Crie campanhas, envie cupons e acompanhe o retorno em uma única interface tech.
               </p>
            </div>
          </div>
        </div>

        <MainTabs activeTab={activeTab} onChange={setActiveTab} />

        {/* View Content */}
        <div className="w-full min-h-[400px]">
          {activeTab === 'stats' && <StatsTab />}
          {activeTab === 'reactivation' && <ReactivationTab />}
          {activeTab === 'custom' && (
            <Card className="overflow-hidden w-full">
              <CampaignSend />
            </Card>
          )}
          {activeTab === 'history' && <HistoryTab />}
          {activeTab === 'coupons' && <CouponsTab />}
        </div>
      </div>
    </div>
  );
}