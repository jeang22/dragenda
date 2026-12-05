import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { 
  ImagePlus, 
  Save, 
  UploadCloud, 
  Globe, 
  Clock, 
  Palette, 
  CreditCard, 
  Layout, 
  Type, 
  Copy, 
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Phone,
  Instagram,
  Facebook,
  Youtube,
  Music2,
} from 'lucide-react';
import { apiCall } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  getAgendaSiteConfig,
  saveAgendaSiteConfig,
  type AgendaSiteConfig,
  type AgendaSitePaymentsConfig,
  type AgendaSiteAboutConfig,
  type AgendaSiteGalleryConfig,
  type AgendaSiteLocationConfig,
  type AgendaSiteWhatsAppConfig,
  type AgendaSiteSocialsConfig,
} from '@/agenda/services/agendaSite.service';
import { T, getActiveProfile } from '@/agenda/profile/terms';
import { buildDefaultGallery, coerceFiveGalleryImages } from './AgendaSitePage.coerceFiveGalleryImages';
import { WEEKDAYS, buildDefaultWorkingDays, mapWorkingHoursToDays } from './AgendaSitePage.mapWorkingHoursToDays';
import { InputStyle, TextareaStyle } from './AgendaSitePage.inputStyle';
import { FormLabel, SectionCard, Toggle, buildDefaultAbout, buildDefaultLocation, buildDefaultPayments, buildDefaultSocials, buildDefaultWhatsApp, buildWorkingHoursPayload, getCompanyIdFromUser } from './AgendaSitePage.shared';

