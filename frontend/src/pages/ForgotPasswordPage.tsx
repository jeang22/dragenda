import { authThemeClass } from '@/shared/uiMode';
import { useMemo, useState, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ModernInput } from '@/components/ModernInput';
import { apiCall } from '@/utils/api';
import { BRANDING_KEYS, PRODUCT } from '@/config/product';
import { getPublicModuleBranding, type ModuleBrandingMap } from '@/services/publicModuleBranding';
import { ArrowLeft, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

function isValidEmail(value: unknown) {
  const email = String(value || '').trim();
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [brandingMap, setBrandingMap] = useState<ModuleBrandingMap>({});

  useEffect(() => {
    let mounted = true;
    getPublicModuleBranding().then((map) => { if (mounted) setBrandingMap(map || {}); }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const loginHref = PRODUCT.loginPath;

  const theme = useMemo(() => {
    const base = {
      label: PRODUCT.name,
      logo: PRODUCT.theme.logo,
      accent: PRODUCT.theme.accent,
      bgBtn: 'bg-indigo-600 hover:bg-indigo-700',
      ringFocus: 'focus:ring-indigo-500/10 focus:border-indigo-400',
      textAccentHover: 'hover:text-indigo-700 text-indigo-600',
      isPremium: false,
    };

    const override = BRANDING_KEYS.reduce<Record<string, any>>((acc, key) => {
      if (acc && Object.keys(acc).length) return acc;
      const value = brandingMap[key];
      if (value && typeof value === 'object') return value;
      return acc;
    }, {});

    return { ...base, logo: override.logoUrl || base.logo, label: override.label || base.label };
  }, [brandingMap]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(''); setMessage('');

    const normalized = String(email || '').trim();
    if (!isValidEmail(normalized)) { setError('Digite um email válido.'); return; }

    setIsSubmitting(true);
    try {
      const response = await apiCall<{ success: boolean; message?: string }>({
        endpoint: '/auth/password/forgot', method: 'POST', data: { email: normalized },
      });
      setMessage(typeof response?.message === 'string' && response.message ? response.message : 'Se este email estiver cadastrado, você receberá um link seguro em instantes.');
    } catch (e: any) {
      const backendMessage = String(e?.response?.data?.message || '').trim();
      setError(backendMessage || 'Não foi possível enviar o link agora. Tente novamente mais tarde.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`${authThemeClass()} flex min-h-[100dvh] w-full flex-col lg:flex-row overflow-hidden bg-slate-50 font-sans text-slate-900`}>
      
      {/* --- COLUNA ESQUERDA (Formulário) --- */}
      <div className={`flex w-full flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:w-[40%] lg:flex-none lg:px-16 xl:px-24 2xl:px-32 relative z-10 ${theme.isPremium ? 'bg-gradient-to-b from-[#F8FAFC] via-[#FFFFFF] to-[#F1F5F9]' : 'bg-white'}`}>
        
        <div className="mx-auto w-full max-w-sm sm:max-w-md flex flex-col h-full justify-between">
          <div className="mb-12 lg:mb-16">
            <Link to={loginHref} className={`inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-colors`}>
              <ArrowLeft size={16} strokeWidth={3} /> Voltar ao Login
            </Link>
          </div>

          <div className="space-y-8 md:space-y-10 flex-1 flex flex-col justify-center pb-20">
            {/* Logo */}
            <div className="flex flex-col items-center lg:items-start gap-3">
              <img src={theme.logo} alt={theme.label} className={`h-16 sm:h-20 w-auto object-contain ${theme.isPremium ? 'drop-shadow-[0_10px_22px_rgba(17,24,39,0.15)]' : ''}`} />
            </div>

            {/* Header */}
            <header className="space-y-2 text-center lg:text-left">
              <h1 className="text-3xl sm:text-4xl font-black tracking-tighter text-slate-900 leading-none">Recuperar Acesso</h1>
              <p className="text-sm font-bold text-slate-500 uppercase tracking-widest leading-relaxed">
                Esqueceu a senha? Digite seu e-mail para enviarmos um link seguro.
              </p>
            </header>

            {/* Alerts */}
            {error && (
              <div className="flex items-start gap-3 p-5 bg-rose-50 border border-rose-200/60 rounded-[24px] text-sm font-bold text-rose-700 shadow-sm animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={2.5} />
                <p className="leading-relaxed">{error}</p>
              </div>
            )}
            
            {message && (
              <div className="flex items-start gap-3 p-5 bg-emerald-50 border border-emerald-200/60 rounded-[24px] text-sm font-bold text-emerald-700 shadow-sm animate-in fade-in slide-in-from-top-2">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" strokeWidth={2.5} />
                <p className="leading-relaxed">{message}</p>
              </div>
            )}

            {/* Form */}
            {!message && (
              <form className="space-y-6" onSubmit={onSubmit}>
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 block ml-1">E-mail Cadastrado</label>
                  <ModernInput
                    label="" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={isSubmitting}
                    className={`w-full h-14 bg-slate-50 border border-slate-200 rounded-[20px] px-6 text-sm font-black text-slate-900 focus:bg-white outline-none shadow-inner transition-all placeholder:text-slate-300 placeholder:font-normal ${theme.ringFocus}`}
                    placeholder="Ex: joao@empresa.com"
                  />
                </div>

                <button
                  type="submit" disabled={isSubmitting}
                  className={`flex w-full h-14 items-center justify-center rounded-[20px] px-6 text-sm font-black uppercase tracking-widest text-white shadow-xl transition-all active:scale-95 disabled:opacity-50 disabled:grayscale disabled:shadow-none flex gap-3 ${theme.bgBtn} ${theme.isPremium ? 'shadow-[rgba(17,24,39,0.15)]' : 'shadow-indigo-600/20'}`}
                >
                  {isSubmitting && <Loader2 size={18} className="animate-spin" strokeWidth={3} />}
                  {isSubmitting ? 'Processando...' : 'Enviar Link Seguro'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* --- COLUNA DIREITA (Visual / Aesthetic) --- */}
      <div className={`relative hidden lg:flex lg:w-[60%] flex-col items-center justify-center overflow-hidden ${theme.isPremium ? 'bg-[#0B1220]' : 'bg-slate-900'}`}>
        <div className="absolute inset-0 w-full h-full opacity-30 mix-blend-overlay bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPgo8cmVjdCB3aWR0aD0iOCIgaGVpZ2h0PSI4IiBmaWxsPSIjZmZmIiAvPgo8cGF0aCBkPSJNMCAwTDggOFpNOCAwTDAgOFoiIHN0cm9rZT0iI2U1ZTdlYiIgc3Ryb2tlLXdpZHRoPSIxIiAvPgo8L3N2Zz4=')]" />
        
        {/* Glow Effects baseados no tema */}
        <div className={`absolute top-1/4 left-1/4 w-[600px] h-[600px] rounded-full blur-[120px] mix-blend-screen animate-pulse duration-1000 ${theme.isPremium ? 'bg-amber-500/20' : 'bg-indigo-500/30'}`} />
        <div className={`absolute bottom-1/4 right-1/4 w-[800px] h-[800px] rounded-full blur-[150px] mix-blend-screen animate-pulse duration-1000 delay-500 ${theme.isPremium ? 'bg-rose-500/20' : 'bg-sky-500/30'}`} />

        <div className="relative z-10 text-center max-w-xl px-12">
          <div className="w-20 h-20 bg-white/10 backdrop-blur-md rounded-3xl flex items-center justify-center border border-white/20 shadow-2xl mx-auto mb-8 text-white">
            <CheckCircle2 size={40} strokeWidth={1.5} />
          </div>
          <h2 className="text-3xl font-black text-white tracking-tighter leading-tight mb-4">
            Recuperação simplificada.
          </h2>
          <p className="text-sm font-bold text-slate-300 uppercase tracking-widest leading-relaxed">
            Nós valorizamos a segurança da sua conta. Se você precisar de suporte adicional, entre em contato com seu administrador de sistema.
          </p>
        </div>
      </div>
      
    </div>
  );
}