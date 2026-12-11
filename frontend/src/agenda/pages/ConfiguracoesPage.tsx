import { PriceModeCard } from '@/agenda/components/PriceModeCard';
import { QuoteDepositCard } from '@/agenda/components/QuoteDepositCard';
import { InstagramConnectCard } from '@/agenda/components/InstagramConnectCard';
import { useMemo, useState, useEffect } from 'react';
import { Settings, Building, Palette, Bell, Upload, Loader2, Mail, Bot, ChevronRight, Info, Globe, ShieldCheck, Sparkles, Cloud, CheckCircle2, Menu, X } from 'lucide-react';
import apiClient from '@/services/apiClient';
import { companyInfoAPI, mediaUploadAPI } from '@/agenda/api/companyApi';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { AGENDA_PANEL_BRANDING_KEY, companySettingUpsert, type AgendaPanelBranding } from '@/domains/company/companySettingsApi';
import { applyPanelColors, applyPanelLightBrightness, readPanelBrightnessFromStorage, readPanelColorsFromStorage, writePanelColorsToStorage } from '@/shared/panelStyle';
import { T } from '@/agenda/profile/terms';
import { ConfigTab, ConfiguracoesPageCopy, AiCompanyConfig, AiPlatformInfo, AiKeyTestResult, AiStatus, IgrejaConfig, R2CompanyConfig, SmtpCompanyConfig, SuggestedPalette } from './ConfiguracoesPage.types';
import { extractPaletteFromImageFile } from './ConfiguracoesPage.extractPaletteFromImageFile';
import { FormCard, InputClass, InputWrapper } from './ConfiguracoesPage.shared';

// --- Componente Principal ---

