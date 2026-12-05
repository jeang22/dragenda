import { useEffect, useMemo, useState } from 'react';
import { Star, Trash2, Plus, CheckCircle2, MessageSquare, Users, Briefcase, Ticket, HelpCircle, Settings2, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';

import { totemConfigAPI } from '@/agenda/api/companyApi';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { AgendaCustomQuestion, AgendaCustomQuestionType, AgendaReviewSettings } from './AgendaReviewTab.types';
import { newId, normalizeSettings } from './AgendaReviewTab.normalizeCustomQuestions';
import { StickySaveBar, ToggleCard } from './AgendaReviewTab.shared';

// --- Componente de Aba ---

export function AgendaReviewTab({ totem }: { totem: any }) {
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const initial = useMemo(() => normalizeSettings((totem?.config?.settings as any)?.agenda?.review), [totem]);
  const [settings, setSettings] = useState<AgendaReviewSettings>(initial);

  useEffect(() => {
    setSettings(initial);
    setHasChanges(false);
  }, [initial]);

  const update = (key: keyof AgendaReviewSettings, next: any) => {
    setSettings((prev) => ({ ...prev, [key]: next }));
    setHasChanges(true);
  };

  const updateQuestion = (id: string, patch: Partial<AgendaCustomQuestion>) => {
    setSettings((prev) => {
      const next = prev.customQuestions.map((q) => (q.id === id ? { ...q, ...patch } : q));
      return { ...prev, customQuestions: next };
    });
    setHasChanges(true);
  };

  const removeQuestion = (id: string) => {
    setSettings((prev) => ({ ...prev, customQuestions: prev.customQuestions.filter((q) => q.id !== id) }));
    setHasChanges(true);
  };

  const addQuestion = () => {
    const q: AgendaCustomQuestion = { id: newId(), type: 'nps_0_10', prompt: '', required: true };
    setSettings((prev) => ({ ...prev, customQuestions: [...prev.customQuestions, q] }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    if (!totem?.id) return;

    setIsSaving(true);
    try {
      const currentAgenda = ((totem?.config?.settings as any)?.agenda as any) || {};

      await totemConfigAPI.updateConfig(totem.id, {
        settings: {
          agenda: {
            ...currentAgenda,
            review: {
              rateCompany: Boolean(settings.rateCompany),
              rateProfessional: Boolean(settings.rateProfessional),
              rateService: Boolean(settings.rateService),
              sendCoupon: Boolean(settings.sendCoupon),
              couponCode: String(settings.couponCode || '').trim(),
              customQuestions: (settings.customQuestions || [])
                .map((q) => {
                  const prompt = String(q.prompt || '').trim();
                  if (!prompt) return null;
                  const base: any = {
                    id: String(q.id || '').trim() || newId(),
                    type: q.type === 'text' ? 'text' : 'nps_0_10',
                    prompt,
                    required: q.required === undefined ? true : Boolean(q.required),
                  };
                  if (base.type === 'nps_0_10' && q.conditional) {
                    base.conditional = {
                      enabled: q.conditional.enabled === undefined ? undefined : Boolean(q.conditional.enabled),
                      lte: typeof q.conditional.lte === 'number' ? q.conditional.lte : 6,
                      followUpPrompt: String(q.conditional.followUpPrompt || '').trim(),
                    };
                  }
                  return base;
                })
                .filter(Boolean),
            },
          },
        },
      });

      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      setHasChanges(false);
      toast.success('Configurações de avaliação atualizadas!');
    } catch (err) {
      appLogger.error('[AgendaReviewTab] erro ao salvar', err);
      toast.error('Erro ao salvar as configurações.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-700">
      <StickySaveBar hasChanges={hasChanges} isSaving={isSaving} onSave={handleSave} />

      {/* --- Section: Core Evaluation --- */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:shadow-md">
        <div className="p-6 md:p-8 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Star size={22} fill="currentColor" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Escopo da Avaliação</h3>
              <p className="text-sm text-slate-500 font-medium">Defina quais pilares do atendimento o cliente deve pontuar.</p>
            </div>
          </div>
        </div>
        
        <div className="p-6 md:p-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <ToggleCard
              checked={settings.rateCompany}
              onChange={(v) => update('rateCompany', v)}
              title="A Unidade"
              description="Avaliação geral da experiência no local."
              icon={Briefcase}
            />
            <ToggleCard
              checked={settings.rateProfessional}
              onChange={(v) => update('rateProfessional', v)}
              title={`O ${T.professional}`}
              description={`Nota para o ${T.professionalLower} que realizou o serviço.`}
              icon={Users}
            />
            <ToggleCard
              checked={settings.rateService}
              onChange={(v) => update('rateService', v)}
              title="O Serviço"
              description="Nota específica para o serviço realizado."
              icon={Settings2}
            />
          </div>

          <div className="mt-8 flex items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
            <HelpCircle size={20} className="text-slate-400 shrink-0" />
            <p className="text-xs text-slate-500 leading-relaxed font-medium">
              Nota: Este fluxo é otimizado para coletar feedbacks rápidos. As avaliações de 5 estrelas podem ser integradas ao Google Business futuramente.
            </p>
          </div>
        </div>
      </section>

      {/* --- Section: Custom Questions --- */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:shadow-md">
        <div className="p-6 md:p-8 border-b border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <MessageSquare size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Perguntas Personalizadas</h3>
              <p className="text-sm text-slate-500 font-medium">Crie questionários específicos para o seu negócio.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={addQuestion}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-bold transition-all hover:bg-indigo-100 active:scale-95"
          >
            <Plus size={18} />
            Adicionar Pergunta
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          {settings.customQuestions.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <div className="p-4 bg-white rounded-full shadow-sm text-slate-300">
                <MessageSquare size={32} />
              </div>
              <div className="max-w-xs">
                <p className="text-sm font-bold text-slate-900">Nenhuma pergunta customizada</p>
                <p className="text-xs text-slate-500">Adicione perguntas de texto ou NPS para obter insights mais profundos.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {settings.customQuestions.map((q, index) => {
                const isNps = q.type === 'nps_0_10';
                const conditionalEnabled = q.conditional?.enabled ?? (q.conditional?.followUpPrompt ? true : false);
                const lte = typeof q.conditional?.lte === 'number' ? q.conditional!.lte! : 6;
                const follow = String(q.conditional?.followUpPrompt || '');

                return (
                  <div
                    key={q.id}
                    className="group relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:border-slate-300"
                  >
                    <div className="absolute -left-3 top-6 h-8 w-1 bg-indigo-600 rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
                    
                    <div className="flex flex-col gap-6">
                      <div className="flex items-start justify-between gap-4">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 flex-1">
                          <div className="md:col-span-3">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Tipo de Resposta</label>
                            <div className="relative">
                              <select
                                value={q.type}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    type: (e.target.value as AgendaCustomQuestionType) || 'nps_0_10',
                                    conditional: e.target.value === 'text' ? undefined : q.conditional,
                                  })
                                }
                                className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-4 pr-10 outline-none text-sm font-bold text-slate-700 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all appearance-none cursor-pointer"
                              >
                                <option value="nps_0_10">Nota (0 a 10)</option>
                                <option value="text">Texto Aberto</option>
                              </select>
                              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
                            </div>
                          </div>

                          <div className="md:col-span-9">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Sua Pergunta</label>
                            <input
                              value={q.prompt}
                              onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                              placeholder={isNps ? 'Ex: Em uma escala de 0 a 10, o quanto você nos indicaria?' : 'Ex: Conte-nos o que achou do atendimento...'}
                              className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-4 outline-none text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeQuestion(q.id)}
                          className="mt-6 p-2.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all shadow-sm active:scale-90"
                          title="Remover pergunta"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>

                      {isNps && (
                        <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-5 space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500" />
                              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Lógica Condicional</h4>
                            </div>
                            <label className="flex items-center gap-3 cursor-pointer">
                              <span className="text-xs font-semibold text-slate-500">Ativar pergunta extra</span>
                              <div className={`flex h-5 w-9 items-center rounded-full transition-colors duration-300 ${conditionalEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                                <input
                                  type="checkbox"
                                  checked={conditionalEnabled}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      conditional: { enabled: e.target.checked, lte, followUpPrompt: follow },
                                    })
                                  }
                                  className="sr-only"
                                />
                                <div className={`h-3 w-3 transform rounded-full bg-white transition-transform duration-300 ease-in-out ${conditionalEnabled ? 'translate-x-5' : 'translate-x-1'}`} />
                              </div>
                            </label>
                          </div>

                          <div className={`grid grid-cols-1 md:grid-cols-12 gap-5 transition-opacity duration-300 ${!conditionalEnabled ? 'opacity-40 pointer-events-none grayscale' : 'opacity-100'}`}>
                            <div className="md:col-span-3">
                              <label className="text-[10px] font-bold text-slate-400 uppercase mb-1.5 block">Se a nota for menor ou igual a:</label>
                              <input
                                type="number"
                                min={0}
                                max={10}
                                value={lte}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    conditional: {
                                      enabled: conditionalEnabled,
                                      lte: Math.max(0, Math.min(10, Math.floor(Number(e.target.value || 6)))) || 6,
                                      followUpPrompt: follow,
                                    },
                                  })
                                }
                                className="w-full h-10 bg-white border border-slate-200 rounded-lg px-3 text-center text-sm font-black text-indigo-600 outline-none focus:border-indigo-500"
                              />
                            </div>

                            <div className="md:col-span-9">
                              <label className="text-[10px] font-bold text-slate-400 uppercase mb-1.5 block">Perguntar em seguida:</label>
                              <input
                                value={follow}
                                onChange={(e) =>
                                  updateQuestion(q.id, {
                                    conditional: { enabled: conditionalEnabled, lte, followUpPrompt: e.target.value },
                                  })
                                }
                                placeholder="Ex: O que poderíamos ter feito melhor hoje?"
                                className="w-full h-10 bg-white border border-slate-200 rounded-lg px-4 outline-none text-sm font-medium text-slate-700 focus:border-indigo-500 transition-all shadow-inner"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* --- Section: Loyalty Reward --- */}
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden transition-all hover:shadow-md">
        <div className="p-6 md:p-8 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Ticket size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Cupom de Agradecimento</h3>
              <p className="text-sm text-slate-500 font-medium">Incentive a próxima visita presenteando quem avaliou.</p>
            </div>
          </div>
        </div>

        <div className="p-6 md:p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <ToggleCard
              checked={settings.sendCoupon}
              onChange={(v) => update('sendCoupon', v)}
              title="Habilitar Recompensa"
              description="Exibe um código de desconto na tela final de sucesso."
              icon={CheckCircle2}
            />

            <div className={`transition-all duration-500 ${!settings.sendCoupon ? 'opacity-30 pointer-events-none scale-[0.98]' : 'opacity-100 scale-100'}`}>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 block ml-1">Código do Cupom</label>
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-indigo-600 transition-colors">
                  <Ticket size={18} />
                </div>
                <input
                  value={settings.couponCode}
                  onChange={(e) => update('couponCode', e.target.value)}
                  placeholder="Ex: FEEDBACK10"
                  className="w-full h-14 pl-12 pr-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none text-base font-black tracking-widest text-indigo-700 placeholder:text-slate-300 placeholder:font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all uppercase"
                />
              </div>
              <p className="mt-2 text-[10px] text-slate-400 font-medium ml-1">
                Importante: O código deve estar cadastrado na aba de <span className="underline">Marketing {'>'} Cupons</span>.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer info (Humanized tech touch) */}
      <footer className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] font-medium text-slate-400 px-2 pb-12">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-500" />
          <p>O totem processa as alterações instantaneamente após salvar.</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 italic">
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            Configurações Versão: 2.0
          </span>
        </div>
      </footer>
    </div>
  );
}