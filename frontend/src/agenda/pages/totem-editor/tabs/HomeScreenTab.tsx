import React, { useLayoutEffect, useRef, useState, useEffect } from 'react';
import { 
  Upload, 
  Palette, 
  Type, 
  Image as ImageIcon, 
  Monitor, 
  Save, 
  Loader2, 
  Trash2, 
  MousePointer2, 
  Smartphone,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import { totemConfigAPI } from '@/agenda/api/companyApi';
import { CartorioPreviewLayout } from '@/shared/totem-previews/CartorioPreview';
import { toast } from 'sonner';
import { appLogger } from '@/utils/logger';
import { InputLabel, InputWrapper } from './HomeScreenTab.inputWrapper';
import { ColorControl, PLACEHOLDER_WELCOME, normalizeMediaUrlToSave, pickColorWithDefaults } from './HomeScreenTab.shared';

export function HomeScreenTab({ totem }: { totem: any }) {
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const previewHostRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(1);
  const [config, setConfig] = useState({
    churchName: totem?.name || 'Unidade Exemplo',
    logoUrl: '',
    backgroundImage: '',
    backgroundColor: '#0f172a',
    primaryColor: '#4F46E5',
    secondaryColor: '#764ba2',
    textColor: '#ffffff',
    headline: 'Bem-vindo!',
    subtitle: 'Toque para começar',
    cta: 'INICIAR',
    helperText: '',
  });

  useEffect(() => {
    if (totem?.config?.settings?.welcomeScreen) {
      const ws = totem.config.settings.welcomeScreen;
      setConfig({
        churchName: ws.churchName || totem.name || 'Unidade Exemplo',
        logoUrl: ws.logoUrl || '',
        backgroundImage: ws.backgroundImage || '',
        backgroundColor: ws.backgroundColor || '#0f172a',
        primaryColor: ws.primaryColor || '#4F46E5',
        secondaryColor: ws.secondaryColor || '#764ba2',
        textColor: ws.textColor || '#ffffff',
        headline: ws.headline || 'Bem-vindo!',
        subtitle: ws.subtitle || 'Toque para começar',
        cta: ws.cta || 'INICIAR',
        helperText: ws.helperText || '',
      });
    }
  }, [totem]);

  const pageDefaults = totem?.config?.settings?.pageDefaults || {};

  const previewBrand = React.useMemo(() => {
    const logoUrl = String(config.logoUrl || '').trim() || String(pageDefaults.logoUrl || '').trim();
    const backgroundImage = String(config.backgroundImage || '').trim() || String(pageDefaults.backgroundImage || '').trim();

    const primaryColor = pickColorWithDefaults(
      config.primaryColor,
      PLACEHOLDER_WELCOME.primaryColor,
      String(pageDefaults.primaryColor || '#005da9'),
    );
    const secondaryColor = pickColorWithDefaults(
      config.secondaryColor,
      PLACEHOLDER_WELCOME.secondaryColor,
      String(pageDefaults.secondaryColor || '#009b72'),
    );
    const backgroundColor = pickColorWithDefaults(
      config.backgroundColor,
      PLACEHOLDER_WELCOME.backgroundColor,
      String(pageDefaults.backgroundColor || '#f8fafc'),
    );

    return { logoUrl, backgroundImage, primaryColor, secondaryColor, backgroundColor };
  }, [config, pageDefaults]);

  const updateConfig = (key: string, value: string) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  useLayoutEffect(() => {
    const el = previewHostRef.current;
    if (!el) return;
    const BASE_W = 1080;
    const BASE_H = 1920;
    const update = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const next = Math.min(width / BASE_W, height / BASE_H);
      setPreviewScale(next);
    };
    update();
    const ro = new ResizeObserver(() => update());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleSave = async () => {
    if (!totem?.id) return;
    setIsSaving(true);
    try {
      const configToSave = {
        ...config,
        logoUrl: normalizeMediaUrlToSave(config.logoUrl),
        backgroundImage: normalizeMediaUrlToSave(config.backgroundImage),
      };

      await totemConfigAPI.updateConfig(totem.id, {
        __franchiseId: (totem as any)?.franchiseId,
        settings: {
          welcomeScreen: configToSave,
        },
      });

      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      setHasChanges(false);
      toast.success('Configurações da tela inicial salvas!');
    } catch (error) {
      appLogger.error('Erro ao salvar:', error);
      toast.error('Erro ao salvar configurações');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = (type: 'logo' | 'background') => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,video/*';
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (!file) return;

      const companyId = totem.company_id || totem.companyId;
      if (!totem?.id || !companyId) {
        toast.error('Identificadores do totem não encontrados.');
        return;
      }

      try {
        const loadingToast = toast.loading(`Enviando ${type === 'logo' ? 'logo' : 'imagem de fundo'}...`);
        const uploadResult = await totemConfigAPI.uploadMedia(companyId, totem.id, file);

        if (uploadResult.success && uploadResult.url) {
          updateConfig(type === 'logo' ? 'logoUrl' : 'backgroundImage', uploadResult.url);
          toast.success('Upload concluído!', { id: loadingToast });
        } else {
          throw new Error('Upload falhou');
        }
      } catch (error: any) {
        toast.error(`Erro: ${error.message || 'Falha no servidor'}`);
        updateConfig(type === 'logo' ? 'logoUrl' : 'backgroundImage', '');
      }
    };
    input.click();
  };

  return (
    <div className="flex flex-col h-full bg-transparent">
      {/* Sticky Top Bar - SaaS Style */}
      <div className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-slate-200/60 px-6 py-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl transition-colors duration-500 ${hasChanges ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
              {hasChanges ? <Sparkles size={20} /> : <CheckCircle2 size={20} />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">Configurações da Tela Inicial</h2>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-widest mt-0.5">
                {hasChanges ? 'Alterações pendentes' : 'Tudo atualizado'}
              </p>
            </div>
          </div>
          <button
            onClick={handleSave}
            disabled={!hasChanges || isSaving}
            className="group relative inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold shadow-lg shadow-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-all active:scale-95 whitespace-nowrap"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save size={18} />}
            <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 px-6 pb-12 max-w-7xl mx-auto w-full">
        {/* Editor Column */}
        <div className="xl:col-span-7 space-y-8">
          
          {/* Card: Branding & Mídia */}
          <div className="bg-white rounded-[24px] border border-slate-200/60 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Upload size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Identidade Visual</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <InputLabel>Logotipo</InputLabel>
                <div 
                  onClick={() => handleImageUpload('logo')}
                  className="group relative flex flex-col items-center justify-center h-44 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-white hover:border-indigo-500 transition-all cursor-pointer overflow-hidden shadow-inner"
                >
                  {config.logoUrl ? (
                    <img src={config.logoUrl} alt="Logo" className="max-h-24 max-w-[80%] object-contain drop-shadow-sm transition-transform group-hover:scale-105" />
                  ) : (
                    <div className="text-center p-4">
                      <div className="mx-auto w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center mb-3 text-slate-400 group-hover:text-indigo-600 group-hover:shadow-indigo-100 transition-all">
                        <Upload size={20} />
                      </div>
                      <p className="text-xs font-bold text-slate-600">Subir Logo</p>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-tight">PNG ou SVG</p>
                    </div>
                  )}
                  {config.logoUrl && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); updateConfig('logoUrl', ''); }}
                      className="absolute top-3 right-3 p-1.5 bg-white/90 backdrop-blur border border-slate-100 text-rose-500 rounded-lg opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <InputLabel>Papel de Parede</InputLabel>
                <div 
                  onClick={() => handleImageUpload('background')}
                  className="group relative flex flex-col items-center justify-center h-44 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 hover:bg-white hover:border-indigo-500 transition-all cursor-pointer overflow-hidden shadow-inner"
                >
                  {config.backgroundImage ? (
                    <img src={config.backgroundImage} alt="Background" className="h-full w-full object-cover opacity-80 group-hover:scale-110 transition-transform duration-700" />
                  ) : (
                    <div className="text-center p-4">
                      <div className="mx-auto w-10 h-10 rounded-full bg-white shadow-sm flex items-center justify-center mb-3 text-slate-400 group-hover:text-indigo-600 group-hover:shadow-indigo-100 transition-all">
                        <ImageIcon size={20} />
                      </div>
                      <p className="text-xs font-bold text-slate-600">Imagem de Fundo</p>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-tight">Sugestão: 9:16 (Vertical)</p>
                    </div>
                  )}
                   {config.backgroundImage && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); updateConfig('backgroundImage', ''); }}
                      className="absolute top-3 right-3 p-1.5 bg-white/90 backdrop-blur border border-slate-100 text-rose-500 rounded-lg opacity-0 group-hover:opacity-100 transition-all shadow-sm"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 pt-2">
                <InputLabel>Cor Base (Fallback)</InputLabel>
                <ColorControl value={config.backgroundColor} onChange={(next) => updateConfig('backgroundColor', next)} />
              </div>
            </div>
          </div>

          {/* Card: Conteúdo */}
          <div className="bg-white rounded-[24px] border border-slate-200/60 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Type size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Copy & Mensagens</h3>
            </div>

            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <InputLabel required>Título Principal</InputLabel>
                  <input
                    type="text"
                    value={config.headline}
                    onChange={(e) => updateConfig('headline', e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50/30 px-4 text-sm font-medium text-slate-900 transition-all focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none"
                    placeholder="Ex: Bem-vindo!"
                  />
                </div>
                <div className="space-y-2">
                  <InputLabel required>Subtítulo</InputLabel>
                  <input
                    type="text"
                    value={config.subtitle}
                    onChange={(e) => updateConfig('subtitle', e.target.value)}
                    className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50/30 px-4 text-sm font-medium text-slate-900 transition-all focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none"
                    placeholder="Ex: Toque para iniciar"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <InputLabel>Texto Auxiliar (Rodapé)</InputLabel>
                <textarea
                  value={config.helperText}
                  onChange={(e) => updateConfig('helperText', e.target.value)}
                  rows={2}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/30 px-4 py-3 text-sm font-medium text-slate-900 transition-all focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none resize-none"
                  placeholder="Instruções breves para o usuário..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <InputLabel required>Texto do Botão (CTA)</InputLabel>
                  <div className="relative">
                    <MousePointer2 className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="text"
                      value={config.cta}
                      onChange={(e) => updateConfig('cta', e.target.value)}
                      className="w-full h-12 pl-12 rounded-xl border border-slate-200 bg-slate-50/30 text-sm font-black tracking-widest text-slate-900 transition-all focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <InputLabel>Cor do Texto</InputLabel>
                  <ColorControl value={config.textColor} onChange={(next) => updateConfig('textColor', next)} />
                </div>
              </div>
            </div>
          </div>

          {/* Card: Tema */}
          <div className="bg-white rounded-[24px] border border-slate-200/60 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <Palette size={20} />
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">Paleta do Sistema</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <InputWrapper label="Cor de Destaque (Primária)">
                <ColorControl value={config.primaryColor} onChange={(next) => updateConfig('primaryColor', next)} />
              </InputWrapper>
              <InputWrapper label="Cor Complementar (Secundária)">
                <ColorControl value={config.secondaryColor} onChange={(next) => updateConfig('secondaryColor', next)} />
              </InputWrapper>
            </div>
          </div>
        </div>

        {/* Preview Column (Sticky) */}
        <div className="xl:col-span-5 relative">
          <div className="sticky top-32 space-y-6">
            <div className="flex items-center justify-between px-2">
               <div className="flex items-center gap-2">
                  <Monitor className="text-slate-400" size={18} />
                  <span className="text-sm font-bold text-slate-700">Preview ao Vivo</span>
               </div>
               <div className="flex items-center gap-1.5 bg-emerald-50 px-2 py-1 rounded-full border border-emerald-100">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  <span className="text-[10px] font-black text-emerald-700 uppercase">Simulação</span>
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
                      title={config.headline}
                      subtitle={config.subtitle}
                      backgroundColor={previewBrand.backgroundColor}
                      backgroundImage={previewBrand.backgroundImage}
                      logoUrl={previewBrand.logoUrl}
                    >
                      <div className="flex flex-col items-center gap-8 text-center px-12 mt-10">
                        {config.helperText ? (
                          <p className="text-2xl font-medium max-w-lg opacity-90" style={{ color: config.textColor || '#ffffff' }}>
                            {config.helperText}
                          </p>
                        ) : null}
                        <button
                          type="button"
                          className="px-16 py-6 rounded-[32px] font-black text-3xl shadow-2xl tracking-[0.2em] transform transition-transform active:scale-95"
                          style={{
                            backgroundColor: previewBrand.primaryColor,
                            color: '#ffffff',
                          }}
                        >
                          {config.cta}
                        </button>
                      </div>
                    </CartorioPreviewLayout>
                  </div>
                </div>
              </div>
            </div>
            
            <p className="text-center text-[11px] font-bold text-slate-400 flex items-center justify-center gap-2">
              <Smartphone size={14} /> Ajuste automático para monitores 1080p
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}