export function ConfiguracoesPage(props?: Partial<ConfiguracoesPageCopy>) {
  const entityLabel = String(props?.entityLabel || `${T.business}`).trim() || `${T.business}`;
  const entityLabelLower = entityLabel.toLowerCase();
  const panelStoragePrefix = String(props?.panelStoragePrefix || 'studio').trim() || 'studio';
  
  const panelThemeKey = `${panelStoragePrefix}-panel-theme`;
  const panelColorsKey = `${panelStoragePrefix}-panel-colors`;
  const panelBrightnessKey = `${panelStoragePrefix}-panel-brightness`;
  const panelThemeChangeEvent = `${panelStoragePrefix}-panel-theme-change`;
  const panelStyleChangeEvent = `${panelStoragePrefix}-panel-style-change`;

  const { currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState<ConfigTab>('geral');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  
  const [config, setConfig] = useState<IgrejaConfig>({
    nome: '',
    cnpj: '',
    endereco: '',
    cidade: '',
    estado: '',
    cep: '',
    telefone: '',
    email: '',
    site: '',
    logo: '',
    corPrimaria: '#6366f1',
    corSecundaria: '#8b5cf6',
    corDestaque: '#ec4899',
    emailNotificacoes: true,
    emailDoacoes: true,
    emailOracoes: false,
    googleCalendarId: '',
  });

  const [previewColors, setPreviewColors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [suggestedPalette, setSuggestedPalette] = useState<SuggestedPalette>(null);

  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpConfig, setSmtpConfig] = useState<SmtpCompanyConfig>({
    host: '',
    port: '587',
    secure: false,
    user: '',
    pass: '',
    fromName: 'ViaUniversal',
  });

  const [r2Enabled, setR2Enabled] = useState(false);
  const [r2Saving, setR2Saving] = useState(false);
  const [r2Config, setR2Config] = useState<R2CompanyConfig>({
    accountId: '',
    bucket: '',
    endpoint: '',
    publicBaseUrl: '',
    accessKeyId: '',
    secretAccessKey: '',
  });

  const [aiPlatform, setAiPlatform] = useState<AiPlatformInfo | null>(null);
  const [aiConfig, setAiConfig] = useState<AiCompanyConfig>({ provider: 'none', apiKeysText: '' });
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [whatsappMode, setWhatsappMode] = useState<string>('agent');
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestResults, setAiTestResults] = useState<AiKeyTestResult[] | null>(null);

  const [panelTheme, setPanelTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const stored = localStorage.getItem(panelThemeKey);
    return stored === 'light' ? 'light' : 'dark';
  });

  const [lightBrightness, setLightBrightness] = useState<number>(() => {
    const stored = readPanelBrightnessFromStorage(panelBrightnessKey);
    return stored?.lightBrightness ?? 1;
  });

  const [panelBg, setPanelBg] = useState<{ sidebarBg: string; headerBg: string; pageBg: string }>(() => {
    const stored = readPanelColorsFromStorage(panelColorsKey);
    return {
      sidebarBg: stored?.sidebarBg ?? '#ffffff',
      headerBg: stored?.headerBg ?? '#ffffff',
      pageBg: stored?.pageBg ?? '#f8fafc',
    };
  });

  // --- Funções de Aplicação Visual ---

  const applyLivePalette = (next: Pick<IgrejaConfig, 'corPrimaria' | 'corSecundaria' | 'corDestaque'>) => {
    if (typeof window === 'undefined') return;
    const prevStored = readPanelColorsFromStorage(panelColorsKey) || {};
    const nextColors = {
      primary: next.corPrimaria,
      secondary: next.corSecundaria,
      accent: next.corDestaque,
      sidebarBg: panelBg.sidebarBg || prevStored.sidebarBg,
      headerBg: panelBg.headerBg || prevStored.headerBg,
      pageBg: panelBg.pageBg || prevStored.pageBg,
    };
    applyPanelColors(nextColors);
    writePanelColorsToStorage(panelColorsKey, nextColors);
    window.dispatchEvent(new Event(panelStyleChangeEvent));
  };

  const applyLivePanelBackgrounds = (next: { sidebarBg: string; headerBg: string; pageBg: string }) => {
    if (typeof window === 'undefined') return;
    const nextColors = {
      primary: config.corPrimaria,
      secondary: config.corSecundaria,
      accent: config.corDestaque,
      sidebarBg: next.sidebarBg,
      headerBg: next.headerBg,
      pageBg: next.pageBg,
    };
    applyPanelColors(nextColors);
    writePanelColorsToStorage(panelColorsKey, nextColors);
    applyPanelLightBrightness(lightBrightness);
    window.dispatchEvent(new Event(panelStyleChangeEvent));
  };

  // --- Carregamento e Persistência ---

  const loadConfig = async () => {
    try {
      setLoading(true);
      let data: any = null;
      try {
        data = await companyInfoAPI.get();
      } catch (error: any) {
        if (error?.response?.status === 404) {
          data = null;
        } else {
          throw error;
        }
      }

      if (data) {
        setConfig({
          nome: data.nome || '',
          cnpj: data.cnpj || '',
          endereco: data.endereco || '',
          cidade: data.cidade || '',
          estado: data.estado || '',
          cep: data.cep || '',
          telefone: data.telefone || '',
          email: data.email || '',
          site: data.site || '',
          logo: data.logo || '',
          corPrimaria: data.corPrimaria || '#6366f1',
          corSecundaria: data.corSecundaria || '#8b5cf6',
          corDestaque: data.corDestaque || '#ec4899',
          emailNotificacoes: data.emailNotificacoes ?? true,
          emailDoacoes: data.emailDoacoes ?? true,
          emailOracoes: data.emailOracoes ?? false,
          googleCalendarId: data.googleCalendarId || '',
        });

        if (typeof window !== 'undefined') {
          const prevStored = readPanelColorsFromStorage(panelColorsKey) || {};
          const nextColors = {
            primary: data.corPrimaria || '#6366f1',
            secondary: data.corSecundaria || '#8b5cf6',
            accent: data.corDestaque || '#ec4899',
            sidebarBg: prevStored.sidebarBg,
            headerBg: prevStored.headerBg,
            pageBg: prevStored.pageBg,
          };
          writePanelColorsToStorage(panelColorsKey, nextColors);
          applyPanelColors(nextColors);
          window.dispatchEvent(new Event(panelStyleChangeEvent));
        }

        if (data.panelTheme === 'light' || data.panelTheme === 'dark') {
          setPanelTheme(data.panelTheme);
          if (typeof window !== 'undefined') {
            localStorage.setItem(panelThemeKey, data.panelTheme);
            window.dispatchEvent(new Event(panelThemeChangeEvent));
          }
        }
      } else {
        setConfig((prev) => ({
          ...prev,
          nome: String(prev?.nome || '').trim() || entityLabel,
        }));
      }

      try {
        const resp = await apiClient.get('/api/company/settings/smtp_settings');
        const value = resp?.data?.value || {};
        const hasCompanySmtp = !!(value?.host && value?.user && value?.pass);
        setSmtpEnabled(hasCompanySmtp);
        setSmtpConfig({
          host: String(value?.host || ''),
          port: String(value?.port || '587'),
          secure: Boolean(value?.secure),
          user: String(value?.user || ''),
          pass: String(value?.pass || ''),
          fromName: String(value?.fromName || data?.nome || entityLabel || 'ViaUniversal'),
        });
      } catch {
        setSmtpEnabled(false);
        setSmtpConfig((prev) => ({
          ...prev,
          fromName: prev.fromName || (data?.nome || entityLabel || 'ViaUniversal'),
        }));
      }

      try {
        const resp = await apiClient.get('/api/company/settings/r2_settings');
        const value = resp?.data?.value || {};
        const hasCompanyR2 = !!(value?.accountId && value?.bucket && value?.accessKeyId && value?.secretAccessKey);
        setR2Enabled(hasCompanyR2);
        setR2Config({
          accountId: String(value?.accountId || ''),
          bucket: String(value?.bucket || ''),
          endpoint: String(value?.endpoint || ''),
          publicBaseUrl: String(value?.publicBaseUrl || ''),
          accessKeyId: String(value?.accessKeyId || ''),
          secretAccessKey: String(value?.secretAccessKey || ''),
        });
      } catch {
        setR2Enabled(false);
      }

      try {
        const resp = await apiClient.get('/api/company/ai');
        setAiConfig({ provider: resp?.data?.provider || 'none', apiKeysText: (resp?.data?.apiKeys || []).join('\n') });
        setAiStatus(resp?.data?.status || null);
        setWhatsappMode(resp?.data?.whatsappMode || 'agent');
        setAiPlatform(resp?.data?.platform || null);
      } catch {
        setAiConfig({ provider: 'none', apiKeysText: '' });
      }
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao carregar configurações');
    } finally {
      setLoading(false);
    }
  };

  const aiKeysFromText = () => aiConfig.apiKeysText.split(/\r?\n/).map((k) => k.trim()).filter(Boolean);

  const usesOwnKeys = aiConfig.provider === 'groq' || aiConfig.provider === 'gemini';

  const handleSaveAi = async () => {
    if (usesOwnKeys && !aiKeysFromText().length) {
      toast.error('Informe ao menos 1 chave.');
      return;
    }
    try {
      const resp = await apiClient.put('/api/company/ai', { provider: aiConfig.provider, apiKeys: usesOwnKeys ? aiKeysFromText() : [] });
      setAiPlatform(resp.data.platform || null);
      setAiConfig({ provider: resp.data.provider, apiKeysText: (resp.data.apiKeys || []).join('\n') });
      setAiStatus(resp.data.status || null);
      toast.success(aiConfig.provider === 'none' ? 'IA desligada. O bot segue só com as regras.' : 'IA salva!');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao salvar IA');
    }
  };

  const handleTestAi = async () => {
    if (!usesOwnKeys || !aiKeysFromText().length) {
      toast.error('Escolha Groq ou Gemini e informe ao menos 1 chave.');
      return;
    }
    setAiTesting(true);
    setAiTestResults(null);
    try {
      const resp = await apiClient.post('/api/company/ai/test', { provider: aiConfig.provider, apiKeys: aiKeysFromText() });
      setAiTestResults(resp.data.results || []);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Erro ao testar chaves');
    } finally {
      setAiTesting(false);
    }
  };

  const handleSaveSmtp = async () => {
    setSmtpSaving(true);
    try {
      if (!smtpEnabled) {
        await apiClient.put('/api/company/settings/smtp_settings', { value: {} });
        toast.success('Utilizando SMTP padrão.');
        return;
      }
      if (!smtpConfig.host || !smtpConfig.user || !smtpConfig.pass) {
        toast.error('Preencha os campos obrigatórios de SMTP.');
        return;
      }
      await apiClient.put('/api/company/settings/smtp_settings', { value: smtpConfig });
      toast.success('SMTP salvo!');
    } catch (error: any) {
      toast.error('Erro ao salvar SMTP');
    } finally {
      setSmtpSaving(false);
    }
  };

  const handleSaveR2 = async () => {
    setR2Saving(true);
    try {
      if (!r2Enabled) {
        await apiClient.put('/api/company/settings/r2_settings', { value: {} });
        toast.success('Utilizando armazenamento padrão.');
        return;
      }
      if (!r2Config.accountId || !r2Config.bucket || !r2Config.accessKeyId || !r2Config.secretAccessKey) {
        toast.error('Preencha os campos obrigatórios de R2.');
        return;
      }
      await apiClient.put('/api/company/settings/r2_settings', { value: r2Config });
      toast.success('R2 salvo!');
    } catch (error: any) {
      toast.error('Erro ao salvar R2');
    } finally {
      setR2Saving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const safeNome = String(config.nome || '').trim() || entityLabel;
      await companyInfoAPI.upsert({
        ...config,
        nome: safeNome,
        panelTheme,
      });

      try {
        const branding: AgendaPanelBranding = {
          name: safeNome,
          logo: String(config.logo || '').trim() || undefined,
        };
        await companySettingUpsert(AGENDA_PANEL_BRANDING_KEY, branding);
      } catch {
        // Branding é apenas UX (sidebar/topbar); não bloquear o restante do save.
      }

      if (safeNome !== config.nome) setConfig((prev) => ({ ...prev, nome: safeNome }));

      if (typeof window !== 'undefined') {
        try {
          const brandingKey = `${panelStoragePrefix}-panel-branding`;
          localStorage.setItem(
            brandingKey,
            JSON.stringify({ name: safeNome, logo: String(config.logo || '').trim() || undefined })
          );
          window.dispatchEvent(new Event('agenda-panel-branding-change'));
        } catch {
          // ignore
        }

        localStorage.setItem(panelThemeKey, panelTheme);
        const prevStored = readPanelColorsFromStorage(panelColorsKey) || {};
        const nextColors = {
          primary: config.corPrimaria,
          secondary: config.corSecundaria,
          accent: config.corDestaque,
          sidebarBg: prevStored.sidebarBg,
          headerBg: prevStored.headerBg,
          pageBg: prevStored.pageBg,
        };
        writePanelColorsToStorage(panelColorsKey, nextColors);
        applyPanelColors(nextColors);
        window.dispatchEvent(new Event(panelThemeChangeEvent));
        window.dispatchEvent(new Event(panelStyleChangeEvent));
      }
      toast.success('Configurações aplicadas!');
    } catch (error: any) {
      toast.error('Erro ao salvar configurações');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cid = currentUser?.company || localStorage.getItem('companyId') || '';
    if (!cid) {
      toast.error('Erro de sessão. Refaça o login.');
      return;
    }

    try {
      setUploadingLogo(true);
      try {
        const palette = await extractPaletteFromImageFile(file);
        if (palette) setSuggestedPalette(palette);
      } catch { /* ignore */ }

      const response = await mediaUploadAPI.uploadCompanyMedia(cid, file);
      if (!response?.success || !response?.url) throw new Error('Upload falhou');

      setConfig((prev) => ({ ...prev, logo: response.url }));
      toast.success('Logo enviada!');
    } catch (error: any) {
      toast.error('Erro ao enviar imagem');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  // Prevenir rolagem do body quando menu mobile estiver aberto
  useEffect(() => {
    if (isMobileNavOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileNavOpen]);

  const tabs = [
    { id: 'geral' as ConfigTab, label: 'Perfil', icon: Building, sub: 'Dados e contatos' },
    { id: 'personalizacao' as ConfigTab, label: 'Aparência', icon: Palette, sub: 'Tema e cores' },
    { id: 'notificacoes' as ConfigTab, label: 'Alertas', icon: Bell, sub: 'Preferências' },
    { id: 'smtp' as ConfigTab, label: 'E-mail', icon: Mail, sub: 'Envio (SMTP)' },
    { id: 'r2' as ConfigTab, label: 'Storage', icon: Upload, sub: 'Mídia (R2)' },
    { id: 'ia' as ConfigTab, label: 'IA', icon: Bot, sub: 'Groq ou Gemini' },
  ];

  const activeTabMeta = useMemo(() => tabs.find((t) => t.id === activeTab) || tabs[0], [activeTab]);
  const ActiveTabIcon = activeTabMeta.icon;

  if (loading) {
    return (
      <div className="flex min-h-[400px] w-full items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-600" />
          <p className="text-sm font-semibold text-slate-500 animate-pulse tracking-wide uppercase">Sincronizando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/30 md:bg-transparent pb-24 md:pb-12 font-sans text-slate-900 w-full overflow-x-hidden relative">
      
      {/* Header Fixo Mobile */}
      <div className="sticky top-0 z-40 flex w-full items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md md:hidden shadow-sm">
        <div className="flex items-center gap-2">
          <Settings size={20} className="text-indigo-600" />
          <span className="text-base font-black tracking-tight text-slate-900 truncate max-w-[200px]">
            {activeTabMeta.label}
          </span>
        </div>
        <button
          onClick={() => setIsMobileNavOpen(true)}
          className="flex h-11 w-11 min-w-[44px] min-h-[44px] items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 active:bg-slate-300 transition-colors"
          aria-label="Abrir menu de configurações"
        >
          <Menu size={24} />
        </button>
      </div>

      <div className="mx-auto max-w-6xl w-full px-4 pt-6 md:px-8 md:pt-8 flex flex-col gap-6 md:gap-8">
        
        {/* Header Desktop (Oculto no Mobile ou Adaptado) */}
        <header className="hidden md:flex flex-col gap-2">
          <div className="flex items-center gap-2 text-indigo-600">
            <Settings size={18} />
            <span className="text-[10px] font-black uppercase tracking-widest">Painel de Controle</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900 md:text-4xl">
            Configurações do {entityLabel}
          </h1>
          <p className="text-sm font-medium text-slate-500">
            Personalize a experiência do painel e gerencie as integrações da {entityLabelLower}.
          </p>
        </header>

        <div className="flex flex-col md:grid md:grid-cols-[280px,minmax(0,1fr)] gap-6 md:gap-8 w-full max-w-full">
          
          {/* Overlay Escuro Mobile */}
          {isMobileNavOpen && (
            <div 
              className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 md:hidden"
              onClick={() => setIsMobileNavOpen(false)}
            />
          )}

          {/* Navigation Sidebar (Drawer Mobile / Static Desktop) */}
          <aside 
            className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white shadow-2xl transition-transform duration-300 ease-in-out md:static md:w-full md:translate-x-0 md:bg-transparent md:shadow-none flex flex-col ${
              isMobileNavOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            {/* Cabecalho do Drawer Mobile */}
            <div className="flex items-center justify-between border-b border-slate-100 p-4 md:hidden bg-slate-50">
              <div className="flex items-center gap-2">
                <Settings size={18} className="text-indigo-600" />
                <span className="font-bold text-slate-900">Configurações</span>
              </div>
              <button
                onClick={() => setIsMobileNavOpen(false)}
                className="flex h-11 w-11 min-w-[44px] min-h-[44px] items-center justify-center rounded-xl bg-slate-200/50 text-slate-600 active:bg-slate-300"
              >
                <X size={20} />
              </button>
            </div>

            {/* Links da Sidebar */}
            <div className="flex-1 overflow-y-auto p-4 md:p-0">
              <nav className="flex flex-col gap-2">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setIsMobileNavOpen(false);
                      }}
                      className={`group flex items-center gap-3 rounded-xl px-4 py-3 min-h-[44px] transition-all duration-300 text-left w-full
                        ${isActive 
                          ? 'bg-slate-900 text-white shadow-lg shadow-slate-200/50 md:scale-[1.02]' 
                          : 'text-slate-600 hover:bg-slate-100 md:hover:bg-white md:hover:shadow-sm'}`}
                    >
                      <Icon size={18} className={`shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-600'}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold leading-tight truncate ${isActive ? 'text-white' : 'text-slate-700'}`}>{tab.label}</p>
                        <p className={`text-[10px] md:text-xs truncate mt-0.5 ${isActive ? 'text-slate-300' : 'text-slate-400'}`}>{tab.sub}</p>
                      </div>
                    </button>
                  );
                })}
              </nav>

              <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hidden md:block">
                <div className="flex items-center gap-2 mb-3 text-indigo-600">
                   <Info size={16} />
                   <span className="text-xs font-bold uppercase tracking-wider">Atenção</span>
                </div>
                <p className="text-xs font-medium leading-relaxed text-slate-500">
                  Lembre-se de salvar as alterações em cada aba individualmente para garantir que as novas chaves e cores sejam propagadas para todo o painel.
                </p>
              </div>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="flex flex-col w-full max-w-full space-y-6">
            
            {/* Tab: Geral */}
            {activeTab === 'geral' && <PriceModeCard />}
            {activeTab === 'geral' && <QuoteDepositCard />}
            {activeTab === 'geral' && <InstagramConnectCard />}
            {activeTab === 'geral' && (
              <FormCard 
                title={`Perfil da ${entityLabel}`} 
                description={`Dados básicos e contato comercial da sua unidade.`}
                icon={Building}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 w-full">
                  <InputWrapper label={`Nome da ${entityLabel}`} required>
                    <input type="text" value={config.nome} onChange={(e) => setConfig({ ...config, nome: e.target.value })} className={InputClass} />
                  </InputWrapper>
                  <InputWrapper label="CNPJ">
                    <input type="text" value={config.cnpj} onChange={(e) => setConfig({ ...config, cnpj: e.target.value })} className={InputClass} placeholder="00.000.000/0000-00" />
                  </InputWrapper>
                  <div className="md:col-span-2 w-full">
                    <InputWrapper label="Endereço Completo">
                      <input type="text" value={config.endereco} onChange={(e) => setConfig({ ...config, endereco: e.target.value })} className={InputClass} />
                    </InputWrapper>
                  </div>
                  <InputWrapper label="Cidade">
                    <input type="text" value={config.cidade} onChange={(e) => setConfig({ ...config, cidade: e.target.value })} className={InputClass} />
                  </InputWrapper>
                  <div className="grid grid-cols-2 gap-3 md:gap-4 w-full">
                    <InputWrapper label="Estado">
                      <input type="text" value={config.estado} onChange={(e) => setConfig({ ...config, estado: e.target.value })} className={InputClass} maxLength={2} placeholder="UF" />
                    </InputWrapper>
                    <InputWrapper label="CEP">
                      <input type="text" value={config.cep} onChange={(e) => setConfig({ ...config, cep: e.target.value })} className={InputClass} placeholder="00000-000" />
                    </InputWrapper>
                  </div>
                  <InputWrapper label="Telefone">
                    <input type="tel" value={config.telefone} onChange={(e) => setConfig({ ...config, telefone: e.target.value })} className={InputClass} placeholder="(00) 00000-0000" />
                  </InputWrapper>
                  <InputWrapper label="E-mail de Contato">
                    <input type="email" value={config.email} onChange={(e) => setConfig({ ...config, email: e.target.value })} className={InputClass} />
                  </InputWrapper>
                </div>
              </FormCard>
            )}

            {/* Tab: Personalização */}
            {activeTab === 'personalizacao' && (
              <FormCard 
                title="Identidade Visual" 
                description="Customização de cores, logotipos e comportamento do tema."
                icon={Palette}
              >
                <div className="space-y-6 md:space-y-8 w-full">
                  {/* Logo Section */}
                  <div className="flex flex-col md:flex-row items-start md:items-center gap-6 md:gap-8 p-4 md:p-6 bg-slate-50 rounded-2xl border border-slate-100 w-full">
                    <div className="relative group mx-auto md:mx-0">
                      <div className="h-24 w-24 md:h-32 md:w-32 rounded-3xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-sm transition-all group-hover:shadow-md group-hover:border-indigo-200 shrink-0">
                        {config.logo ? (
                          <img src={config.logo} alt="Logo" className="h-full w-full object-contain p-2" />
                        ) : (
                          <Building size={48} className="text-slate-200" />
                        )}
                        {uploadingLogo && (
                          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center">
                            <Loader2 className="animate-spin text-indigo-600" />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex-1 space-y-4 w-full text-center md:text-left">
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">Logo da Organização</h4>
                        <p className="text-xs text-slate-500 mt-1">Utilize imagens PNG ou SVG com fundo transparente.</p>
                      </div>
                      <div className="flex flex-col sm:flex-row flex-wrap justify-center md:justify-start gap-3">
                        <label className="h-11 md:h-10 min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs md:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-800 transition-all shadow-lg shadow-slate-200 w-full sm:w-auto">
                          <Upload size={16} /> Selecionar Arquivo
                          <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                        </label>
                        {config.logo && (
                          <button onClick={() => setConfig({...config, logo: ''})} className="h-11 md:h-10 min-h-[44px] px-4 rounded-xl border border-rose-100 text-rose-600 text-xs md:text-sm font-bold hover:bg-rose-50 transition-all w-full sm:w-auto flex items-center justify-center">
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cores Principais */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 w-full">
                    {[
                      { key: 'corPrimaria', label: 'Cor Primária', sub: 'Botões e destaques' },
                      { key: 'corSecundaria', label: 'Cor Secundária', sub: 'Elementos de apoio' },
                      { key: 'corDestaque', label: 'Cor de Destaque', sub: 'Notificações e ações' },
                    ].map((c) => (
                      <div key={c.key} className="space-y-2 md:space-y-3 w-full">
                        <label className="text-xs font-bold uppercase tracking-widest text-slate-400 ml-1">{c.label}</label>
                        <div className="flex items-center gap-2 p-2 bg-slate-50 rounded-2xl border border-slate-100 shadow-inner w-full">
                           <input 
                            type="color" 
                            value={(config as any)[c.key]} 
                            onChange={(e) => { const n = {...config, [c.key]: e.target.value}; setConfig(n); applyLivePalette(n); }} 
                            className="h-11 w-14 rounded-lg border border-slate-200 bg-white p-1 cursor-pointer shrink-0"
                           />
                           <input 
                            type="text" 
                            value={(config as any)[c.key]} 
                            onChange={(e) => { const n = {...config, [c.key]: e.target.value}; setConfig(n); applyLivePalette(n); }} 
                            className="w-full bg-transparent font-mono text-sm font-bold text-slate-600 outline-none uppercase min-w-0"
                           />
                        </div>
                        <p className="text-[10px] md:text-xs text-slate-400 font-medium ml-1">{c.sub}</p>
                      </div>
                    ))}
                  </div>

                  {/* Sugestão de Paleta */}
                  {suggestedPalette && (
                    <div className="p-4 md:p-5 rounded-2xl border border-indigo-100 bg-indigo-50/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 animate-in zoom-in-95 w-full">
                      <div className="flex items-center gap-3">
                        <div className="shrink-0">
                           <Sparkles className="text-indigo-600" size={24} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-indigo-900 leading-tight">Paleta detectada na logo</p>
                          <p className="text-[10px] md:text-[11px] text-indigo-600 font-medium mt-0.5">IA gerou cores complementares automaticamente.</p>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                         <div className="flex -space-x-2 shrink-0">
                           <div className="h-10 w-10 md:h-8 md:w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: suggestedPalette.primary }} />
                           <div className="h-10 w-10 md:h-8 md:w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: suggestedPalette.secondary }} />
                           <div className="h-10 w-10 md:h-8 md:w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: suggestedPalette.accent }} />
                         </div>
                         <button 
                          onClick={() => { 
                            const next = { ...config, corPrimaria: suggestedPalette.primary, corSecundaria: suggestedPalette.secondary, corDestaque: suggestedPalette.accent };
                            setConfig(next); applyLivePalette(next);
                          }}
                          className="h-11 md:h-9 min-h-[44px] w-full md:w-auto px-4 rounded-xl bg-white border border-indigo-200 text-indigo-600 text-sm md:text-xs font-bold hover:bg-indigo-600 hover:text-white transition-all shadow-sm flex items-center justify-center"
                         >
                           Aplicar Paleta
                         </button>
                      </div>
                    </div>
                  )}

                  {/* Tema do Painel */}
                  <div className="pt-2 md:pt-4 space-y-4 w-full">
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <ShieldCheck size={18} className="text-indigo-600" />
                      Preferência de Tema
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 w-full">
                      <button 
                        onClick={() => { setPanelTheme('light'); localStorage.setItem(panelThemeKey, 'light'); window.dispatchEvent(new Event(panelThemeChangeEvent)); }}
                        className={`flex items-center justify-between p-4 min-h-[60px] rounded-2xl border-2 transition-all w-full ${panelTheme === 'light' ? 'border-slate-900 bg-white shadow-xl' : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}
                      >
                         <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 md:h-8 md:w-8 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-slate-400 shrink-0">
                               <Palette size={18} />
                            </div>
                            <span className="text-sm md:text-base font-bold text-slate-700 truncate">Modo Claro</span>
                         </div>
                         {panelTheme === 'light' && <CheckCircle2 className="text-slate-900 shrink-0" size={24} />}
                      </button>
                      <button 
                        onClick={() => { setPanelTheme('dark'); localStorage.setItem(panelThemeKey, 'dark'); window.dispatchEvent(new Event(panelThemeChangeEvent)); }}
                        className={`flex items-center justify-between p-4 min-h-[60px] rounded-2xl border-2 transition-all w-full ${panelTheme === 'dark' ? 'border-indigo-600 bg-slate-900 text-white shadow-xl' : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}
                      >
                         <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 md:h-8 md:w-8 bg-slate-800 rounded-lg flex items-center justify-center text-indigo-400 shrink-0">
                               <Palette size={18} />
                            </div>
                            <span className={`text-sm md:text-base font-bold truncate ${panelTheme === 'dark' ? 'text-white' : 'text-slate-700'}`}>Modo Escuro</span>
                         </div>
                         {panelTheme === 'dark' && <CheckCircle2 className="text-indigo-400 shrink-0" size={24} />}
                      </button>
                    </div>
                  </div>
                </div>
              </FormCard>
            )}

            {/* Tab: Notificações */}
            {activeTab === 'notificacoes' && (
              <FormCard 
                title="Alertas e Avisos" 
                description="Escolha quais canais e eventos ativam alertas automáticos."
                icon={Bell}
              >
                <div className="space-y-3 w-full">
                  {[
                    { key: 'emailNotificacoes', label: 'E-mails de Sistema', sub: 'Avisos de atualizações e manutenções.' },
                    { key: 'emailDoacoes', label: 'Alertas Financeiros', sub: 'Notificar quando houver novas movimentações de caixa.' },
                    { key: 'emailOracoes', label: 'Interações e Pedidos', sub: 'Notificações de novos contatos ou formulários preenchidos.' }
                  ].map((n) => (
                    <label key={n.key} className="flex items-center justify-between p-4 md:p-5 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:shadow-sm hover:border-indigo-100 transition-all cursor-pointer group min-h-[64px] w-full">
                      <div className="min-w-0 pr-4">
                        <p className="text-sm font-bold text-slate-800 truncate">{n.label}</p>
                        <p className="text-[10px] md:text-[11px] text-slate-500 font-medium mt-0.5 leading-snug">{n.sub}</p>
                      </div>
                      <div className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input type="checkbox" checked={(config as any)[n.key]} onChange={(e) => setConfig({...config, [n.key]: e.target.checked})} className="sr-only peer" />
                        <div className="w-12 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-indigo-600 shadow-inner"></div>
                      </div>
                    </label>
                  ))}
                </div>
              </FormCard>
            )}

            {/* Tab: SMTP */}
            {activeTab === 'smtp' && (
              <FormCard 
                title="Servidor de E-mail (SMTP)" 
                description="Configure um remetente próprio para as mensagens enviadas pelo painel."
                icon={Mail}
              >
                <div className="space-y-6 w-full">
                  <div className={`p-4 md:p-5 rounded-2xl border transition-all min-h-[64px] flex items-center w-full ${smtpEnabled ? 'border-indigo-600 bg-indigo-50/30 shadow-sm' : 'border-slate-100 bg-slate-50'}`}>
                    <label className="flex items-center gap-4 cursor-pointer w-full">
                      <input type="checkbox" checked={smtpEnabled} onChange={(e) => setSmtpEnabled(e.target.checked)} className="h-6 w-6 rounded-lg border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-sm md:text-base font-bold text-slate-900 tracking-tight block truncate">Ativar SMTP {T.ofBusiness}</span>
                        <p className="text-xs md:text-[11px] font-medium text-slate-500 truncate mt-0.5">Usa fallback do SuperAdmin quando desativado.</p>
                      </div>
                    </label>
                  </div>

                  {smtpEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 animate-in slide-in-from-top-2 w-full">
                       <InputWrapper label="Servidor Host">
                          <input type="text" value={smtpConfig.host} onChange={(e) => setSmtpConfig({...smtpConfig, host: e.target.value})} className={InputClass} placeholder="smtp.dominio.com" />
                       </InputWrapper>
                       <InputWrapper label="Porta">
                          <input type="text" value={smtpConfig.port} onChange={(e) => setSmtpConfig({...smtpConfig, port: e.target.value})} className={InputClass} placeholder="587" />
                       </InputWrapper>
                       <InputWrapper label="Usuário/E-mail">
                          <input type="text" value={smtpConfig.user} onChange={(e) => setSmtpConfig({...smtpConfig, user: e.target.value})} className={InputClass} />
                       </InputWrapper>
                       <InputWrapper label="Senha de App">
                          <input type="password" value={smtpConfig.pass} onChange={(e) => setSmtpConfig({...smtpConfig, pass: e.target.value})} className={InputClass} placeholder="••••••••••••" />
                       </InputWrapper>
                       <InputWrapper label="Nome do Remetente">
                          <input type="text" value={smtpConfig.fromName} onChange={(e) => setSmtpConfig({...smtpConfig, fromName: e.target.value})} className={InputClass} />
                       </InputWrapper>
                       <div className="flex items-center md:items-end pb-2 h-11 min-h-[44px]">
                          <label className="flex items-center gap-3 cursor-pointer font-bold text-sm md:text-xs text-slate-700 px-1 hover:text-indigo-600 transition-colors w-full">
                             <input type="checkbox" checked={smtpConfig.secure} onChange={(e) => setSmtpConfig({...smtpConfig, secure: e.target.checked})} className="h-5 w-5 md:h-4 md:w-4 rounded border-slate-300 text-indigo-600 shrink-0" />
                             <span className="truncate">Conexão Segura (SSL/TLS)</span>
                          </label>
                       </div>
                    </div>
                  )}
                </div>
              </FormCard>
            )}

            {/* Tab: R2 Storage */}
            {activeTab === 'r2' && (
              <FormCard 
                title="Armazenamento R2" 
                description="Bucket Cloudflare privado para armazenamento de mídias pesadas."
                icon={Cloud}
              >
                 <div className="space-y-6 w-full">
                  <div className={`p-4 md:p-5 rounded-2xl border transition-all min-h-[64px] flex items-center w-full ${r2Enabled ? 'border-indigo-600 bg-indigo-50/30 shadow-sm' : 'border-slate-100 bg-slate-50'}`}>
                    <label className="flex items-center gap-4 cursor-pointer w-full">
                      <input type="checkbox" checked={r2Enabled} onChange={(e) => setR2Enabled(e.target.checked)} className="h-6 w-6 rounded-lg border-slate-300 text-indigo-600 focus:ring-indigo-600 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <span className="text-sm md:text-base font-bold text-slate-900 tracking-tight block truncate">Ativar Storage Próprio</span>
                        <p className="text-xs md:text-[11px] font-medium text-slate-500 truncate mt-0.5">Habilita upload direto para seu bucket privado.</p>
                      </div>
                    </label>
                  </div>

                  {r2Enabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 animate-in slide-in-from-top-2 w-full">
                       <InputWrapper label="Account ID">
                          <input type="text" value={r2Config.accountId} onChange={(e) => setR2Config({...r2Config, accountId: e.target.value})} className={InputClass} />
                       </InputWrapper>
                       <InputWrapper label="Bucket Name">
                          <input type="text" value={r2Config.bucket} onChange={(e) => setR2Config({...r2Config, bucket: e.target.value})} className={InputClass} />
                       </InputWrapper>
                       <div className="md:col-span-2 w-full">
                         <InputWrapper label="Public Base URL (CDN)">
                            <div className="relative w-full">
                               <input type="text" value={r2Config.publicBaseUrl} onChange={(e) => setR2Config({...r2Config, publicBaseUrl: e.target.value})} className={`${InputClass} pl-10`} placeholder="https://cdn.meusite.com" />
                               <Globe className="absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                            </div>
                         </InputWrapper>
                       </div>
                       <InputWrapper label="Access Key ID">
                          <input type="password" value={r2Config.accessKeyId} onChange={(e) => setR2Config({...r2Config, accessKeyId: e.target.value})} className={InputClass} placeholder="****" />
                       </InputWrapper>
                       <InputWrapper label="Secret Access Key">
                          <input type="password" value={r2Config.secretAccessKey} onChange={(e) => setR2Config({...r2Config, secretAccessKey: e.target.value})} className={InputClass} placeholder="****" />
                       </InputWrapper>
                    </div>
                  )}
                </div>
              </FormCard>
            )}

            {/* Tab: IA */}
            {activeTab === 'ia' && (
              <FormCard
                title="Inteligência Artificial"
                description="O bot do WhatsApp usa a IA só para entender a mensagem do cliente. Horários e preços continuam vindo da agenda. Use a sua própria chave (grátis) ou a nossa."
                icon={Bot}
              >
                <div className="space-y-5 w-full">
                  <InputWrapper label="Provedor">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
                      {([
                        { id: 'none', label: 'Nenhuma' },
                        { id: 'groq', label: 'Groq' },
                        { id: 'gemini', label: 'Gemini' },
                        { id: 'platform', label: 'IA do Studio Time' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          // Chaves são de um provedor só: trocar de provedor limpa a lista.
                          onClick={() => { if (opt.id !== aiConfig.provider) setAiConfig({ provider: opt.id, apiKeysText: '' }); setAiTestResults(null); }}
                          className={`h-11 min-h-[44px] rounded-xl border text-sm font-bold transition-all ${aiConfig.provider === opt.id ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </InputWrapper>

                  {aiConfig.provider !== 'none' && whatsappMode !== 'agent' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">
                      O WhatsApp está no modo "link de agendamento". A IA só é usada quando o atendimento por conversa está ligado.
                    </div>
                  )}

                  {aiConfig.provider === 'none' && (
                    <p className="text-sm text-slate-500">Sem IA, o bot entende as mensagens só pelas regras.</p>
                  )}

                  {aiConfig.provider === 'platform' && aiPlatform && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 space-y-1">
                      {aiPlatform.included ? (
                        <>
                          <p className="font-bold text-slate-800">Incluída no seu plano, sem configurar nada.</p>
                          <p>{aiPlatform.used.toLocaleString('pt-BR')} de {aiPlatform.monthlyLimit.toLocaleString('pt-BR')} mensagens com IA usadas este mês.</p>
                          <p>Ao atingir o limite, o bot segue só com as regras, sem cobrança extra.</p>
                          {!aiPlatform.ready && <p className="text-amber-700">A IA do Studio Time está indisponível no momento.</p>}
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-slate-800">Use a nossa IA por + {aiPlatform.addonPrice.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/mês</p>
                          <p>Sem criar chave. Disponível nos planos com IA: troque de plano ou fale com o suporte.</p>
                        </>
                      )}
                    </div>
                  )}

                  {usesOwnKeys && (
                    <div className="space-y-4 w-full">
                      <InputWrapper
                        label="Chaves (uma por linha)"
                        hint="O bot usa o melhor modelo com a 1ª chave; quando ela atinge o limite, passa para a próxima chave, e depois para o próximo modelo."
                      >
                        <textarea
                          className={`${InputClass} min-h-[120px] py-3 font-mono text-sm resize-y`}
                          value={aiConfig.apiKeysText}
                          onChange={(e) => { setAiConfig({ ...aiConfig, apiKeysText: e.target.value }); setAiTestResults(null); }}
                          placeholder={aiConfig.provider === 'groq' ? 'gsk_...' : 'AIza...'}
                          spellCheck={false}
                        />
                      </InputWrapper>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                        <p className="font-bold text-slate-800">Como criar sua chave ({aiConfig.provider === 'groq' ? 'Groq' : 'Gemini'})</p>
                        <ol className="mt-2 list-decimal space-y-1 pl-5">
                          <li>
                            Abra{' '}
                            <a
                              className="font-semibold text-indigo-600 underline"
                              href={aiConfig.provider === 'groq' ? 'https://console.groq.com/keys' : 'https://aistudio.google.com/apikey'}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {aiConfig.provider === 'groq' ? 'console.groq.com/keys' : 'aistudio.google.com/apikey'}
                            </a>{' '}
                            e entre com sua conta Google{aiConfig.provider === 'groq' ? ' ou e-mail' : ''}.
                          </li>
                          <li>Clique em <b>Create API {aiConfig.provider === 'groq' ? 'Key' : 'key'}</b> e dê um nome, como "Studio Time".</li>
                          <li>Copie a chave na hora (começa com <code>{aiConfig.provider === 'groq' ? 'gsk_' : 'AIza'}</code>).</li>
                          <li>Cole no campo acima e clique em <b>Testar chaves</b>.</li>
                          <li>Com o teste OK, salve.</li>
                        </ol>
                        <p className="mt-2 text-xs text-slate-500">
                          Nunca envie sua chave a ninguém.
                          {aiConfig.provider === 'groq' && ' O limite vale para a conta inteira: duas chaves da mesma conta não somam limite.'}
                          {aiConfig.provider === 'gemini' && ' No plano grátis do Gemini, o Google pode usar as mensagens para melhorar os produtos dele.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={handleTestAi}
                        disabled={aiTesting}
                        className="h-11 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:border-slate-300 disabled:opacity-60 inline-flex items-center gap-2"
                      >
                        {aiTesting && <Loader2 size={16} className="animate-spin" />} Testar chaves
                      </button>

                      {aiTestResults && (
                        <ul className="space-y-1 text-sm" aria-live="polite">
                          {aiTestResults.map((r, i) => (
                            <li key={`${i}-${r.key}`} className={r.ok ? 'text-emerald-700' : 'text-red-600'}>
                              <span className="font-mono">{r.key}</span>: {r.ok ? 'funcionando' : r.error}
                            </li>
                          ))}
                        </ul>
                      )}

                      {aiStatus?.lastError && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800" role="status">
                          Último erro da IA: {aiStatus.lastError}
                          {aiStatus.lastErrorAt && ` (${new Date(aiStatus.lastErrorAt).toLocaleString('pt-BR')})`}.
                          {' '}Enquanto isso, o bot responde só com as regras.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </FormCard>
            )}

            {/* Mobile Fixed Save Bar / Desktop Sticky Save Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white p-4 shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.1)] md:sticky md:bottom-6 md:z-10 md:mt-4 md:rounded-2xl md:border md:bg-white/80 md:p-4 md:shadow-2xl md:backdrop-blur-md w-full">
              <div className="flex flex-row items-center justify-between gap-4 max-w-6xl mx-auto w-full">
                 <div className="hidden sm:flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                       {saving ? <Loader2 size={20} className="animate-spin text-indigo-600" /> : <ShieldCheck size={20} />}
                    </div>
                    <div className="text-left min-w-0">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 leading-none mb-1 truncate">Ação Global</p>
                       <p className="text-sm font-bold text-slate-700 truncate">Persistir Alterações de {activeTabMeta.label}</p>
                    </div>
                 </div>
                 
                 <button
                   onClick={() => {
                     if(activeTab === 'smtp') handleSaveSmtp();
                     else if(activeTab === 'r2') handleSaveR2();
                     else if(activeTab === 'ia') handleSaveAi();
                     else handleSave();
                   }}
                   disabled={saving}
                   className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-14 md:h-12 min-h-[44px] px-8 rounded-xl bg-slate-900 text-white text-sm md:text-sm font-black shadow-xl shadow-slate-200/50 hover:bg-slate-800 transition-all active:scale-[0.98] disabled:opacity-50 shrink-0"
                 >
                   {saving ? 'Gravando...' : 'Salvar Configurações'}
                   {!saving && <ChevronRight size={18} className="md:w-4 md:h-4" />}
                 </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

export default ConfiguracoesPage;
