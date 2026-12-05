import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Save, Sparkles, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/utils/api';
import { AgendaClubMembersTab } from '@/agenda/components/AgendaClubMembersTab';
import {
  getAgendaSiteConfig,
  saveAgendaSiteConfig,
  type AgendaSiteConfig,
  type AgendaSiteSubscriptionPlan,
} from '@/agenda/services/agendaSite.service';
import { T } from '@/agenda/profile/terms';
import { InputStyle, centsToReaisInput, getCompanyIdFromUser, reaisInputToCents } from './AgendaSubscriptionClubPage.shared';

export function AgendaSubscriptionClubPage() {
  const { currentUser } = useAuth();
  const companyId = useMemo(() => getCompanyIdFromUser(currentUser), [currentUser]);

  const [activeTab, setActiveTab] = useState<'config' | 'members'>('config');

  const [config, setConfig] = useState<AgendaSiteConfig>({
    variant: 'default',
    subscriptionClub: { enabled: false, title: null, description: null, benefits: [], priceCents: null, plans: [], subscribers: [] },
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const resp = await getAgendaSiteConfig();
        if (!alive) return;
        setConfig(resp);
        const plans = Array.isArray(resp?.subscriptionClub?.plans) ? resp.subscriptionClub!.plans! : [];
        if (!selectedPlanId && plans.length > 0) setSelectedPlanId(String(plans[0]?.id || ''));
      } catch (err: any) {
        if (!alive) return;
        toast.error(String(err?.message || 'Falha ao carregar configurações do clube'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const plans = Array.isArray(config.subscriptionClub?.plans) ? (config.subscriptionClub!.plans as AgendaSiteSubscriptionPlan[]) : [];
  const selectedPlan = useMemo(() => {
    if (!plans.length) return null;
    const id = String(selectedPlanId || '').trim();
    if (!id) return plans[0] || null;
    return plans.find((p) => String(p.id) === id) || plans[0] || null;
  }, [plans, selectedPlanId]);

  useEffect(() => {
    if (!plans.length) return;
    const id = String(selectedPlanId || '').trim();
    if (!id) {
      setSelectedPlanId(String(plans[0]?.id || ''));
      return;
    }
    if (!plans.some((p) => String(p.id) === id)) setSelectedPlanId(String(plans[0]?.id || ''));
  }, [plans.length]);

  const updateSubscriptionClub = (patch: Partial<NonNullable<AgendaSiteConfig['subscriptionClub']>>) => {
    setConfig((prev) => ({
      ...prev,
      subscriptionClub: {
        enabled: Boolean(prev.subscriptionClub?.enabled),
        title: prev.subscriptionClub?.title ?? null,
        description: prev.subscriptionClub?.description ?? null,
        benefits: Array.isArray(prev.subscriptionClub?.benefits) ? prev.subscriptionClub?.benefits : [],
        priceCents: prev.subscriptionClub?.priceCents ?? null,
        plans: Array.isArray((prev.subscriptionClub as any)?.plans) ? (prev.subscriptionClub as any).plans : [],
        subscribers: Array.isArray(prev.subscriptionClub?.subscribers) ? prev.subscriptionClub?.subscribers : [],
        ...patch,
      },
    }));
  };

  const updatePlan = (planId: string, patch: Partial<AgendaSiteSubscriptionPlan>) => {
    updateSubscriptionClub({
      plans: plans.map((p) => (String(p.id) === String(planId) ? { ...p, ...patch, id: String(((patch as any)?.id ?? p.id) || '').trim() } : p)),
    } as any);
  };

  const handleAddPlan = () => {
    const baseId = `plan_${Date.now()}`;
    const next: AgendaSiteSubscriptionPlan = {
      id: baseId,
      enabled: true,
      imageUrl: null,
      title: 'Novo plano',
      description: null,
      benefits: [],
      priceCents: 0,
    };
    updateSubscriptionClub({ plans: [...plans, next] } as any);
    setSelectedPlanId(baseId);
  };

  const handleUploadPlanImage = async (planId: string, file: File) => {
    if (!companyId) {
      toast.error(`${T.business} inválido.`);
      return;
    }
    const form = new FormData();
    form.append('file', file);
    try {
      const resp = await apiCall<{ success: boolean; url: string }>(
        {
          endpoint: `/upload/${encodeURIComponent(companyId)}/media`,
          method: 'POST',
          data: form,
          isFormData: true,
        }
      );
      const url = String((resp as any)?.url || '').trim();
      if (!url) throw new Error('Upload concluído, mas sem URL válida.');
      updatePlan(planId, { imageUrl: url } as any);
      toast.success('Imagem do plano enviada!');
    } catch (err: any) {
      toast.error(String(err?.message || 'Falha ao enviar imagem'));
    }
  };

  const handleRemovePlan = (planId: string) => {
    const nextPlans = plans.filter((p) => String(p.id) !== String(planId));
    updateSubscriptionClub({ plans: nextPlans } as any);
    if (String(selectedPlanId) === String(planId)) setSelectedPlanId(String(nextPlans[0]?.id || ''));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveAgendaSiteConfig(config);
      toast.success('Clube salvo com sucesso!');
    } catch (err: any) {
      toast.error(String(err?.message || 'Falha ao salvar clube'));
    } finally {
      setSaving(false);
    }
  };

  const subscribers = Array.isArray(config.subscriptionClub?.subscribers) ? config.subscriptionClub!.subscribers! : [];

  return (
    <div className="w-full max-w-[100vw] min-h-full overflow-x-hidden bg-slate-50/50 pb-20 font-sans text-slate-900">
      
      {/* Topbar Integrada */}
      <div className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-4 w-full">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">Clube de Assinatura</h2>
            <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">Configure o clube que aparece no site e gerencie membros.</p>
          </div>
          <div className="flex w-full sm:w-auto">
            <button
              onClick={handleSave}
              disabled={saving || loading}
              className="w-full sm:w-auto group flex items-center justify-center gap-2 rounded-xl bg-indigo-600 min-h-[44px] px-6 text-sm font-bold text-white shadow-md shadow-indigo-200 transition-all hover:bg-indigo-700 active:scale-95 disabled:opacity-50 disabled:active:scale-100"
            >
              {saving ? (
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin flex-shrink-0" />
              ) : (
                <Save className="h-4 w-4 flex-shrink-0" />
              )}
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto w-full mt-4 sm:mt-8 px-4 sm:px-6">
        
        {/* Tabs - Scrollable on mobile */}
        <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0 mb-4 sm:mb-6">
          <div className="inline-flex items-center gap-2 bg-slate-200/50 p-1.5 rounded-xl border border-slate-200/60 shadow-inner min-w-max w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('config')}
              className={`flex-1 sm:flex-none px-6 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-lg sm:rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                activeTab === 'config'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Configuração
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={`flex-1 sm:flex-none px-6 py-2.5 min-h-[44px] sm:min-h-[40px] rounded-lg sm:rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                activeTab === 'members'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Membros
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 animate-pulse w-full">
            <Sparkles size={48} className="mb-4" />
            <p className="font-medium text-sm">Carregando...</p>
          </div>
        ) : activeTab === 'members' ? (
          <div className="w-full">
            <AgendaClubMembersTab />
          </div>
        ) : (
          <div className="grid gap-6 sm:gap-8 xl:grid-cols-12 w-full">
            
            {/* Coluna Principal de Configuração */}
            <div className="xl:col-span-8 space-y-6 sm:space-y-8 w-full">
              <section className="bg-white rounded-2xl sm:rounded-[16px] border border-slate-200/60 shadow-sm overflow-hidden transition-all hover:shadow-md w-full">
                <div className="p-4 sm:p-6 border-b border-slate-100 bg-white">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600 flex-shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">Configuração</h3>
                      <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">Habilite e defina os textos/benefícios do clube.</p>
                    </div>
                  </div>
                </div>
                
                <div className="p-4 sm:p-6 space-y-6 w-full">
                  <div
                    className={`p-4 rounded-xl sm:rounded-2xl flex items-center justify-between transition-all w-full ${
                      config.subscriptionClub?.enabled ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Sparkles className="w-5 h-5 flex-shrink-0" />
                      <span className="font-bold text-sm sm:text-base">Habilitar clube no site</span>
                    </div>
                    <div className="relative flex items-center min-h-[44px] sm:min-h-0">
                      <input
                        type="checkbox"
                        checked={config.subscriptionClub?.enabled || false}
                        onChange={(e) => updateSubscriptionClub({ enabled: e.target.checked })}
                        className="h-6 w-6 sm:h-5 sm:w-5 rounded-md border-transparent focus:ring-0 focus:ring-offset-0 accent-white cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className={`grid gap-4 sm:gap-6 w-full transition-opacity ${config.subscriptionClub?.enabled ? 'opacity-100' : 'opacity-60 pointer-events-none'}`}>
                    <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                      <label className="block space-y-1.5 sm:space-y-2 w-full md:col-span-2">
                        <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Título</span>
                        <input
                          className={InputStyle}
                          value={config.subscriptionClub?.title || ''}
                          onChange={(e) => updateSubscriptionClub({ title: e.target.value })}
                          placeholder="Ex: Clube VIP"
                          disabled={!config.subscriptionClub?.enabled}
                        />
                        <span className="block text-[10px] sm:text-[11px] text-slate-400 ml-1 italic leading-tight">Exibido na aba do clube no site.</span>
                      </label>

                      <label className="block space-y-1.5 sm:space-y-2 w-full md:col-span-2">
                        <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Descrição</span>
                        <textarea
                          className={`${InputStyle} min-h-[92px] resize-y`}
                          value={config.subscriptionClub?.description || ''}
                          onChange={(e) => updateSubscriptionClub({ description: e.target.value })}
                          placeholder="Ex: Benefícios exclusivos para membros do clube."
                          disabled={!config.subscriptionClub?.enabled}
                        />
                        <span className="block text-[10px] sm:text-[11px] text-slate-400 ml-1 italic leading-tight">Texto curto explicando o clube.</span>
                      </label>

                      <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 w-full">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                          <div>
                            <div className="text-xs font-black text-slate-600 uppercase tracking-widest">Planos</div>
                            <div className="text-[10px] sm:text-xs text-slate-500 mt-1">Crie múltiplos planos de assinatura (ex: Bronze/Prata/Ouro).</div>
                          </div>
                          <button
                            type="button"
                            disabled={!config.subscriptionClub?.enabled}
                            onClick={handleAddPlan}
                            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-sm hover:bg-indigo-700 disabled:opacity-50 w-full sm:w-auto shrink-0"
                          >
                            <Plus size={16} /> Adicionar plano
                          </button>
                        </div>
                      </div>

                      <div className="md:col-span-2 w-full">
                        {plans.length === 0 ? (
                          <div className="text-sm text-slate-500 text-center py-4">Nenhum plano criado ainda.</div>
                        ) : (
                          <div className="grid gap-4 w-full">
                            
                            {/* Scroll horizontal para seleção de planos em mobile */}
                            <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0">
                              <div className="flex sm:grid gap-2 sm:grid-cols-2 min-w-max sm:min-w-0 w-full">
                                {plans.map((p) => {
                                  const active = String(selectedPlan?.id || '') === String(p.id);
                                  return (
                                    <button
                                      key={String(p.id)}
                                      type="button"
                                      disabled={!config.subscriptionClub?.enabled}
                                      onClick={() => setSelectedPlanId(String(p.id))}
                                      className={`text-left p-3 sm:p-4 rounded-xl sm:rounded-2xl border transition-all flex-shrink-0 w-[240px] sm:w-auto ${active ? 'bg-white border-indigo-400 ring-2 sm:ring-4 ring-indigo-50' : 'bg-white border-slate-200 hover:bg-slate-50'} disabled:opacity-50`}
                                    >
                                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3">
                                        <div className="min-w-0 w-full">
                                          <div className="text-sm font-extrabold text-slate-900 truncate">
                                            {String(p.title || p.id)}
                                          </div>
                                          <div className="text-[10px] sm:text-xs text-slate-500 mt-1 truncate">
                                            {p.enabled ? 'Ativo' : 'Desativado'}
                                          </div>
                                        </div>
                                        <div className="text-sm font-black text-slate-900 shrink-0">
                                          {centsToReaisInput(p.priceCents) ? `R$ ${centsToReaisInput(p.priceCents)}` : '—'}
                                        </div>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {selectedPlan ? (
                              <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 sm:space-y-6 w-full animate-in fade-in slide-in-from-top-2 duration-300">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                                  <div>
                                    <div className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest">Editar plano</div>
                                    <div className="text-sm sm:text-base font-extrabold text-slate-900 mt-1">{String(selectedPlan.title || selectedPlan.id)}</div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={!config.subscriptionClub?.enabled || plans.length <= 1}
                                    onClick={() => handleRemovePlan(selectedPlan.id)}
                                    className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl border border-rose-200 text-rose-600 font-bold hover:bg-rose-50 disabled:opacity-50 w-full sm:w-auto"
                                    title={plans.length <= 1 ? 'Mantenha pelo menos 1 plano' : 'Remover plano'}
                                  >
                                    <Trash2 size={16} /> Remover
                                  </button>
                                </div>

                                <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                                  <label className="block space-y-1.5 sm:space-y-2 w-full">
                                    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">ID do plano</span>
                                    <input
                                      className={InputStyle}
                                      value={selectedPlan.id}
                                      onChange={(e) => updatePlan(selectedPlan.id, { id: e.target.value })}
                                      disabled={!config.subscriptionClub?.enabled}
                                    />
                                    <span className="block text-[10px] sm:text-[11px] text-slate-400 ml-1 italic leading-tight">Evite mudar se já existem assinantes nesse plano.</span>
                                  </label>

                                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between w-full h-fit self-start">
                                    <div>
                                      <div className="text-sm font-semibold text-slate-700">Plano ativo</div>
                                      <div className="text-[10px] sm:text-xs text-slate-500">Disponível para assinar no site.</div>
                                    </div>
                                    <div className="relative flex items-center min-h-[44px] sm:min-h-0">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(selectedPlan.enabled)}
                                        onChange={(e) => updatePlan(selectedPlan.id, { enabled: e.target.checked })}
                                        className="h-6 w-6 sm:h-5 sm:w-5 rounded-md border-transparent focus:ring-0 focus:ring-offset-0 accent-indigo-600 cursor-pointer"
                                        disabled={!config.subscriptionClub?.enabled}
                                      />
                                    </div>
                                  </div>

                                  <label className="block space-y-1.5 sm:space-y-2 w-full md:col-span-2">
                                    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Nome do plano</span>
                                    <input
                                      className={InputStyle}
                                      value={selectedPlan.title || ''}
                                      onChange={(e) => updatePlan(selectedPlan.id, { title: e.target.value })}
                                      placeholder="Ex: Ouro"
                                      disabled={!config.subscriptionClub?.enabled}
                                    />
                                  </label>

                                  <div className="md:col-span-2 w-full">
                                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 w-full">
                                      <div className="text-sm font-semibold text-slate-700">Foto do plano (banner)</div>
                                      <div className="text-[10px] sm:text-xs text-slate-500 mt-1">Essa imagem aparece no banner do clube no site público.</div>

                                      {String((selectedPlan as any)?.imageUrl || '').trim() ? (
                                        <div className="mt-3 rounded-xl overflow-hidden border border-slate-200 bg-white">
                                          <img
                                            src={String((selectedPlan as any).imageUrl)}
                                            alt="Banner do plano"
                                            className="w-full h-32 sm:h-36 object-cover"
                                          />
                                        </div>
                                      ) : (
                                        <div className="mt-3 text-xs text-slate-400 italic">Nenhuma imagem definida.</div>
                                      )}

                                      <div className="mt-4 flex flex-col sm:grid gap-3 sm:grid-cols-2 w-full">
                                        <label className="block space-y-1.5 sm:space-y-2 w-full">
                                          <span className="text-xs font-semibold text-slate-600 ml-1">URL da imagem</span>
                                          <input
                                            className={InputStyle}
                                            value={String((selectedPlan as any)?.imageUrl || '')}
                                            onChange={(e) => updatePlan(selectedPlan.id, { imageUrl: e.target.value } as any)}
                                            placeholder="https://.../banner.jpg"
                                            disabled={!config.subscriptionClub?.enabled}
                                          />
                                        </label>

                                        <label className="block space-y-1.5 sm:space-y-2 w-full relative">
                                          <span className="text-xs font-semibold text-slate-600 ml-1">Enviar arquivo</span>
                                          <div className="relative overflow-hidden w-full h-[44px]">
                                            <input
                                              type="file"
                                              accept="image/*"
                                              disabled={!config.subscriptionClub?.enabled}
                                              onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) void handleUploadPlanImage(selectedPlan.id, f);
                                                e.currentTarget.value = '';
                                              }}
                                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                            />
                                            <div className="absolute inset-0 bg-indigo-600 text-white rounded-xl flex items-center justify-center text-sm font-bold pointer-events-none">
                                              Escolher arquivo...
                                            </div>
                                          </div>
                                        </label>
                                      </div>
                                    </div>
                                  </div>

                                  <label className="block space-y-1.5 sm:space-y-2 w-full">
                                    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Preço mensal (R$)</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      className={InputStyle}
                                      value={centsToReaisInput(selectedPlan.priceCents)}
                                      onChange={(e) => updatePlan(selectedPlan.id, { priceCents: reaisInputToCents(e.target.value) })}
                                      placeholder="Ex: 39.90"
                                      disabled={!config.subscriptionClub?.enabled}
                                      inputMode="decimal"
                                    />
                                  </label>

                                  <div className="md:col-span-2 w-full">
                                    <label className="block space-y-1.5 sm:space-y-2 w-full">
                                      <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Descrição do plano</span>
                                      <textarea
                                        className={`${InputStyle} min-h-[92px] resize-y`}
                                        value={selectedPlan.description || ''}
                                        onChange={(e) => updatePlan(selectedPlan.id, { description: e.target.value })}
                                        placeholder="Ex: Melhor custo-benefício"
                                        disabled={!config.subscriptionClub?.enabled}
                                      />
                                    </label>
                                  </div>

                                  <div className="md:col-span-2 w-full">
                                    <label className="block space-y-1.5 sm:space-y-2 w-full">
                                      <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">Benefícios do plano (1 por linha)</span>
                                      <textarea
                                        className={`${InputStyle} min-h-[140px] resize-y leading-relaxed`}
                                        value={(selectedPlan.benefits || []).join('\n')}
                                        onChange={(e) =>
                                          updatePlan(selectedPlan.id, {
                                            benefits: String(e.target.value || '')
                                              .split(/\r?\n/)
                                              .map((x) => x.trim())
                                              .filter(Boolean),
                                          })
                                        }
                                        placeholder={'Ex:\n10% de desconto\nPrioridade na agenda\nBrinde mensal'}
                                        disabled={!config.subscriptionClub?.enabled}
                                      />
                                    </label>
                                  </div>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {!companyId ? (
                    <div className="text-xs sm:text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-xl p-4 w-full">
                      {T.business} inválido no usuário atual; o salvamento pode falhar.
                    </div>
                  ) : null}
                </div>
              </section>
            </div>

            {/* Coluna Lateral de Assinantes */}
            <div className="xl:col-span-4 space-y-6 sm:space-y-8 w-full">
              <section className="bg-white rounded-2xl sm:rounded-[16px] border border-slate-200/60 shadow-sm overflow-hidden transition-all hover:shadow-md w-full">
                <div className="p-4 sm:p-6 border-b border-slate-100 bg-white">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600 flex-shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 tracking-tight">Assinantes</h3>
                      <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">Lista (somente leitura) de quem assinou no site.</p>
                    </div>
                  </div>
                </div>
                <div className="p-4 sm:p-6 w-full">
                  <div className="flex items-center justify-between mb-4 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <span className="text-[10px] sm:text-xs font-black text-slate-500 uppercase tracking-widest">Total de membros</span>
                    <span className="text-base font-black text-slate-900">{subscribers.length}</span>
                  </div>

                  {subscribers.length > 0 ? (
                    <div className="grid gap-3 w-full max-h-[500px] overflow-y-auto custom-scrollbar pr-1">
                      {subscribers
                        .slice()
                        .sort((a, b) => {
                          const activeDiff = Number(Boolean(b.active)) - Number(Boolean(a.active));
                          if (activeDiff !== 0) return activeDiff;
                          const aTime = a.subscribedAt ? Date.parse(a.subscribedAt) : 0;
                          const bTime = b.subscribedAt ? Date.parse(b.subscribedAt) : 0;
                          return bTime - aTime;
                        })
                        .slice(0, 200)
                        .map((s) => (
                          <div key={s.customerId} className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 bg-white w-full">
                            <div className="flex flex-col gap-1 w-full">
                              <div className="flex items-center gap-2 mb-1">
                                <span className={`text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full border font-black tracking-wider ${s.active ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                                  {s.active ? 'ATIVO' : 'INATIVO'}
                                </span>
                                <span className="text-sm font-bold text-slate-900 truncate flex-1">{s.name || s.customerId}</span>
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-slate-500 truncate w-full">
                                {[s.phone, s.email].filter(Boolean).join(' • ') || 'Sem contato'}
                              </div>
                              {s.planId ? (
                                <div className="text-[10px] sm:text-[11px] text-slate-500 truncate w-full">
                                  Plano: <span className="font-semibold text-slate-700">{String(s.planId)}</span>
                                </div>
                              ) : null}
                              <div className="mt-2 pt-2 border-t border-slate-100 text-[9px] sm:text-[10px] text-slate-400 w-full flex flex-wrap gap-x-2 gap-y-1">
                                <span>{s.subscribedAt ? `Entrou: ${new Date(s.subscribedAt).toLocaleDateString('pt-BR')}` : 'Entrou: —'}</span>
                                {s.cancelledAt ? <span>• Saiu: {new Date(s.cancelledAt).toLocaleDateString('pt-BR')}</span> : null}
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div className="text-sm text-slate-500 text-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                      Nenhum assinante ainda.
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AgendaSubscriptionClubPage;