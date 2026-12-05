import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Palette, Save, Upload, Monitor, Layout as LayoutIcon, CloudUpload, Sparkles, Smartphone, CheckCircle2, Info } from 'lucide-react';
import { toast } from 'sonner';

import { totemConfigAPI } from '@/agenda/api/companyApi';
import { CartorioPreviewLayout } from '@/shared/totem-previews/CartorioPreview';
import { ColorControl, InputLabel, normalizeMediaUrlToSave } from './AgendaAppearanceTab.shared';

// --- Componente Principal ---

export function AgendaAppearanceTab({ totem }: { totem: any }) {
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const fileInputBgRef = useRef<HTMLInputElement | null>(null);
  const fileInputLogoRef = useRef<HTMLInputElement | null>(null);
  const previewHostRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(1);

  const initial = useMemo(() => {
    const pd = (totem?.config?.settings as any)?.pageDefaults || {};
    return {
      backgroundColor: String(pd.backgroundColor || '#005da9'),
      backgroundImage: String(pd.backgroundImage || ''),
      logoUrl: String(pd.logoUrl || ''),
    };
  }, [totem]);

  const [pageDefaults, setPageDefaults] = useState(initial);

  const initialAgendaLayout = useMemo(() => {
    const agenda = (totem?.config?.settings as any)?.agenda || {};
    return String(agenda.homeLayout || agenda.layout || '').trim() || 'default';
  }, [totem]);

  const [agendaHomeLayout, setAgendaHomeLayout] = useState<string>(initialAgendaLayout);

  useEffect(() => {
    setPageDefaults(initial);
    setAgendaHomeLayout(initialAgendaLayout);
    setHasChanges(false);
  }, [initial, initialAgendaLayout]);

  const update = (key: keyof typeof pageDefaults, value: string) => {
    setPageDefaults((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const updateAgendaLayout = (value: string) => {
    setAgendaHomeLayout(value);
    setHasChanges(true);
  };

  // Ajuste de escala do Previewer
  useLayoutEffect(() => {
    const el = previewHostRef.current;
    if (!el) return;
    const BASE_W = 1080;
    const BASE_H = 1920;
    const updateScale = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const next = Math.min(width / BASE_W, height / BASE_H);
      setPreviewScale(next);
    };
    updateScale();
    const ro = new ResizeObserver(() => updateScale());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const companyId = String(totem?.company_id || totem?.companyId || '').trim();

  const handleUpload = async (kind: 'backgroundImage' | 'logoUrl', file: File) => {
    if (!totem?.id || !companyId) return;
    try {
      const loadingToast = toast.loading(`Enviando ${kind === 'logoUrl' ? 'logomarca' : 'fundo'}...`);
      const uploadResult = await totemConfigAPI.uploadMedia(companyId, totem.id, file);
      const url = (uploadResult as any)?.url;
      if ((uploadResult as any)?.success && url) {
        update(kind, url);
        toast.success('Mídia atualizada!', { id: loadingToast });
      } else {
        throw new Error('Falha no upload');
      }
    } catch (err: any) {
      toast.error('Erro ao processar arquivo');
    }
  };

  const handleSave = async () => {
    if (!totem?.id) return;
    setIsSaving(true);
    try {
      const existingSettings = ((totem?.config?.settings as any) || {}) as any;
      const existingAgenda = (existingSettings?.agenda || {}) as any;

      await totemConfigAPI.updateConfig(totem.id, {
        settings: {
          ...existingSettings,
          pageDefaults: {
            backgroundColor: String(pageDefaults.backgroundColor || '#005da9'),
            backgroundImage: normalizeMediaUrlToSave(pageDefaults.backgroundImage),
            logoUrl: normalizeMediaUrlToSave(pageDefaults.logoUrl),
          },
          agenda: {
            ...existingAgenda,
            homeLayout: agendaHomeLayout === 'default' ? '' : agendaHomeLayout,
          },
        },
      });
      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      setHasChanges(false);
      toast.success('Alterações salvas com sucesso!');
    } catch (err) {
      toast.error('Não foi possível salvar as alterações');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      {/* --- Header / Save Action Bar --- */}
      <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200/60 px-6 py-4 mb-8">
        <div className="flex items-center justify-between gap-4 max-w-7xl mx-auto w-full">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2.5 rounded-xl transition-all duration-500 ${hasChanges ? 'bg-amber-50 text-amber-600 animate-pulse' : 'bg-emerald-50 text-emerald-600'}`}>
              {hasChanges ? <Sparkles size={20} /> : <CheckCircle2 size={20} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">Design e Experiência</h2>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                {hasChanges ? 'Alterações não publicadas' : 'Ambiente em conformidade'}
              </p>
            </div>
          </div>

          <button
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="flex items-center gap-2 px-6 h-11 bg-slate-900 text-white rounded-xl hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-300 font-bold text-sm shadow-lg shadow-slate-200 active:scale-95 whitespace-nowrap"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save size={18} />}
            <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 px-6 pb-12 max-w-7xl mx-auto w-full">
        {/* --- Lado Esquerdo: Configurações --- */}
        <div className="xl:col-span-7 space-y-8">
          
          {/* Card: Identidade e Ambiente */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Palette size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Cores e Branding</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <InputLabel>Cor Principal de Fundo</InputLabel>
                <ColorControl value={pageDefaults.backgroundColor} onChange={(v) => update('backgroundColor', v)} />
              </div>

              <div className="space-y-4">
                <InputLabel>Logotipo do Atendimento</InputLabel>
                <div className="flex gap-2">
                  <input
                    value={pageDefaults.logoUrl}
                    onChange={(e) => update('logoUrl', e.target.value)}
                    placeholder="URL ou upload..."
                    className="h-12 flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputLogoRef.current?.click()}
                    className="h-12 w-12 flex items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-600 hover:bg-indigo-50 transition-all active:scale-90"
                  >
                    <Upload size={18} />
                  </button>
                  <input
                    ref={fileInputLogoRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUpload('logoUrl', file);
                      if (e.currentTarget) e.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="md:col-span-2 space-y-4">
                <InputLabel>Papel de Parede (Full HD 9:16)</InputLabel>
                <div className="flex gap-2">
                  <input
                    value={pageDefaults.backgroundImage}
                    onChange={(e) => update('backgroundImage', e.target.value)}
                    placeholder="Cole o link da imagem aqui..."
                    className="h-12 flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputBgRef.current?.click()}
                    className="h-12 px-5 flex items-center justify-center gap-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold text-xs hover:border-indigo-600 hover:text-indigo-600 transition-all shadow-sm active:scale-95"
                  >
                    <CloudUpload size={18} />
                    SUBIR
                  </button>
                  <input
                    ref={fileInputBgRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUpload('backgroundImage', file);
                      if (e.currentTarget) e.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card de Estrutura de Layout */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <LayoutIcon size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Configuração de Layout</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { id: 'default', label: 'Layout Padrão', desc: 'Funcional e direto para recepções.', icon: Monitor },
                { id: 'estetica', label: 'Foco Estética', desc: 'Design clean, centralizado e leve.', icon: Sparkles }
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => updateAgendaLayout(opt.id)}
                  className={`flex flex-col items-start p-5 rounded-2xl border-2 transition-all duration-300 text-left relative overflow-hidden group
                    ${agendaHomeLayout === opt.id 
                      ? 'border-indigo-600 bg-indigo-50/40 shadow-sm ring-4 ring-indigo-500/5' 
                      : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}
                >
                  <div className={`mb-3 p-2 rounded-lg transition-colors ${agendaHomeLayout === opt.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400 group-hover:text-slate-600'}`}>
                    <opt.icon size={20} />
                  </div>
                  <span className={`text-sm font-bold block ${agendaHomeLayout === opt.id ? 'text-indigo-900' : 'text-slate-700'}`}>
                    {opt.label}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 mt-1">{opt.desc}</span>
                  
                  {agendaHomeLayout === opt.id && (
                    <div className="absolute top-4 right-4 text-indigo-600">
                      <CheckCircle2 size={20} />
                    </div>
                  )}
                </button>
              ))}
            </div>
            
            <div className="mt-8 flex items-start gap-4 p-4 rounded-2xl bg-indigo-900 text-white shadow-xl relative overflow-hidden">
               <div className="relative z-10 flex gap-4">
                  <div className="p-2 bg-white/10 rounded-lg shrink-0 h-fit">
                    <Info size={16} className="text-indigo-300" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-indigo-100 uppercase tracking-tighter">Observação Importante</p>
                    <p className="text-[11px] text-indigo-200/80 leading-relaxed font-medium">
                      O modelo "Estética" centraliza os elementos e exibe uma logo maior, ideal para ambientes que prezam pelo minimalismo visual.
                    </p>
                  </div>
               </div>
               <LayoutIcon size={80} className="absolute -right-4 -bottom-4 opacity-10 rotate-12" />
            </div>
          </div>
        </div>

        {/* --- Lado Direito: Live Preview --- */}
        <div className="xl:col-span-5 relative">
          <div className="sticky top-32 space-y-6">
            <div className="flex items-center justify-between px-2">
               <div className="flex items-center gap-2">
                  <Monitor className="text-slate-400" size={18} />
                  <span className="text-sm font-bold text-slate-700">Preview do Totem</span>
               </div>
               <div className="flex items-center gap-1.5 bg-emerald-50 px-2 py-1 rounded-full border border-emerald-100">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  <span className="text-[9px] font-black text-emerald-700 uppercase tracking-tighter">Ao Vivo</span>
               </div>
            </div>

            <div className="bg-slate-900 rounded-[48px] p-6 shadow-2xl border-[12px] border-slate-800 relative overflow-hidden group">
              {/* Smartphone Notch Mockup */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-7 bg-slate-800 rounded-b-3xl z-40" />
              
              <div className="aspect-[9/16] w-full rounded-[32px] overflow-hidden bg-white relative">
                <div className="w-full h-full" ref={previewHostRef}>
                  <div
                    className="origin-top-left"
                    style={{
                      width: 1080,
                      height: 1920,
                      transform: `scale(${previewScale})`,
                    }}
                  >
                    <CartorioPreviewLayout
                      title="Bem-vindo"
                      subtitle="Selecione uma opção para iniciar"
                      backgroundColor={pageDefaults.backgroundColor}
                      backgroundImage={pageDefaults.backgroundImage}
                      logoUrl={pageDefaults.logoUrl}
                    >
                      {/* Simulação de botões de layout */}
                      <div className={`flex flex-col gap-6 px-12 mt-12 w-full ${agendaHomeLayout === 'estetica' ? 'items-center text-center' : 'items-stretch'}`}>
                         <div className="h-20 bg-white/20 backdrop-blur-md border border-white/20 rounded-3xl shadow-xl flex items-center px-8">
                            <div className="w-12 h-12 rounded-xl bg-white/20 mr-4" />
                            <div className="h-4 w-40 bg-white/40 rounded" />
                         </div>
                         <div className="h-20 bg-white/20 backdrop-blur-md border border-white/20 rounded-3xl shadow-xl flex items-center px-8">
                            <div className="w-12 h-12 rounded-xl bg-white/20 mr-4" />
                            <div className="h-4 w-40 bg-white/40 rounded" />
                         </div>
                      </div>
                    </CartorioPreviewLayout>
                  </div>
                </div>
              </div>
            </div>
            
            <p className="text-center text-[10px] font-bold text-slate-400 flex items-center justify-center gap-2">
              <Smartphone size={14} /> Simulação de interface 1080x1920px
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}