export function AgendaSitePage() {
  const { currentUser } = useAuth();
  const companyId = useMemo(() => getCompanyIdFromUser(currentUser), [currentUser]);

  const [config, setConfig] = useState<AgendaSiteConfig>({
    variant: 'default',
    payments: buildDefaultPayments(),
    about: buildDefaultAbout(),
    gallery: buildDefaultGallery(),
    location: buildDefaultLocation(),
    whatsapp: buildDefaultWhatsApp(),
    socials: buildDefaultSocials(),
  });
  const [workingDays, setWorkingDays] = useState<Record<number, { enabled: boolean; start: string; end: string }>>(() => buildDefaultWorkingDays());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const resp = await getAgendaSiteConfig();
        if (!alive) return;
        const baseGallery = resp.gallery || buildDefaultGallery();
        setConfig({
          ...resp,
          payments: resp.payments || buildDefaultPayments(),
          about: resp.about || buildDefaultAbout(),
          gallery: {
            ...(baseGallery || buildDefaultGallery()),
            images: coerceFiveGalleryImages((baseGallery as any)?.images),
          },
          location: resp.location || buildDefaultLocation(),
          whatsapp: resp.whatsapp || buildDefaultWhatsApp(),
          socials: resp.socials || buildDefaultSocials(),
        });
        setWorkingDays(mapWorkingHoursToDays(resp.workingHours));
      } catch (err: any) {
        if (!alive) return;
        toast.error(String(err?.message || 'Falha ao carregar configurações do site'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const update = (patch: Partial<AgendaSiteConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const updatePayments = (patch: Partial<AgendaSitePaymentsConfig>) => {
    setConfig((prev) => ({
      ...prev,
      payments: {
        ...(prev.payments || buildDefaultPayments()),
        ...patch,
      },
    }));
  };

  const updateAbout = (patch: Partial<AgendaSiteAboutConfig>) => {
    setConfig((prev) => ({
      ...prev,
      about: {
        ...(prev.about || buildDefaultAbout()),
        ...patch,
      },
    }));
  };

  const updateAboutHighlight = (index: number, patch: Partial<NonNullable<AgendaSiteAboutConfig['highlights']>[number]>) => {
    setConfig((prev) => {
      const base = prev.about || buildDefaultAbout();
      const list = Array.isArray(base.highlights) ? [...base.highlights] : [];
      const current = list[index] || { enabled: true, title: '', description: '' };
      list[index] = { ...current, ...patch };
      return { ...prev, about: { ...base, highlights: list } };
    });
  };

  const updateGallery = (patch: Partial<AgendaSiteGalleryConfig>) => {
    setConfig((prev) => ({
      ...prev,
      gallery: {
        ...(prev.gallery || buildDefaultGallery()),
        ...patch,
      },
    }));
  };

  const setGalleryImages = (images: AgendaSiteGalleryConfig['images']) => {
    setConfig((prev) => ({
      ...prev,
      gallery: {
        ...(prev.gallery || buildDefaultGallery()),
        images: coerceFiveGalleryImages(images),
      },
    }));
  };

  const updateLocation = (patch: Partial<AgendaSiteLocationConfig>) => {
    setConfig((prev) => ({
      ...prev,
      location: {
        ...(prev.location || buildDefaultLocation()),
        ...patch,
      },
    }));
  };

  const updateWhatsApp = (patch: Partial<AgendaSiteWhatsAppConfig>) => {
    setConfig((prev) => ({
      ...prev,
      whatsapp: {
        ...(prev.whatsapp || buildDefaultWhatsApp()),
        ...patch,
      },
    }));
  };

  const updateSocials = (patch: Partial<AgendaSiteSocialsConfig>) => {
    setConfig((prev) => ({
      ...prev,
      socials: {
        ...(prev.socials || buildDefaultSocials()),
        ...patch,
      },
    }));
  };

  const updateSocialLink = (
    key: 'instagram' | 'facebook' | 'youtube' | 'tiktok',
    patch: Partial<NonNullable<AgendaSiteSocialsConfig['instagram']>>
  ) => {
    setConfig((prev) => {
      const base = prev.socials || buildDefaultSocials();
      const current = (base as any)[key] || { enabled: false, url: null };
      return {
        ...prev,
        socials: {
          ...base,
          [key]: {
            ...current,
            ...patch,
          },
        },
      };
    });
  };

  const uploadMedia = async (file: File) => {
    if (!companyId) {
      toast.error(`${T.business} inválido.`);
      return null;
    }

    const form = new FormData();
    form.append('file', file);

    try {
      const response = await apiCall<{ success: boolean; url: string }>(
        {
          endpoint: `/upload/${encodeURIComponent(companyId)}/media`,
          method: 'POST',
          data: form,
          isFormData: true,
        }
      );

      const url = String((response as any)?.url || '').trim();
      if (!url) {
        toast.error('Upload concluído, mas sem URL válida.');
        return null;
      }

      toast.success('Imagem enviada com sucesso.');
      return url;
    } catch (err: any) {
      toast.error(String(err?.message || 'Falha ao enviar imagem'));
      return null;
    }
  };

  const handleUpload = async (file: File, field: 'logoUrl' | 'backgroundImage') => {
    const url = await uploadMedia(file);
    if (!url) return;
    update({ [field]: url } as Partial<AgendaSiteConfig>);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: AgendaSiteConfig = {
        ...config,
        workingHours: buildWorkingHoursPayload(workingDays),
      };
      await saveAgendaSiteConfig(payload);
      toast.success('Configurações salvas com sucesso!');
    } catch (err: any) {
      toast.error(String(err?.message || 'Falha ao salvar configurações'));
    } finally {
      setSaving(false);
    }
  };

  const defaultPublicLink = useMemo(() => {
    if (!companyId || typeof window === 'undefined') return '';
    return `${window.location.origin}/agenda/${encodeURIComponent(companyId)}`;
  }, [companyId]);

  const publicLink = config.bookingLink || defaultPublicLink;

  return (
    <div className="w-full max-w-[100vw] min-h-full bg-transparent pb-20 overflow-x-hidden font-sans text-slate-900 relative">
      {/* Topbar Integrada */}
      <div className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 w-full">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 w-full">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">Canais de Agendamento</h2>
            <p className="hidden sm:block text-sm font-medium text-slate-500 truncate">Configure como seus clientes interagem com seu site público.</p>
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
              {saving ? 'Salvando...' : 'Publicar Alterações'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto sm:px-6 w-full mt-4 sm:mt-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 animate-pulse w-full">
            <Layout size={48} className="mb-4" />
            <p className="font-medium text-sm">Carregando sua estrutura...</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:gap-8 xl:grid-cols-12 w-full">
            {/* Coluna de Configuração */}
            <div className="xl:col-span-8 space-y-6 sm:space-y-8 w-full">
              
              {/* Seção: Link Público */}
              <section className="bg-indigo-900 sm:rounded-[20px] p-5 sm:p-6 text-white shadow-xl shadow-indigo-100 overflow-hidden relative group w-full">
                <div className="absolute right-[-20px] top-[-20px] opacity-10 sm:group-hover:rotate-12 transition-transform duration-700 pointer-events-none">
                  <Globe size={180} />
                </div>
                <div className="relative z-10 space-y-4 w-full">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-white/10 rounded-lg backdrop-blur-sm flex-shrink-0">
                      <Globe size={20} className="text-indigo-200" />
                    </div>
                    <h3 className="text-base sm:text-lg font-bold">Seu link de agendamento</h3>
                  </div>
                  
                  <div className="grid gap-4 w-full">
                    <div className="flex flex-col sm:flex-row items-stretch gap-2 w-full">
                      <div className="flex-1 bg-white/10 backdrop-blur-md border border-white/20 rounded-xl px-4 py-3 text-xs sm:text-sm font-mono truncate flex items-center min-h-[44px]">
                        {publicLink}
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(publicLink);
                              toast.success('Link copiado para a área de transferência!');
                            } catch {
                              toast.error('Erro ao copiar link');
                            }
                          }}
                          className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white text-indigo-900 px-4 min-h-[44px] rounded-xl text-sm font-bold transition-all hover:bg-slate-100 active:scale-95"
                        >
                          <Copy size={16} /> Copiar
                        </button>
                        <a 
                          href={publicLink} 
                          target="_blank" 
                          rel="noreferrer"
                          className="flex items-center justify-center min-h-[44px] w-12 sm:w-auto sm:px-4 bg-indigo-500/30 hover:bg-indigo-500/50 rounded-xl transition-all border border-white/20"
                          aria-label="Abrir link"
                        >
                          <ExternalLink size={18} />
                        </a>
                      </div>
                    </div>
                    <div className="w-full">
                      <FormLabel label="Personalizar Slug" hint="Altere a parte final do link (requer disponibilidade).">
                        <input
                          className="w-full min-h-[44px] rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-indigo-300 focus:outline-none focus:ring-2 focus:ring-white/30 transition-all appearance-none"
                          value={config.bookingLink || ''}
                          onChange={(e) => update({ bookingLink: e.target.value })}
                          placeholder={`Ex: ${getActiveProfile().site.exampleSlug}`}
                        />
                      </FormLabel>
                    </div>
                  </div>
                </div>
              </section>

              {/* Seção: Identidade Visual */}
              <SectionCard title="Identidade Visual" icon={Palette} description="Como sua marca será vista pelos clientes.">
                <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                  <div className="w-full">
                    <FormLabel label="Nome da Marca">
                      <input
                        className={InputStyle}
                        value={config.brandName || ''}
                        onChange={(e) => update({ brandName: e.target.value })}
                        placeholder={`Ex: ${getActiveProfile().terms.exampleBusinessName}`}
                      />
                    </FormLabel>
                  </div>

                  <div className="w-full">
                    <FormLabel label="Estilo de Layout">
                      <select
                        className={`${InputStyle} appearance-none pr-10 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%22%200%22%2020%22%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px] bg-no-repeat bg-[right_0.75rem_center]`}
                        value={config.variant}
                        onChange={(e) => update({ variant: e.target.value as AgendaSiteConfig['variant'] })}
                      >
                        <option value="default">Moderno (Padrão)</option>
                        <option value="estetica">Clean Estética</option>
                      </select>
                    </FormLabel>
                  </div>

                  <div className="md:col-span-2 grid gap-4 sm:gap-6 md:grid-cols-2 p-4 rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="w-full">
                      <FormLabel label={`Logo ${T.ofBusiness}`} hint="Formatos PNG, JPG ou SVG.">
                        <div className="flex flex-col gap-2 sm:gap-3 w-full">
                          <input
                            className={InputStyle}
                            value={config.logoUrl || ''}
                            onChange={(e) => update({ logoUrl: e.target.value })}
                            placeholder="URL da logo (opcional)"
                          />
                          <div className="relative group cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-white p-4 hover:border-indigo-400 hover:bg-indigo-50 transition-all text-center flex items-center justify-center min-h-[80px]">
                            <input
                              type="file"
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUpload(file, 'logoUrl');
                              }}
                            />
                            <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                              <UploadCloud className="text-slate-400 group-hover:text-indigo-500 transition-colors w-5 h-5 sm:w-6 sm:h-6" />
                              <span className="text-[11px] sm:text-xs font-bold text-slate-500 group-hover:text-indigo-700">Subir nova logo</span>
                            </div>
                          </div>
                        </div>
                      </FormLabel>
                    </div>

                    <div className="w-full">
                      <FormLabel label="Imagem de Fundo (Hero)" hint="Aparece no topo do seu site.">
                         <div className="flex flex-col gap-2 sm:gap-3 w-full">
                          <input
                            className={InputStyle}
                            value={config.backgroundImage || ''}
                            onChange={(e) => update({ backgroundImage: e.target.value })}
                            placeholder="URL da imagem (opcional)"
                          />
                          <div className="relative group cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-white p-4 hover:border-indigo-400 hover:bg-indigo-50 transition-all text-center flex items-center justify-center min-h-[80px]">
                            <input
                              type="file"
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUpload(file, 'backgroundImage');
                              }}
                            />
                            <div className="flex flex-col items-center gap-1.5 sm:gap-2">
                              <ImagePlus className="text-slate-400 group-hover:text-indigo-500 transition-colors w-5 h-5 sm:w-6 sm:h-6" />
                              <span className="text-[11px] sm:text-xs font-bold text-slate-500 group-hover:text-indigo-700">Subir imagem de fundo</span>
                            </div>
                          </div>
                        </div>
                      </FormLabel>
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Horários */}
              <SectionCard title="Horários de Atendimento" icon={Clock} description="Horários globais para liberação de slots automáticos.">
                <div className="grid gap-2 sm:gap-3 w-full">
                  {WEEKDAYS.map((day) => {
                    const current = workingDays[day.id];
                    const isEnabled = current?.enabled ?? false;
                    const isDisabled = loading || saving;
                    return (
                      <div 
                        key={day.id} 
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-3 sm:p-4 rounded-xl border transition-all w-full ${
                          isEnabled ? 'bg-white border-indigo-100 shadow-sm' : 'bg-slate-50 border-slate-200 opacity-80 sm:opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <label className={`relative inline-flex items-center min-h-[44px] sm:min-h-0 ${isDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
                            <input
                              type="checkbox"
                              className="sr-only peer"
                              checked={isEnabled}
                              disabled={isDisabled}
                              onChange={(e) =>
                                setWorkingDays((prev) => ({
                                  ...prev,
                                  [day.id]: { ...prev[day.id], enabled: e.target.checked },
                                }))
                              }
                            />
                            <div
                              className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"
                              onClick={(e) => {
                                e.preventDefault();
                                if (isDisabled) return;
                                setWorkingDays((prev) => ({
                                  ...prev,
                                  [day.id]: { ...prev[day.id], enabled: !(prev[day.id]?.enabled ?? false) },
                                }));
                              }}
                            />
                          </label>
                          <span className={`text-sm font-bold ${isEnabled ? 'text-slate-900' : 'text-slate-500'}`}>{day.label}</span>
                        </div>

                        <div className={`flex items-center gap-2 transition-all w-full sm:w-auto ${isEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'} ${isDisabled ? 'pointer-events-none' : ''}`}>
                          <input
                            type="time"
                            className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 sm:px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-500 transition-all appearance-none"
                            value={current?.start || '09:00'}
                            onChange={(e) =>
                              setWorkingDays((prev) => ({
                                ...prev,
                                [day.id]: { ...prev[day.id], start: e.target.value },
                              }))
                            }
                          />
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">até</span>
                          <input
                            type="time"
                            className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 sm:px-3 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-500 transition-all appearance-none"
                            value={current?.end || '18:00'}
                            onChange={(e) =>
                              setWorkingDays((prev) => ({
                                ...prev,
                                [day.id]: { ...prev[day.id], end: e.target.value },
                              }))
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </SectionCard>

              {/* Seção: Mensagens */}
              <SectionCard title="Mensagens do Cabeçalho" icon={Type} description="Textos persuasivos para o topo da página (Hero section).">
                <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                  <div className="w-full">
                    <FormLabel label="Selo/Badge (Hero)" hint="Pequeno texto acima do título (ex: Sinta-se Única).">
                      <input
                        className={InputStyle}
                        value={config.heroBadge || ''}
                        onChange={(e) => update({ heroBadge: e.target.value })}
                        placeholder="Ex: Sinta-se Única"
                      />
                    </FormLabel>
                  </div>
                  <div className="w-full">
                    <FormLabel label="Título de Boas-vindas">
                      <input
                        className={InputStyle}
                        value={config.heroTitle || ''}
                        onChange={(e) => update({ heroTitle: e.target.value })}
                        placeholder="Ex: Agende seu horário conosco"
                      />
                    </FormLabel>
                  </div>
                  <div className="w-full">
                    <FormLabel label="Destaque do Título" hint="Se informado, essa palavra será destacada.">
                      <input
                        className={InputStyle}
                        value={config.heroTitleHighlight || ''}
                        onChange={(e) => update({ heroTitleHighlight: e.target.value })}
                        placeholder="Ex: facilidade"
                      />
                    </FormLabel>
                  </div>
                  <div className="w-full">
                    <FormLabel label="Subtítulo Descritivo">
                      <input
                        className={InputStyle}
                        value={config.heroSubtitle || ''}
                        onChange={(e) => update({ heroSubtitle: e.target.value })}
                        placeholder="Ex: Escolha o melhor horário para você."
                      />
                    </FormLabel>
                  </div>
                  <div className="w-full">
                    <FormLabel label="Texto do botão (Topo)" hint="Botão do menu superior.">
                      <input
                        className={InputStyle}
                        value={config.heroTopCtaText || ''}
                        onChange={(e) => update({ heroTopCtaText: e.target.value })}
                        placeholder="Ex: Agendar"
                      />
                    </FormLabel>
                  </div>
                  <div className="w-full">
                    <FormLabel label="Texto do botão (Hero)" hint="Botão principal do topo da página.">
                      <input
                        className={InputStyle}
                        value={config.heroPrimaryCtaText || ''}
                        onChange={(e) => update({ heroPrimaryCtaText: e.target.value })}
                        placeholder="Ex: Agendar Agora"
                      />
                    </FormLabel>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Sobre */}
              <SectionCard title="Sobre" icon={Type} description={`Conteúdo da seção '${T.theBusiness}'.`}>
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="pr-4">
                      <div className="text-sm font-bold text-slate-900">Mostrar seção Sobre</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Ative/desative a seção no site público.</div>
                    </div>
                    <Toggle
                      checked={Boolean(config.about?.enabled)}
                      onChange={(v) => updateAbout({ enabled: v })}
                      disabled={loading || saving}
                    />
                  </div>

                  <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                    <div className="w-full">
                      <FormLabel label="Título">
                        <input
                          className={InputStyle}
                          value={config.about?.title || ''}
                          onChange={(e) => updateAbout({ title: e.target.value })}
                          placeholder={`Ex: ${T.theBusiness}`}
                        />
                      </FormLabel>
                    </div>
                    <div className="w-full">
                      <FormLabel label="Descrição" hint="Pode ser usado como texto principal da seção.">
                        <textarea
                          className={TextareaStyle}
                          value={config.about?.description || ''}
                          onChange={(e) => updateAbout({ description: e.target.value })}
                          placeholder="Ex: Beleza, bem-estar e um atendimento feito para você..."
                        />
                      </FormLabel>
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 bg-white w-full">
                    <div className="flex items-center justify-between mb-3 sm:mb-4">
                      <div>
                        <div className="text-sm font-bold text-slate-900">Destaques (3 cards)</div>
                        <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Edite os textos dos cards da seção Sobre.</div>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:gap-4 w-full">
                      {[0, 1, 2].map((idx) => {
                        const h = config.about?.highlights?.[idx];
                        return (
                          <div key={idx} className="flex flex-col sm:grid sm:grid-cols-12 gap-3 p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-100 w-full">
                            <div className="flex items-center justify-between sm:col-span-1 sm:justify-end sm:items-start order-1 sm:order-none">
                              <span className="sm:hidden text-xs font-bold text-slate-500">Card {idx + 1}</span>
                              <Toggle
                                checked={Boolean(h?.enabled ?? true)}
                                onChange={(v) => updateAboutHighlight(idx, { enabled: v })}
                                disabled={loading || saving}
                              />
                            </div>
                            <div className="sm:col-span-5 order-2 sm:order-none w-full">
                              <input
                                className={InputStyle}
                                value={h?.title || ''}
                                onChange={(e) => updateAboutHighlight(idx, { title: e.target.value })}
                                placeholder={`Título do card ${idx + 1}`}
                              />
                            </div>
                            <div className="sm:col-span-6 order-3 sm:order-none w-full">
                              <input
                                className={InputStyle}
                                value={h?.description || ''}
                                onChange={(e) => updateAboutHighlight(idx, { description: e.target.value })}
                                placeholder={`Descrição do card ${idx + 1}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Galeria */}
              <SectionCard title="Galeria" icon={ImagePlus} description="Fotos que aparecem na seção Galeria do site.">
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="pr-4">
                      <div className="text-sm font-bold text-slate-900">Mostrar galeria</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Ative/desative a seção de fotos.</div>
                    </div>
                    <Toggle
                      checked={Boolean(config.gallery?.enabled)}
                      onChange={(v) => updateGallery({ enabled: v })}
                      disabled={loading || saving}
                    />
                  </div>

                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 bg-white w-full">
                    <div className="mb-3 sm:mb-4">
                      <div className="text-sm font-bold text-slate-900">Fotos (5 slots)</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">
                        O site usa 5 imagens nessa ordem. Faça upload para substituir o slot.
                      </div>
                    </div>

                    <div className="grid gap-3 w-full">
                      {[0, 1, 2, 3, 4].map((idx) => {
                        const img = coerceFiveGalleryImages(config.gallery?.images)[idx];
                        const slotLabel = idx === 0 ? 'Imagem 1 (destaque)' : `Imagem ${idx + 1}`;
                        return (
                          <div key={`gallery-slot-${idx}`} className="flex flex-col sm:grid sm:grid-cols-12 gap-3 items-start sm:items-center p-3 sm:p-4 rounded-xl bg-slate-50 border border-slate-100 w-full">
                            <div className="flex items-center justify-between w-full sm:w-auto sm:col-span-3 sm:block">
                              <div className="text-xs font-black text-slate-900">{slotLabel}</div>
                              <div className="sm:hidden">
                                <Toggle
                                  checked={Boolean(img.enabled ?? true)}
                                  onChange={(v) => {
                                    const next = coerceFiveGalleryImages(config.gallery?.images);
                                    next[idx] = { ...next[idx], enabled: v };
                                    setGalleryImages(next);
                                  }}
                                  disabled={loading || saving}
                                />
                              </div>
                            </div>

                            <div className="hidden sm:flex md:col-span-1 items-center justify-end">
                              <Toggle
                                checked={Boolean(img.enabled ?? true)}
                                onChange={(v) => {
                                  const next = coerceFiveGalleryImages(config.gallery?.images);
                                  next[idx] = { ...next[idx], enabled: v };
                                  setGalleryImages(next);
                                }}
                                disabled={loading || saving}
                              />
                            </div>

                            <div className="flex flex-col sm:flex-row gap-3 w-full sm:col-span-8 items-center">
                               <div className="h-20 sm:h-12 w-full sm:w-16 flex-shrink-0 rounded-lg border border-slate-200 bg-white overflow-hidden">
                                 <img src={img.url} alt={img.alt || ''} className="h-full w-full object-cover" />
                               </div>

                               <div className="flex flex-col gap-2 w-full flex-1">
                                  <input
                                    className={`${InputStyle} text-xs min-h-[36px] sm:min-h-[36px] py-1.5`}
                                    value={img.url}
                                    onChange={(e) => {
                                      const next = coerceFiveGalleryImages(config.gallery?.images);
                                      next[idx] = { ...next[idx], url: e.target.value };
                                      setGalleryImages(next);
                                    }}
                                    placeholder="URL da imagem"
                                  />
                                  <input
                                    className={`${InputStyle} text-xs min-h-[36px] sm:min-h-[36px] py-1.5`}
                                    value={img.alt || ''}
                                    onChange={(e) => {
                                      const next = coerceFiveGalleryImages(config.gallery?.images);
                                      next[idx] = { ...next[idx], alt: e.target.value };
                                      setGalleryImages(next);
                                    }}
                                    placeholder="Texto Alt (opcional)"
                                  />
                               </div>
                            </div>

                            <div className="w-full sm:col-span-12 flex justify-end mt-1 sm:mt-0">
                              <label className="inline-flex items-center justify-center gap-2 w-full sm:w-auto rounded-xl sm:rounded-lg bg-indigo-600 px-4 min-h-[40px] sm:min-h-[32px] text-xs font-bold text-white shadow-sm cursor-pointer hover:bg-indigo-700 active:scale-95 transition-all">
                                <UploadCloud size={16} /> Substituir
                                <input
                                  type="file"
                                  className="hidden"
                                  accept="image/*"
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0];
                                    e.currentTarget.value = '';
                                    if (!file) return;
                                    const url = await uploadMedia(file);
                                    if (!url) return;
                                    const next = coerceFiveGalleryImages(config.gallery?.images);
                                    next[idx] = { ...next[idx], url, enabled: true };
                                    setGalleryImages(next);
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Como Chegar */}
              <SectionCard title="Como Chegar" icon={MapPin} description="Endereço, horários e mapa exibidos no final do site.">
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="pr-4">
                      <div className="text-sm font-bold text-slate-900">Mostrar Como chegar</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Ative/desative a seção de localização.</div>
                    </div>
                    <Toggle
                      checked={Boolean(config.location?.enabled)}
                      onChange={(v) => updateLocation({ enabled: v })}
                      disabled={loading || saving}
                    />
                  </div>

                  <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                    <div className="w-full">
                      <FormLabel label="Título">
                        <input
                          className={InputStyle}
                          value={config.location?.title || ''}
                          onChange={(e) => updateLocation({ title: e.target.value })}
                          placeholder="Ex: Localização Privilegiada"
                        />
                      </FormLabel>
                    </div>
                    <div className="w-full">
                      <FormLabel label="Descrição">
                        <textarea
                          className={TextareaStyle}
                          value={config.location?.description || ''}
                          onChange={(e) => updateLocation({ description: e.target.value })}
                          placeholder="Ex: Ambiente climatizado, estacionamento fácil..."
                        />
                      </FormLabel>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                    <div className="w-full">
                      <FormLabel label="Endereço (quebra de linha com Enter)">
                        <textarea
                          className={TextareaStyle}
                          value={config.location?.addressText || ''}
                          onChange={(e) => updateLocation({ addressText: e.target.value })}
                          placeholder="Rua/Av, número - bairro\nCidade - Estado"
                        />
                      </FormLabel>
                    </div>
                    <div className="w-full">
                      <FormLabel label="Horários (quebra de linha com Enter)">
                        <textarea
                          className={TextareaStyle}
                          value={config.location?.hoursText || ''}
                          onChange={(e) => updateLocation({ hoursText: e.target.value })}
                          placeholder="Segunda a Sábado: 09:00 às 20:00\nDomingo: Fechado"
                        />
                      </FormLabel>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                    <div className="w-full">
                      <FormLabel label="Link do Google Maps" hint="Usado para abrir o mapa ao clicar.">
                        <input
                          className={InputStyle}
                          value={config.location?.mapsUrl || ''}
                          onChange={(e) => updateLocation({ mapsUrl: e.target.value })}
                          placeholder="https://maps.google.com/?q=..."
                        />
                      </FormLabel>
                    </div>
                    <div className="w-full">
                      <FormLabel label="URL de embed (opcional)" hint="Se informado, pode ser usado para iframe futuramente.">
                        <input
                          className={InputStyle}
                          value={config.location?.mapEmbedUrl || ''}
                          onChange={(e) => updateLocation({ mapEmbedUrl: e.target.value })}
                          placeholder="https://www.google.com/maps/embed?..."
                        />
                      </FormLabel>
                    </div>
                  </div>

                  <div className="w-full">
                    <FormLabel label="Imagem do mapa (opcional)" hint="Se não usar embed, exibimos uma imagem.">
                      <div className="flex flex-col sm:grid sm:grid-cols-12 gap-3 w-full">
                        <div className="sm:col-span-8 w-full">
                          <input
                            className={InputStyle}
                            value={config.location?.mapImageUrl || ''}
                            onChange={(e) => updateLocation({ mapImageUrl: e.target.value })}
                            placeholder="URL da imagem do mapa"
                          />
                        </div>
                        <div className="sm:col-span-4 w-full">
                          <label className="relative group cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-white p-3 hover:border-indigo-400 hover:bg-indigo-50 transition-all flex items-center justify-center min-h-[44px]">
                            <input
                              type="file"
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                              accept="image/*"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.currentTarget.value = '';
                                if (!file) return;
                                const url = await uploadMedia(file);
                                if (!url) return;
                                updateLocation({ mapImageUrl: url });
                              }}
                            />
                            <div className="flex items-center justify-center gap-2">
                              <UploadCloud className="text-slate-400 group-hover:text-indigo-500 transition-colors" size={18} />
                              <span className="text-xs font-bold text-slate-600 group-hover:text-indigo-700">Subir imagem</span>
                            </div>
                          </label>
                        </div>
                      </div>
                    </FormLabel>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: WhatsApp */}
              <SectionCard title="WhatsApp" icon={Phone} description="Botão flutuante de WhatsApp no site público.">
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="pr-4">
                      <div className="text-sm font-bold text-slate-900">Ativar botão de WhatsApp</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Exibe um botão fixo no canto inferior direito.</div>
                    </div>
                    <Toggle
                      checked={Boolean(config.whatsapp?.enabled)}
                      onChange={(v) => updateWhatsApp({ enabled: v })}
                      disabled={loading || saving}
                    />
                  </div>

                  <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                    <div className="w-full">
                      <FormLabel label="Número" hint="Pode ser com DDI (ex: 5585...) ou só DDD+Número (ex: 8599...).">
                        <input
                          className={InputStyle}
                          value={config.whatsapp?.phone || ''}
                          onChange={(e) => updateWhatsApp({ phone: e.target.value })}
                          placeholder="Ex: 5585999999999"
                          inputMode="tel"
                        />
                      </FormLabel>
                    </div>
                    <div className="w-full">
                      <FormLabel label="Mensagem padrão" hint="Opcional. Será enviada como texto inicial.">
                        <input
                          className={InputStyle}
                          value={config.whatsapp?.message || ''}
                          onChange={(e) => updateWhatsApp({ message: e.target.value })}
                          placeholder="Ex: Olá! Vim pelo site..."
                        />
                      </FormLabel>
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Redes Sociais */}
              <SectionCard title="Redes Sociais" icon={Globe} description="Escolha quais redes aparecem no rodapé e informe os links.">
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className="flex items-center justify-between p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 w-full">
                    <div className="pr-4">
                      <div className="text-sm font-bold text-slate-900">Mostrar bloco de redes</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Ative/desative o bloco inteiro no rodapé.</div>
                    </div>
                    <Toggle
                      checked={Boolean(config.socials?.enabled ?? true)}
                      onChange={(v) => updateSocials({ enabled: v })}
                      disabled={loading || saving}
                    />
                  </div>

                  <div className="grid gap-3 w-full">
                    {(
                      [
                        { key: 'instagram' as const, label: 'Instagram', Icon: Instagram },
                        { key: 'facebook' as const, label: 'Facebook', Icon: Facebook },
                        { key: 'youtube' as const, label: 'YouTube', Icon: Youtube },
                        { key: 'tiktok' as const, label: 'TikTok', Icon: Music2 },
                      ]
                    ).map(({ key, label, Icon }) => {
                      const link = (config.socials as any)?.[key] || { enabled: false, url: '' };
                      return (
                        <div key={key} className="flex flex-col sm:grid sm:grid-cols-12 gap-3 items-start sm:items-center p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 bg-white w-full">
                          <div className="flex items-center justify-between w-full sm:w-auto sm:col-span-4">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-slate-700">
                                <Icon size={18} />
                              </div>
                              <div className="text-sm font-bold text-slate-900">{label}</div>
                            </div>
                            <div className="sm:hidden">
                              <Toggle
                                checked={Boolean(link?.enabled)}
                                onChange={(v) => updateSocialLink(key, { enabled: v })}
                                disabled={loading || saving}
                              />
                            </div>
                          </div>
                          
                          <div className="hidden sm:flex sm:col-span-1 justify-end">
                            <Toggle
                              checked={Boolean(link?.enabled)}
                              onChange={(v) => updateSocialLink(key, { enabled: v })}
                              disabled={loading || saving}
                            />
                          </div>

                          <div className="w-full sm:col-span-7 mt-1 sm:mt-0">
                            <input
                              className={InputStyle}
                              value={link?.url || ''}
                              onChange={(e) => updateSocialLink(key, { url: e.target.value })}
                              placeholder={`Link do ${label} (https://...)`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Cores Personalizadas */}
              <SectionCard title="Paleta de Cores" icon={Palette} description="Personalize os tons principais do seu ambiente.">
                <div className="grid gap-4 sm:gap-6 md:grid-cols-2 w-full">
                  <div className="p-3 sm:p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between w-full">
                    <div className="space-y-1">
                      <span className="text-sm font-bold text-slate-700">Cor Primária</span>
                      <p className="text-[10px] text-slate-400 uppercase">Botões e destaques</p>
                    </div>
                    <div className="relative overflow-hidden rounded-lg border border-slate-200 w-12 h-10 flex-shrink-0">
                      <input
                        type="color"
                        className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                        value={config.primaryColor || '#4f46e5'}
                        onChange={(e) => update({ primaryColor: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between w-full">
                    <div className="space-y-1">
                      <span className="text-sm font-bold text-slate-700">Fundo da Página</span>
                      <p className="text-[10px] text-slate-400 uppercase">Background geral</p>
                    </div>
                    <div className="relative overflow-hidden rounded-lg border border-slate-200 w-12 h-10 flex-shrink-0">
                      <input
                        type="color"
                        className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                        value={config.backgroundColor || '#f8fafc'}
                        onChange={(e) => update({ backgroundColor: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </SectionCard>

              {/* Seção: Pagamentos */}
              <SectionCard title="Pagamentos Online" icon={CreditCard} description="Configure como deseja receber os pagamentos de agendamento.">
                <div className="space-y-4 sm:space-y-6 w-full">
                  <div className={`p-4 rounded-xl sm:rounded-2xl flex items-center justify-between transition-all w-full ${
                    config.payments?.enabled ? 'bg-indigo-600 text-white shadow-lg' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <div className="flex items-center gap-3">
                      <CreditCard size={20} className="flex-shrink-0" />
                      <span className="font-bold text-sm sm:text-base">Habilitar checkout no site</span>
                    </div>
                    <div className="relative flex items-center min-h-[44px] sm:min-h-0">
                      <input
                        type="checkbox"
                        checked={config.payments?.enabled || false}
                        onChange={(e) => updatePayments({ enabled: e.target.checked })}
                        className="h-6 w-6 sm:h-5 sm:w-5 rounded-md border-transparent focus:ring-0 focus:ring-offset-0 accent-white cursor-pointer"
                      />
                    </div>
                  </div>

                  {config.payments?.enabled && (
                    <div className="grid gap-4 sm:gap-6 animate-in fade-in slide-in-from-top-4 duration-500 w-full">
                      <div className="grid gap-4 md:grid-cols-2 w-full">
                        <div className="p-4 border border-slate-200 rounded-xl space-y-3 w-full bg-white">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Modelos de Cobrança</span>
                          <div className="space-y-2">
                            <label className="flex items-center gap-3 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-50 p-2 sm:p-1 rounded-lg transition-colors min-h-[44px] sm:min-h-0">
                              <input
                                type="checkbox"
                                checked={config.payments?.allowDeposit ?? true}
                                onChange={(e) => updatePayments({ allowDeposit: e.target.checked })}
                                className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 flex-shrink-0"
                              />
                              Aceitar sinal (reserva)
                            </label>
                            <label className="flex items-center gap-3 text-sm font-medium text-slate-700 cursor-pointer hover:bg-slate-50 p-2 sm:p-1 rounded-lg transition-colors min-h-[44px] sm:min-h-0">
                              <input
                                type="checkbox"
                                checked={config.payments?.allowFull ?? true}
                                onChange={(e) => updatePayments({ allowFull: e.target.checked })}
                                className="h-5 w-5 sm:h-4 sm:w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 flex-shrink-0"
                              />
                              Aceitar pagamento integral
                            </label>
                          </div>
                        </div>

                        <div className="p-4 border border-slate-200 rounded-xl space-y-3 w-full bg-white">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Meios de Pagamento</span>
                          <div className="grid grid-cols-2 gap-2 w-full">
                            {[
                              { id: 'acceptPix', label: 'PIX', icon: '⚡' },
                              { id: 'acceptLink', label: 'Link', icon: '🔗' },
                              { id: 'acceptCard', label: 'Cartão', icon: '💳' },
                              { id: 'acceptCash', label: 'Dinheiro', icon: '💵' },
                            ].map((method) => (
                              <label key={method.id} className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100 hover:border-indigo-200 cursor-pointer transition-all min-h-[44px] sm:min-h-0 w-full">
                                <input
                                  type="checkbox"
                                  checked={(config.payments as any)?.[method.id] ?? false}
                                  onChange={(e) => updatePayments({ [method.id]: e.target.checked })}
                                  className="h-4 w-4 sm:h-3 sm:w-3 rounded text-indigo-600 flex-shrink-0"
                                />
                                <span className="truncate">{method.icon} {method.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-3 p-3 sm:p-4 bg-amber-50 rounded-xl border border-amber-100 w-full">
                        <AlertCircle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-[11px] sm:text-xs text-amber-700 leading-relaxed">
                          <strong>Importante:</strong> Certifique-se de que suas chaves de API e gateways de pagamento estão configurados no menu "Integrações" para processar as transações corretamente.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </SectionCard>
            </div>

            {/* Coluna de Preview (Sticky em desktop) */}
            <div className="xl:col-span-4 w-full">
              <aside className="xl:sticky xl:top-28 space-y-6 w-full">
                <div className="flex items-center justify-between px-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Layout size={16} className="text-indigo-500" />
                    Preview
                  </h3>
                  <div className="flex gap-1">
                    <div className="w-2 h-2 rounded-full bg-red-400" />
                    <div className="w-2 h-2 rounded-full bg-amber-400" />
                    <div className="w-2 h-2 rounded-full bg-green-400" />
                  </div>
                </div>

                <div
                  className="rounded-[32px] sm:rounded-[40px] border-[6px] sm:border-[8px] border-slate-900 bg-white shadow-2xl overflow-hidden min-h-[500px] sm:min-h-[600px] max-w-[360px] mx-auto xl:max-w-none flex flex-col transition-all duration-500 ease-in-out w-full relative"
                  style={{
                    backgroundColor: config.backgroundColor || '#f8fafc',
                  }}
                >
                  {/* Speaker Notch */}
                  <div className="absolute top-0 inset-x-0 h-6 flex justify-center z-50">
                     <div className="w-24 h-5 bg-slate-900 rounded-b-2xl"></div>
                  </div>

                  {/* Header Mockup */}
                  <div 
                    className="relative h-40 sm:h-48 w-full bg-indigo-600 flex items-center justify-center overflow-hidden transition-all duration-700 pt-6"
                    style={{
                      backgroundImage: config.backgroundImage ? `url(${config.backgroundImage})` : 'none',
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  >
                    {!config.backgroundImage && <div className="absolute inset-0 bg-indigo-600 opacity-90" />}
                    <div className="relative z-10 text-center p-4">
                       {config.logoUrl ? (
                        <img src={config.logoUrl} alt="Logo Preview" className="h-12 w-12 sm:h-14 sm:w-14 mx-auto rounded-2xl object-cover bg-white p-1 shadow-xl mb-2 sm:mb-3" />
                      ) : (
                        <div className="h-12 w-12 sm:h-14 sm:w-14 mx-auto rounded-2xl bg-white shadow-xl mb-2 sm:mb-3 flex items-center justify-center text-indigo-600 font-black text-xl">
                          {config.brandName?.charAt(0) || 'L'}
                        </div>
                      )}
                      <h4 className="text-white font-bold text-xs sm:text-sm drop-shadow-md px-4 truncate max-w-[200px]">{config.brandName || 'Sua Marca'}</h4>
                    </div>
                  </div>

                  {/* Body Mockup */}
                  <div className="flex-1 p-4 sm:p-6 -mt-6 sm:-mt-8 relative z-20">
                    <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 sm:p-5 shadow-xl border border-white space-y-3 sm:space-y-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center rounded-full bg-slate-100 px-2 sm:px-3 py-0.5 sm:py-1 text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-slate-600 truncate max-w-full">
                          {config.heroBadge || 'Badge'}
                        </div>
                        <h5 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight line-clamp-2">
                          {config.heroTitle || 'Agende seu horário'}
                        </h5>
                        <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium leading-relaxed line-clamp-2">
                          {config.heroSubtitle || `Selecione o melhor dia e ${T.professionalLower} para você.`}
                        </p>
                      </div>

                      <div className="space-y-2 py-2 sm:py-4">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="h-8 sm:h-10 w-full bg-slate-100 rounded-xl flex items-center px-3 sm:px-4 justify-between">
                            <div className="w-16 sm:w-24 h-2 bg-slate-200 rounded-full" />
                            <div className="w-6 sm:w-8 h-2 bg-slate-200 rounded-full" />
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        className="w-full rounded-xl py-2.5 sm:py-3 text-[10px] sm:text-xs font-black text-white shadow-lg shadow-indigo-100 transition-all uppercase tracking-widest truncate px-2"
                        style={{ backgroundColor: config.primaryColor || '#4f46e5' }}
                      >
                        {config.heroPrimaryCtaText || 'Agendar agora'}
                      </button>
                    </div>

                    {/* Footer Info Mockup */}
                    <div className="mt-4 sm:mt-6 space-y-2 sm:space-y-3 px-2">
                       <div className="flex items-center gap-2">
                          <CheckCircle2 size={12} className="text-emerald-500 sm:w-[14px] sm:h-[14px]" />
                          <span className="text-[9px] sm:text-[10px] font-bold text-slate-600 uppercase tracking-tight truncate">Slots disponíveis hoje</span>
                       </div>
                       {config.payments?.enabled && (
                         <div className="flex items-center gap-2">
                            <CreditCard size={12} className="text-indigo-500 sm:w-[14px] sm:h-[14px]" />
                            <span className="text-[9px] sm:text-[10px] font-bold text-slate-600 uppercase tracking-tight truncate">Checkout seguro ativo</span>
                         </div>
                       )}
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 bg-slate-900 text-center flex-shrink-0">
                    <div className="w-12 h-1 bg-slate-800 mx-auto rounded-full" />
                  </div>
                </div>

                <div className="p-3 sm:p-4 rounded-xl bg-indigo-50 border border-indigo-100 flex items-start sm:items-center gap-3 w-full">
                  <Globe size={18} className="text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
                  <p className="text-[10px] sm:text-[11px] font-semibold text-indigo-700 leading-tight">
                    Dica: Use imagens de alta resolução para o fundo para garantir nitidez em telas Retina.
                  </p>
                </div>
              </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AgendaSitePage;