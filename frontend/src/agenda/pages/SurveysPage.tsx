import { useCallback, useEffect, useMemo, useState } from 'react';
import { Star, Smartphone, Globe, MessageSquare, TrendingUp, Settings, Link as LinkIcon, Copy, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';

import apiClient from '@/services/apiClient';
import { useAuth } from '@/contexts/AuthContext';
import { T } from '@/agenda/profile/terms';
import { AgendaReviewCampaign, AgendaReviewCampaignActiveResponse, AgendaReviewFormQuestions, AgendaReviewsDashboardResponse } from './SurveysPage.types';
import { FeedbackListItem, MetricCard, RatingBar } from './SurveysPage.shared';

/**
 * ReviewsPage - Sistema de Avaliação Inteligente
 * Substitui a antiga aba "Pesquisas"
 */
export function SurveysPage() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'configuracoes' | 'historico'>('dashboard');
  const [isCopied, setIsCopied] = useState(false);
  const { currentUser } = useAuth();

  const companyId = useMemo(() => String((currentUser as any)?.companyId || (currentUser as any)?.company || '').trim(), [currentUser]);

  const [reviewLink, setReviewLink] = useState<string>('');
  const [reviewLinkLoading, setReviewLinkLoading] = useState(false);
  const [reviewLinkError, setReviewLinkError] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<AgendaReviewsDashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const DEFAULT_QUESTIONS: AgendaReviewFormQuestions = useMemo(
    () => ({
      main: `De 1 a 5, qual a probabilidade de você indicar ${T.ourBusiness} a um amigo?`,
      service: 'O que achou do serviço "{{service}}"?',
      professional: 'O que achou do atendimento de "{{professional}}"?',
    }),
    []
  );

  const DEFAULT_GOOGLE_REVIEW = useMemo(
    () => ({ enabled: false, minScore: 4, placeId: '', url: '' }),
    []
  );

  const [activeCampaign, setActiveCampaign] = useState<AgendaReviewCampaign | null>(null);
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSavedAt, setConfigSavedAt] = useState<string | null>(null);
  const [configForm, setConfigForm] = useState<{
    askService: boolean;
    askProfessional: boolean;
    questions: AgendaReviewFormQuestions;
    googleReview: { enabled: boolean; minScore: number; placeId: string; url: string };
  }>(() => ({
    askService: true,
    askProfessional: true,
    questions: DEFAULT_QUESTIONS,
    googleReview: DEFAULT_GOOGLE_REVIEW,
  }));

  const normalizePlaceId = (raw: unknown): string => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (v.length < 10 || v.length > 200) return '';
    if (/\s/.test(v)) return '';
    if (!/^[A-Za-z0-9_-]+$/.test(v)) return '';
    return v;
  };

  const normalizeUrl = (raw: unknown): string => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (v.startsWith('http://') || v.startsWith('https://')) return v;
    return '';
  };

  const starsToScore0To10 = (starsRaw: unknown): number => {
    const stars = Math.max(1, Math.min(5, Math.floor(Number(starsRaw))));
    if (!Number.isFinite(stars)) return 8;
    if (stars <= 1) return 0;
    if (stars === 2) return 3;
    if (stars === 3) return 5;
    if (stars === 4) return 8;
    return 10;
  };

  const score0To10ToStars = (scoreRaw: unknown): number => {
    const score = Math.max(0, Math.min(10, Math.floor(Number(scoreRaw))));
    if (!Number.isFinite(score)) return 4;
    if (score >= 10) return 5;
    if (score >= 8) return 4;
    if (score >= 5) return 3;
    if (score >= 3) return 2;
    return 1;
  };

  const buildWriteReviewUrl = (placeId: string): string => {
    const id = normalizePlaceId(placeId);
    if (!id) return '';
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(id)}`;
  };

  const extractPlaceIdFromUrl = (raw: unknown): string => {
    const v = String(raw || '').trim();
    if (!v) return '';
    if (!v.startsWith('http://') && !v.startsWith('https://')) return '';
    try {
      const u = new URL(v);
      return normalizePlaceId(u.searchParams.get('placeid'));
    } catch {
      return '';
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const loadReviewLink = useCallback(async () => {
    if (!companyId) return;
    setReviewLinkLoading(true);
    setReviewLinkError(null);
    try {
      const resp = await apiClient.get('/api/agenda/review-link');
      const link = String(resp.data?.link || '').trim();
      setReviewLink(link);
    } catch (e: any) {
      setReviewLinkError(e?.response?.data?.message || e?.message || 'Falha ao carregar link de avaliação');
    } finally {
      setReviewLinkLoading(false);
    }
  }, [companyId]);

  const loadDashboard = useCallback(async () => {
    if (!companyId) return;
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const resp = await apiClient.get('/api/agenda/reviews/dashboard', { params: { days: 30, limit: 10 } });
      if (resp.data?.success) {
        setDashboard(resp.data as AgendaReviewsDashboardResponse);
      } else {
        setDashboard(null);
        setDashboardError('Falha ao carregar métricas de avaliações');
      }
    } catch (e: any) {
      setDashboard(null);
      setDashboardError(e?.response?.data?.message || e?.message || 'Falha ao carregar métricas de avaliações');
    } finally {
      setDashboardLoading(false);
    }
  }, [companyId]);

  const loadActiveCampaign = useCallback(async () => {
    if (!companyId) return;
    setConfigLoading(true);
    setConfigError(null);
    try {
      const resp = await apiClient.get('/api/agenda/review-campaigns/active');
      const data = resp.data as AgendaReviewCampaignActiveResponse;
      const campaign = data?.campaign ?? null;
      setActiveCampaign(campaign);
      if (campaign?.reviewForm) {
        const askService = Boolean(
          (campaign.reviewForm as any).askService ?? (campaign.reviewForm as any).askServiceProfessional
        );
        const askProfessional = Boolean(
          (campaign.reviewForm as any).askProfessional ?? (campaign.reviewForm as any).askServiceProfessional
        );
        setConfigForm({
          askService,
          askProfessional,
          questions: {
            main: String(campaign.reviewForm.questions?.main || DEFAULT_QUESTIONS.main).trim(),
            service: String(campaign.reviewForm.questions?.service || DEFAULT_QUESTIONS.service).trim(),
            professional: String(campaign.reviewForm.questions?.professional || DEFAULT_QUESTIONS.professional).trim(),
          },
          googleReview: {
            enabled: Boolean(campaign.reviewForm.googleReview?.enabled),
            minScore: score0To10ToStars(campaign.reviewForm.googleReview?.minScore),
            placeId:
              normalizePlaceId(campaign.reviewForm.googleReview?.placeId) ||
              extractPlaceIdFromUrl(campaign.reviewForm.googleReview?.url) ||
              '',
            url: normalizeUrl(campaign.reviewForm.googleReview?.url) || '',
          },
        });
        setConfigSavedAt(campaign.updatedAt || null);
      } else {
        setConfigForm({
          askService: true,
          askProfessional: true,
          questions: DEFAULT_QUESTIONS,
          googleReview: DEFAULT_GOOGLE_REVIEW,
        });
        setConfigSavedAt(null);
      }
    } catch (e: any) {
      setActiveCampaign(null);
      setConfigError(e?.response?.data?.message || e?.message || 'Falha ao carregar configurações');
    } finally {
      setConfigLoading(false);
    }
  }, [DEFAULT_QUESTIONS, companyId]);

  const ensureCampaignAndSave = useCallback(async () => {
    if (!companyId) return;
    setConfigSaving(true);
    setConfigError(null);
    try {
      const googlePlaceId = normalizePlaceId(configForm.googleReview.placeId);
      const googleUrlDerived = googlePlaceId ? buildWriteReviewUrl(googlePlaceId) : normalizeUrl(configForm.googleReview.url);
      if (configForm.googleReview.enabled && !googlePlaceId && !googleUrlDerived) {
        throw new Error('Informe o Place ID do Google para ativar o redirecionamento');
      }

      const minStars = Math.max(1, Math.min(5, Math.floor(Number(configForm.googleReview.minScore))));
      const minScore0To10 = starsToScore0To10(minStars);

      const payloadReviewForm = {
        askService: Boolean(configForm.askService),
        askProfessional: Boolean(configForm.askProfessional),
        askServiceProfessional: Boolean(configForm.askService || configForm.askProfessional),
        questions: {
          main: String(configForm.questions.main || '').trim(),
          service: String(configForm.questions.service || '').trim(),
          professional: String(configForm.questions.professional || '').trim(),
        },
        googleReview: {
          enabled: Boolean(configForm.googleReview.enabled),
          minScore: minScore0To10,
          placeId: googlePlaceId || null,
          url: googleUrlDerived || null,
        },
      };

      const campaignId = activeCampaign?.id
        ? String(activeCampaign.id)
        : await (async () => {
            const created = await apiClient.post('/api/agenda/review-campaigns', {
              name: 'Avaliação (Agenda)',
              active: true,
              reviewForm: payloadReviewForm,
            });
            const next = created.data?.campaign as AgendaReviewCampaign | undefined;
            if (next?.id) {
              setActiveCampaign(next);
              return String(next.id);
            }
            throw new Error('Falha ao criar campanha de avaliação');
          })();

      const saved = await apiClient.patch(`/api/agenda/review-campaigns/${encodeURIComponent(campaignId)}`, {
        reviewForm: payloadReviewForm,
      });
      const next = saved.data?.campaign as AgendaReviewCampaign | undefined;
      if (next?.id) {
        setActiveCampaign(next);
        setConfigSavedAt(next.updatedAt || null);
      }
    } catch (e: any) {
      setConfigError(e?.response?.data?.message || e?.message || 'Falha ao salvar configurações');
    } finally {
      setConfigSaving(false);
    }
  }, [
    activeCampaign?.id,
    companyId,
    configForm.googleReview.enabled,
    configForm.googleReview.minScore,
    configForm.googleReview.placeId,
    configForm.googleReview.url,
    configForm.askProfessional,
    configForm.askService,
    configForm.questions.main,
    configForm.questions.professional,
    configForm.questions.service,
  ]);

  useEffect(() => {
    void loadReviewLink();
    void loadDashboard();
  }, [loadDashboard, loadReviewLink]);

  useEffect(() => {
    if (activeTab !== 'configuracoes') return;
    void loadActiveCampaign();
  }, [activeTab, loadActiveCampaign]);

  const stats = dashboard?.stats;
  const dist = dashboard?.distributionPercent;
  const recent = dashboard?.recent ?? [];
  const conversionPercent = useMemo(() => {
    if (!stats?.total) return 0;
    return Math.round((stats.redirectedToGoogle / stats.total) * 100);
  }, [stats?.redirectedToGoogle, stats?.total]);

  return (
    <div className="w-full max-w-[100vw] min-h-screen overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 lg:p-8 font-sans text-slate-900 pb-20">
      
      {/* HEADER DINÂMICO */}
      <header className="mb-6 sm:mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between w-full mx-auto max-w-7xl">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">Avaliações</h1>
          <p className="text-sm sm:text-base text-slate-500 font-medium truncate">Gerencie sua reputação online e feedback.</p>
        </div>
        
        <div className="w-full sm:w-auto -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0">
          <nav className="flex bg-slate-200/50 p-1.5 rounded-xl sm:rounded-2xl min-w-max w-full sm:w-auto">
            <button 
              onClick={() => setActiveTab('dashboard')}
              className={`flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] sm:min-h-[40px] text-sm font-semibold rounded-lg sm:rounded-xl transition-all ${activeTab === 'dashboard' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Painel
            </button>
            <button 
              onClick={() => setActiveTab('configuracoes')}
              className={`flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] sm:min-h-[40px] text-sm font-semibold rounded-lg sm:rounded-xl transition-all ${activeTab === 'configuracoes' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Configurações
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl w-full">
        {activeTab === 'dashboard' ? (
          <>
            {/* GRID DE MÉTRICAS */}
            <div className="mb-6 sm:mb-8 grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4 w-full">
              <MetricCard 
                title="Média Geral" 
                value={dashboardLoading ? '—' : stats?.avgRating != null ? stats.avgRating.toFixed(1) : '—'} 
                subValue={`Últimos ${dashboard?.rangeDays ?? 30} dias`} 
                icon={<Star className="text-amber-500 fill-amber-500" />} 
              />
              <MetricCard 
                title="Total de Avaliações" 
                value={dashboardLoading ? '—' : (stats?.total ?? 0).toLocaleString()} 
                subValue={`Últimos ${dashboard?.rangeDays ?? 30} dias`} 
                icon={<MessageSquare className="text-indigo-600" />} 
              />
              <MetricCard 
                title="Enviados ao Google" 
                value={dashboardLoading ? '—' : (stats?.redirectedToGoogle ?? 0).toLocaleString()} 
                subValue={`Conversão de ${conversionPercent}%`} 
                icon={<Globe className="text-blue-600" />} 
              />
              <MetricCard 
                title="Feedbacks Críticos" 
                value={dashboardLoading ? '—' : String(stats?.critical ?? 0)} 
                subValue="Notas 1-2" 
                icon={<AlertCircle className="text-rose-500" />} 
              />
            </div>

            <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-3 w-full items-start">
              {/* LINK DE AVALIAÇÃO ATIVA */}
              <div className="lg:col-span-2 space-y-6 w-full">
                <div className="rounded-2xl sm:rounded-3xl border border-indigo-100 bg-white p-4 sm:p-6 shadow-sm border-l-4 border-l-indigo-500 w-full">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between mb-4 gap-4 w-full">
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">Link de Avaliação Ativo</h3>
                      <p className="text-xs sm:text-sm text-slate-500">Este é o link único que deve ser enviado no WhatsApp.</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadReviewLink().catch(() => undefined)}
                        disabled={!companyId || reviewLinkLoading}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white min-h-[44px] sm:min-h-[36px] px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all disabled:opacity-50"
                        title="Recarregar link"
                      >
                        <Settings className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        <span className="hidden sm:inline">{reviewLinkLoading ? 'Carregando...' : 'Atualizar'}</span>
                      </button>

                      <span className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg sm:rounded-full bg-emerald-100 px-3 sm:px-2.5 text-xs font-bold text-emerald-700">
                        ATIVO
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 w-full">
                    <div className="flex items-center gap-2 w-full min-w-0">
                      <LinkIcon className="h-4 w-4 text-slate-400 flex-shrink-0" />
                      <code className="text-xs sm:text-sm font-medium text-indigo-600 flex-1 min-w-0 break-all">
                        {reviewLinkLoading ? 'Carregando link…' : reviewLink || 'Link não configurado'}
                      </code>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
                      <button 
                        onClick={() => reviewLink && copyToClipboard(reviewLink)}
                        disabled={!reviewLink}
                        className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[36px] bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all disabled:opacity-50"
                      >
                        {isCopied ? <CheckCircle2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-500" /> : <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />}
                        {isCopied ? 'Copiado!' : 'Copiar'}
                      </button>

                      <a
                        href={reviewLink || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 min-h-[44px] sm:min-h-[36px] bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all ${
                          !reviewLink ? 'pointer-events-none opacity-50' : ''
                        }`}
                        title="Abrir link público"
                      >
                        <ExternalLink className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        Abrir
                      </a>
                    </div>
                  </div>

                  {reviewLinkError && (
                    <div className="mt-2 inline-flex items-center gap-2 text-xs sm:text-sm text-rose-700">
                      <AlertCircle className="h-4 w-4 flex-shrink-0" />
                      <span className="truncate">{reviewLinkError}</span>
                    </div>
                  )}
                  
                  <div className="mt-4 flex items-center gap-2 sm:gap-4 text-[10px] sm:text-xs font-semibold text-slate-500">
                    <span className="flex items-center gap-1 truncate"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> Variável WhatsApp: {'{{link_avaliacao}}'}</span>
                  </div>
                </div>

                {/* LISTA DE ÚLTIMOS FEEDBACKS */}
                <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-sm w-full">
                  <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-base sm:text-lg font-bold text-slate-800 truncate">Feedbacks Recentes</h3>
                    <button
                      className="text-xs sm:text-sm font-bold text-indigo-600 hover:text-indigo-700 disabled:opacity-50 shrink-0 min-h-[44px] sm:min-h-0 flex items-center"
                      disabled
                      title="Em breve"
                    >
                      Ver todos
                    </button>
                  </div>
                  <div className="w-full">
                    {dashboardError ? (
                      <div className="p-4 sm:p-6 text-sm text-rose-700 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        {dashboardError}
                      </div>
                    ) : dashboardLoading ? (
                      <div className="p-4 sm:p-6 text-sm text-slate-500">Carregando feedbacks…</div>
                    ) : recent.length === 0 ? (
                      <div className="p-4 sm:p-6 text-sm text-slate-500">Nenhuma avaliação encontrada.</div>
                    ) : (
                      <div className="divide-y divide-slate-100 w-full">
                        {recent.map((r) => (
                          <FeedbackListItem
                            key={r.id}
                            customer={r.customerName || 'Cliente'}
                            rating={r.rating}
                            service={r.serviceName || '—'}
                            staff={r.professionalName || '—'}
                            comment={r.comment || 'Sem comentário'}
                            isGoogle={r.isGoogle}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ASIDE DE INSIGHTS */}
              <aside className="space-y-6 w-full">
                <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm w-full">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-4 sm:mb-4 text-center truncate">Distribuição de Notas</h3>
                  <div className="space-y-3 w-full">
                    <RatingBar star={5} percent={dist?.[5] ?? 0} color="bg-emerald-500" />
                    <RatingBar star={4} percent={dist?.[4] ?? 0} color="bg-blue-500" />
                    <RatingBar star={3} percent={dist?.[3] ?? 0} color="bg-amber-500" />
                    <RatingBar star={2} percent={dist?.[2] ?? 0} color="bg-orange-500" />
                    <RatingBar star={1} percent={dist?.[1] ?? 0} color="bg-rose-500" />
                  </div>
                </div>

                <div className="rounded-2xl sm:rounded-3xl border border-indigo-100 bg-indigo-50/30 p-4 sm:p-6 w-full">
                  <div className="flex items-center gap-2 font-bold mb-2 text-indigo-900 truncate">
                    <TrendingUp className="h-4 w-4 shrink-0" />
                    Insight do {T.professional}
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed text-indigo-800/80">
                    {dashboard?.insight ? (
                      <>
                        O {T.professionalLower} <strong>{dashboard.insight.professionalName || dashboard.insight.professionalId}</strong> possui a maior conversão
                        para avaliações no Google ({dashboard.insight.conversionPercent}%) nos últimos {dashboard.rangeDays} dias.
                      </>
                    ) : (
                      <>Sem dados suficientes para gerar um insight.</>
                    )}
                  </p>
                </div>
              </aside>
            </div>
          </>
        ) : (
          /* ABA DE CONFIGURAÇÕES */
          <div className="w-full space-y-6 sm:space-y-8 animate-in fade-in duration-300">
            <div className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 md:p-8 shadow-sm w-full">
              <div className="flex items-center gap-3 mb-6 sm:mb-8 border-b border-slate-100 pb-4 w-full">
                <div className="p-2 bg-indigo-50 rounded-lg shrink-0">
                  <Settings className="h-5 w-5 sm:h-6 sm:w-6 text-indigo-600" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 truncate">Configurações da Avaliação</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 md:gap-12 w-full">
                <div className="space-y-6 w-full">
                  <h4 className="font-bold text-slate-800 flex items-center gap-2 truncate">
                    <Smartphone className="h-4 w-4 shrink-0" /> Perguntas da Tela
                  </h4>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 w-full">
                    <p className="text-sm font-bold text-slate-800 mb-1 truncate">Perguntas adicionais</p>
                    <p className="text-xs text-slate-500 mb-4 line-clamp-2">Você pode ativar só uma, ou as duas.</p>

                    <div className="space-y-4 sm:space-y-3 w-full">
                      <div className="flex items-center justify-between gap-4 w-full">
                        <div className="min-w-0 pr-2">
                          <p className="text-sm font-bold text-slate-700 truncate">Avaliar Serviço</p>
                          <p className="text-[10px] sm:text-xs text-slate-500 leading-tight mt-0.5">Mostra a pergunta do serviço.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer min-h-[44px] sm:min-h-0 shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={Boolean(configForm.askService)}
                            onChange={(e) =>
                              setConfigForm((prev) => ({ ...prev, askService: Boolean(e.target.checked) }))
                            }
                            disabled={configLoading || configSaving}
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-4 w-full">
                        <div className="min-w-0 pr-2">
                          <p className="text-sm font-bold text-slate-700 truncate">Avaliar {T.professional}</p>
                          <p className="text-[10px] sm:text-xs text-slate-500 leading-tight mt-0.5">Mostra a pergunta do {T.professionalLower}.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer min-h-[44px] sm:min-h-0 shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={Boolean(configForm.askProfessional)}
                            onChange={(e) =>
                              setConfigForm((prev) => ({ ...prev, askProfessional: Boolean(e.target.checked) }))
                            }
                            disabled={configLoading || configSaving}
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 w-full">
                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Pergunta principal (1–5)</label>
                      <textarea
                        value={configForm.questions.main}
                        onChange={(e) =>
                          setConfigForm((prev) => ({ ...prev, questions: { ...prev.questions, main: e.target.value } }))
                        }
                        rows={3}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                        placeholder={DEFAULT_QUESTIONS.main}
                        disabled={configLoading || configSaving}
                      />
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Pergunta do serviço</label>
                      <textarea
                        value={configForm.questions.service}
                        onChange={(e) =>
                          setConfigForm((prev) => ({ ...prev, questions: { ...prev.questions, service: e.target.value } }))
                        }
                        rows={2}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                        placeholder={DEFAULT_QUESTIONS.service}
                        disabled={configLoading || configSaving}
                      />
                      <p className="text-[10px] sm:text-[11px] text-slate-500">Use <span className="font-mono">{'{{service}}'}</span> para inserir o nome do serviço.</p>
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Pergunta do {T.professionalLower}</label>
                      <textarea
                        value={configForm.questions.professional}
                        onChange={(e) =>
                          setConfigForm((prev) => ({ ...prev, questions: { ...prev.questions, professional: e.target.value } }))
                        }
                        rows={2}
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                        placeholder={DEFAULT_QUESTIONS.professional}
                        disabled={configLoading || configSaving}
                      />
                      <p className="text-[10px] sm:text-[11px] text-slate-500">Use <span className="font-mono">{'{{professional}}'}</span> para inserir o nome do {T.professionalLower}.</p>
                    </div>

                    {configError && (
                      <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-rose-700 w-full">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{configError}</span>
                      </div>
                    )}

                    {configSavedAt && (
                      <div className="text-[10px] sm:text-xs font-semibold text-slate-500">Última atualização: {new Date(configSavedAt).toLocaleString()}</div>
                    )}
                  </div>
                </div>

                <div className="space-y-6 w-full">
                  <h4 className="font-bold text-slate-800 flex items-center gap-2 truncate">
                    <Globe className="h-4 w-4 shrink-0" /> Redirecionamento Google
                  </h4>
                  
                  <div className="space-y-4 w-full">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 w-full">
                      <div className="flex items-center justify-between gap-4 w-full">
                        <div className="min-w-0 pr-2">
                          <p className="text-sm font-bold text-slate-700 truncate">Ativar redirecionamento</p>
                          <p className="text-[10px] sm:text-xs text-slate-500 leading-tight mt-0.5">Só redireciona se atingir o mínimo.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer min-h-[44px] sm:min-h-0 shrink-0">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={Boolean(configForm.googleReview.enabled)}
                            onChange={(e) =>
                              setConfigForm((prev) => ({
                                ...prev,
                                googleReview: { ...prev.googleReview, enabled: Boolean(e.target.checked) },
                              }))
                            }
                            disabled={configLoading || configSaving}
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Nota mínima (1 a 5)</label>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        step={1}
                        value={configForm.googleReview.minScore}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            googleReview: { ...prev.googleReview, minScore: Number(e.target.value) },
                          }))
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                        disabled={configLoading || configSaving}
                      />
                      <p className="text-[10px] sm:text-[11px] text-slate-500">Dica: para mandar para o Google quando der 4–5 estrelas, use 4.</p>
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Place ID do Google</label>
                      <input
                        type="text"
                        value={configForm.googleReview.placeId}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            googleReview: { ...prev.googleReview, placeId: e.target.value },
                          }))
                        }
                        placeholder="Ex: ChIJPzXzUe_NuAcRZ3hyXPcf0Rs"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                        disabled={configLoading || configSaving}
                      />
                      <p className="text-[10px] sm:text-[11px] text-slate-500 leading-tight">
                        Como pegar o Place ID: abra o{' '}
                        <a
                          className="font-bold text-indigo-600 hover:text-indigo-700"
                          href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder?hl=pt-br"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Place ID Finder
                        </a>
                        , pesquise o local e copie o campo "Place ID".
                      </p>
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">Link de direcionamento gerado</label>
                      {buildWriteReviewUrl(configForm.googleReview.placeId) ? (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
                          <div className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-indigo-700 break-all flex items-center min-h-[44px]">
                            {buildWriteReviewUrl(configForm.googleReview.placeId)}
                          </div>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(buildWriteReviewUrl(configForm.googleReview.placeId))}
                            className="flex items-center justify-center gap-1.5 px-4 min-h-[44px] bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all shrink-0"
                            title="Copiar link"
                          >
                            {isCopied ? <CheckCircle2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-500" /> : <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />}
                            {isCopied ? 'Copiado!' : 'Copiar'}
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 min-h-[44px] flex items-center">
                          Informe o Place ID para gerar o link.
                        </div>
                      )}
                      <p className="text-[10px] sm:text-[11px] text-slate-500 leading-tight">
                        Esse é o link do Google (para testar). Para o cliente, continue enviando o <strong>Link de Avaliação</strong>.
                      </p>
                    </div>

                    <div className="space-y-2 w-full">
                      <label className="text-xs sm:text-sm font-bold text-slate-700">(Opcional) Colar link com placeid</label>
                      <input
                        type="text"
                        value={configForm.googleReview.url}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const extracted = extractPlaceIdFromUrl(raw);
                          setConfigForm((prev) => ({
                            ...prev,
                            googleReview: {
                              ...prev.googleReview,
                              url: raw,
                              placeId: extracted || prev.googleReview.placeId,
                            },
                          }));
                        }}
                        placeholder="https://search.google.com/local/writereview?placeid=..."
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                        disabled={configLoading || configSaving}
                      />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 w-full">
                      <p className="text-xs sm:text-sm font-bold text-slate-700 mb-1">Link de Avaliação do Sistema</p>
                      <p className="text-[10px] sm:text-xs text-slate-500 mb-3 leading-tight">Esse é o link que vai para o cliente. Se a nota atingir o mínimo, ele é direcionado ao Google.</p>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full">
                        <div className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-indigo-700 break-all flex items-center min-h-[44px]">
                          {reviewLink || 'Carregando…'}
                        </div>
                        <button
                          type="button"
                          onClick={() => reviewLink && copyToClipboard(reviewLink)}
                          disabled={!reviewLink}
                          className="flex items-center justify-center gap-1.5 px-4 min-h-[44px] bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all disabled:opacity-50 shrink-0"
                        >
                          {isCopied ? <CheckCircle2 className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-500" /> : <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />}
                          {isCopied ? 'Copiado!' : 'Copiar'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 sm:mt-12 pt-6 sm:pt-8 border-t border-slate-100 flex flex-col sm:flex-row justify-end gap-3 w-full">
                <button
                  type="button"
                  onClick={() => loadActiveCampaign().catch(() => undefined)}
                  disabled={configLoading || configSaving}
                  className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-bold text-slate-600 border border-slate-200 hover:bg-slate-50 transition-all disabled:opacity-50"
                >
                  Recarregar
                </button>
                <button
                  type="button"
                  onClick={() => ensureCampaignAndSave().catch(() => undefined)}
                  disabled={configLoading || configSaving}
                  className="w-full sm:w-auto min-h-[44px] px-8 py-2.5 rounded-xl bg-slate-900 text-sm font-bold text-white shadow-lg shadow-slate-900/20 hover:bg-slate-800 transition-all disabled:opacity-50"
                >
                  {configSaving ? 'Salvando…' : activeCampaign ? 'Salvar Alterações' : 'Criar e Salvar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}