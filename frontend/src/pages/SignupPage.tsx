import { authThemeClass } from '@/shared/uiMode';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ModernInput } from '@/components/ModernInput';
import { apiCall } from '@/utils/api';
import { getPublicModuleBranding, getPublicModuleBrandingCachedSync, MODULE_BRANDING_UPDATED_EVENT, type ModuleBrandingMap } from '@/services/publicModuleBranding';
import { BRANDING_KEYS, PRODUCT, SIGNUP_PROFILES } from '@/config/product';
import { CompanyIdAvailabilityResponse, PlanRow, PublicPlansResponse, PublicSignupResponse } from './SignupPage.types';
import { formatMoney, isTrialPlan, isValidCompanyId, slugifyCompanyId } from './SignupPage.shared';

export function SignupPage() {
  const [searchParams] = useSearchParams();

  const navigate = useNavigate();
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [branding, setBranding] = useState<ModuleBrandingMap>(() => getPublicModuleBrandingCachedSync());
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string>('');
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [preferredPlan, setPreferredPlan] = useState<string>('');
  const [referralCode, setReferralCode] = useState<string>('');
  const [referralLocked, setReferralLocked] = useState(false);
  const [emailValue, setEmailValue] = useState<string>('');
  const [emailTouched, setEmailTouched] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [companyId, setCompanyId] = useState<string>('');
  const [companyIdTouched, setCompanyIdTouched] = useState(false);
  const [companyIdAvailability, setCompanyIdAvailability] = useState<{ checking: boolean; available: boolean | null; message: string }>({
    checking: false,
    available: null,
    message: '',
  });

  // Perfil do negócio (define nomenclatura e tema do painel). Vem marcado por ?perfil=barber|studio|tatuagem|agenda;
  // sem o link, começa vazio e o cadastro exige escolher.
  const initialProfile = String(searchParams.get('perfil') || '').toLowerCase();
  const [profile, setProfile] = useState<string>(SIGNUP_PROFILES.some((p) => p.key === initialProfile) ? initialProfile : '');
  // Planos são os mesmos enquanto nada foi escolhido.
  const backendProduct = profile || 'agenda';
  const theme = useMemo(() => {
    const base = {
      label: PRODUCT.name,
      headline: `Crie sua conta ${PRODUCT.name}`,
      description: `Cadastre sua empresa e escolha o plano ideal para começar.`,
      logo: PRODUCT.theme.logo,
      accent: PRODUCT.theme.accent,
      isPremium: false,
    };

    const override = (() => {
      for (const key of BRANDING_KEYS) {
        const value = branding?.[key];
        if (value && typeof value === 'object') return value;
      }
      return {};
    })();

    return {
      ...base,
      label: override.label || base.label,
      headline: override.headline || base.headline,
      description: override.description || base.description,
      accent: override.accent || base.accent,
      logo: override.logoUrl || base.logo,
    };
  }, [branding]);

  useEffect(() => {
    setError('');
    setIsLoadingPlans(true);

    let mounted = true;

    // Branding do login (cache persistente)
    const brandingPromise = getPublicModuleBranding().catch(() => ({} as ModuleBrandingMap));

    Promise.all([
      brandingPromise,
      apiCall<PublicPlansResponse>({ endpoint: '/public/plans', method: 'GET', params: { product: backendProduct } }),
    ])
      .then(([brandingMap, plansRes]) => {
        if (!mounted) return;
        if (brandingMap && typeof brandingMap === 'object') setBranding(brandingMap || {});
        const list = Array.isArray(plansRes?.plans) ? plansRes.plans : [];
        setPlans(list);
        const normalizedPreferred = String(preferredPlan || '').trim().toLowerCase();
        const matchById = normalizedPreferred
          ? list.find((p) => String(p.id || '').trim().toLowerCase() === normalizedPreferred)
          : null;
        const matchByName = normalizedPreferred
          ? list.find((p) => String(p.name || '').toLowerCase().includes(normalizedPreferred))
          : null;
        const trial = list.find((p) => isTrialPlan(p));
        setSelectedPlanId(matchById?.id || matchByName?.id || trial?.id || list[0]?.id || '');
      })
      .catch((e: any) => {
        if (!mounted) return;
        const msg = e?.response?.data?.message || e?.response?.data?.error || 'Falha ao carregar planos.';
        setError(String(msg));
      })
      .finally(() => {
        if (!mounted) return;
        setIsLoadingPlans(false);
      });

    const onUpdated = (ev: any) => {
      const next = (ev as any)?.detail?.branding;
      if (!mounted) return;
      if (next && typeof next === 'object') setBranding(next as ModuleBrandingMap);
    };

    try {
      window.addEventListener(MODULE_BRANDING_UPDATED_EVENT, onUpdated as any);
    } catch {
      // ignore
    }

    return () => {
      mounted = false;
      try {
        window.removeEventListener(MODULE_BRANDING_UPDATED_EVENT, onUpdated as any);
      } catch {
        // ignore
      }
    };
  }, [backendProduct, preferredPlan]);

  useEffect(() => {
    const normalized = slugifyCompanyId(companyId);
    if (!normalized) {
      setCompanyIdAvailability({ checking: false, available: null, message: '' });
      return;
    }

    if (!isValidCompanyId(normalized)) {
      setCompanyIdAvailability({ checking: false, available: false, message: 'Formato inválido. Use letras, números e hífen.' });
      return;
    }

    const handle = window.setTimeout(() => {
      setCompanyIdAvailability({ checking: true, available: null, message: '' });
      apiCall<CompanyIdAvailabilityResponse>({
        endpoint: '/public/company-id/availability',
        method: 'GET',
        params: { companyId: normalized },
      })
        .then((res) => {
          if (!res?.success) {
            setCompanyIdAvailability({ checking: false, available: false, message: res?.message || 'Falha ao validar ID da empresa.' });
            return;
          }
          const available = typeof res.available === 'boolean' ? res.available : false;
          setCompanyIdAvailability({
            checking: false,
            available,
            message: available ? 'ID disponível' : 'Este ID já está em uso',
          });
        })
        .catch((e: any) => {
          const msg = e?.response?.data?.message || e?.response?.data?.error || e?.message || 'Falha ao validar ID da empresa.';
          setCompanyIdAvailability({ checking: false, available: false, message: String(msg) });
        });
    }, 450);

    return () => window.clearTimeout(handle);
  }, [companyId]);

  useEffect(() => {
    const ref = String(searchParams.get('ref') || searchParams.get('indicacao') || searchParams.get('ind') || '').trim();
    if (ref) {
      setReferralCode(ref);
      setReferralLocked(true);
    } else {
      setReferralLocked(false);
    }
  }, [searchParams]);

  useEffect(() => {
    const planId = String(searchParams.get('planId') || '').trim();
    const plan = String(searchParams.get('plan') || '').trim();
    if (planId) {
      setPreferredPlan(planId);
      return;
    }
    if (plan) setPreferredPlan(plan);
  }, [searchParams]);

  useEffect(() => {
    if (emailTouched) return;
    const email = String(searchParams.get('email') || '').trim();
    if (email) setEmailValue(email);
  }, [emailTouched, searchParams]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    const form = event.currentTarget as HTMLFormElement & {
      companyName: HTMLInputElement;
      companyId: HTMLInputElement;
      document: HTMLInputElement;
      email: HTMLInputElement;
      password: HTMLInputElement;
      confirmPassword: HTMLInputElement;
    };

    const password = String(form.password.value || '');
    const confirmPassword = String(form.confirmPassword.value || '');

    if (!profile) {
      setError('Escolha o tipo de negócio.');
      return;
    }

    if (password !== confirmPassword) {
      setError('As senhas não conferem.');
      return;
    }

    const payload = {
      product: profile,
      companyName: String(form.companyName.value || '').trim(),
      companyId: String(form.companyId?.value || '').trim() || undefined,
      document: String(form.document.value || '').trim(),
      email: String(form.email.value || '').trim(),
      password,
      planId: String(selectedPlanId || '').trim() || undefined,
      referralCode: String(referralCode || '').trim() || undefined,
    };

    setIsSubmitting(true);
    try {
      const response = await apiCall<PublicSignupResponse>({ endpoint: '/public/signup', method: 'POST', data: payload });
      if (!response?.success) {
        throw new Error(response?.message || 'Erro ao criar conta.');
      }
      const targetAfterLogin = `${PRODUCT.basePath}/plano`;
      const nextLogin = PRODUCT.loginPath;
      const nextLoginWithRedirect = `${nextLogin}${nextLogin.includes('?') ? '&' : '?'}next=${encodeURIComponent(targetAfterLogin)}`;
      navigate(nextLoginWithRedirect, { replace: true });
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.response?.data?.error || e?.message || 'Falha ao criar conta.';
      setError(String(msg));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDarkTheme = theme.isPremium;
  const focusRing = isDarkTheme ? 'focus:ring-[#111827]/10 focus:border-[#111827]' : 'focus:ring-blue-500/10 focus:border-blue-500';
  
  // text-base is required on mobile to prevent iOS Safari auto-zoom. Falls back to text-sm on md:
  const inputBaseStyle = `min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 text-base md:text-sm text-slate-800 transition-all placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-4 ${focusRing}`;

  return (
    // IMPORTANTE: h-[100dvh] e overflow-hidden travam a tela principal para não pular
    <div className={`${authThemeClass()} flex h-[100dvh] w-full max-w-[100vw] flex-col overflow-hidden bg-slate-50 font-sans text-slate-900 lg:flex-row`}>
      
      {/* Lado Esquerdo - Formulário com SCROLL INTERNO (overflow-y-auto e h-full) */}
      <main className="flex h-full w-full flex-col items-center overflow-y-auto px-4 py-8 sm:px-8 lg:w-1/2 lg:flex-none lg:justify-center lg:px-12 xl:px-20">
        
        {/* shrink-0 impede que o flexbox amasse o formulário; lg:my-auto centraliza no desktop */}
        <div className="w-full shrink-0 max-w-sm sm:max-w-md pb-12 lg:my-auto lg:max-w-[480px] lg:pb-0">
          
          {/* Header Mobile/Desktop */}
          <div className="mb-8 flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="mb-6 flex min-h-[64px] items-center justify-center rounded-2xl bg-white px-4 py-2 shadow-sm ring-1 ring-slate-900/5 lg:justify-start">
              <img
                src={theme.logo}
                alt={theme.label}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-10 w-auto object-contain"
              />
            </div>
            <span className="mb-2 text-xs font-bold text-slate-600">
              {PRODUCT.name}
            </span>
            <h1 className="mb-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {theme.headline}
            </h1>
            <p className="text-sm sm:text-base font-medium text-slate-500">
              {theme.description}
            </p>
          </div>

          {/* Card do Formulário */}
          <div className="w-full rounded-[1.25rem] border border-slate-100 bg-white p-5 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
            <form className="space-y-5 sm:space-y-6" onSubmit={onSubmit}>
              
              <div className="space-y-4 sm:space-y-5">
                {/* Perfil do negócio */}
                <div className="space-y-1.5">
                  <span className="text-sm font-medium text-slate-700">Tipo de negócio *</span>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Tipo de negócio">
                    {SIGNUP_PROFILES.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        role="radio"
                        aria-checked={profile === p.key}
                        onClick={() => setProfile(p.key)}
                        className={`rounded-xl border px-3 py-3 text-left transition-all ${
                          profile === p.key
                            ? 'border-blue-500 bg-blue-50 ring-4 ring-blue-500/10'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="block text-sm font-semibold text-slate-900">{p.label}</span>
                        <span className="block text-xs text-slate-500">{p.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Nome */}
                <div className="space-y-1.5">
                  <ModernInput
                    label="Nome da empresa"
                    name="companyName"
                    type="text"
                    placeholder="Ex: Minha Empresa LTDA"
                    required
                    onChange={(e) => {
                      if (!companyIdTouched) {
                        setCompanyId(slugifyCompanyId(e.target.value));
                      }
                    }}
                    className={inputBaseStyle}
                  />
                </div>

                {/* ID da Empresa */}
                <div className="space-y-1.5">
                  <ModernInput
                    label="ID de acesso exclusivo"
                    name="companyId"
                    type="text"
                    placeholder="Ex: padariamaissabor"
                    required
                    value={companyId}
                    onChange={(e) => {
                      setCompanyIdTouched(true);
                      setCompanyId(slugifyCompanyId(e.target.value));
                    }}
                    className={inputBaseStyle}
                  />
                  
                  <div className="flex flex-col gap-1 pt-1">
                    <p className="text-[13px] text-slate-500 break-words">
                      Seu link será:{' '}
                      <span className="font-medium text-slate-700">/agenda/{companyId || 'suaempresa'}</span>
                    </p>
                    
                    {/* Validação Visual do ID */}
                    {!!companyId && (
                      <div className="flex items-center gap-1.5">
                        <div className={`h-1.5 w-1.5 shrink-0 rounded-full ${companyIdAvailability.checking ? 'bg-amber-400 animate-pulse' : companyIdAvailability.available ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        <p className={`text-[13px] font-medium ${companyIdAvailability.checking ? 'text-amber-600' : companyIdAvailability.available ? 'text-emerald-600' : 'text-red-600'}`}>
                          {companyIdAvailability.checking ? 'Verificando disponibilidade...' : companyIdAvailability.message}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                  {/* Documento */}
                  <div className="space-y-1.5">
                    <ModernInput
                      label="CPF ou CNPJ"
                      name="document"
                      type="text"
                      placeholder="Apenas números"
                      required
                      className={inputBaseStyle}
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <ModernInput
                      label="Email corporativo"
                      name="email"
                      type="email"
                      placeholder="nome@empresa.com"
                      autoComplete="username"
                      required
                      value={emailValue}
                      onChange={(e) => {
                        setEmailTouched(true);
                        setEmailValue(e.target.value);
                      }}
                      className={inputBaseStyle}
                    />
                  </div>
                </div>

                {/* Senha */}
                <div className="space-y-1.5">
                  <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
                    Senha segura
                    <div className="relative">
                      <input
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        className={`${inputBaseStyle} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 transition-colors hover:text-slate-600 focus:outline-none"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      >
                        {showPassword ? (
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-10-8-10-8a21.86 21.86 0 0 1 5.06-6.94" />
                            <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 10 8 10 8a21.77 21.77 0 0 1-2.89 4.33" />
                            <path d="M14.12 14.12a3 3 0 0 1-4.24-4.24" />
                            <path d="M1 1l22 22" />
                          </svg>
                        ) : (
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </label>
                </div>

                {/* Confirmar senha */}
                <div className="space-y-1.5">
                  <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
                    Confirmar senha
                    <div className="relative">
                      <input
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        className={`${inputBaseStyle} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-400 transition-colors hover:text-slate-600 focus:outline-none"
                        aria-label={showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}
                      >
                        {showConfirmPassword ? (
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-10-8-10-8a21.86 21.86 0 0 1 5.06-6.94" />
                            <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 10 8 10 8a21.77 21.77 0 0 1-2.89 4.33" />
                            <path d="M14.12 14.12a3 3 0 0 1-4.24-4.24" />
                            <path d="M1 1l22 22" />
                          </svg>
                        ) : (
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </label>
                </div>

                {/* Indicação */}
                <div className="space-y-1.5">
                  <ModernInput
                    label="Código de indicação"
                    name="referralCode"
                    type="text"
                    placeholder="Opcional"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    disabled={referralLocked}
                    className={`${inputBaseStyle} ${referralLocked ? 'bg-slate-100 opacity-70 cursor-not-allowed' : ''}`}
                  />
                  {referralLocked && (
                    <p className="text-[13px] text-slate-500">
                      Vínculo de parceiro aplicado com sucesso.
                    </p>
                  )}
                </div>

                {/* Seletor de Plano */}
                <div className="space-y-1.5">
                  <label htmlFor="signup-plan" className="block text-sm font-medium text-slate-700">
                    Plano selecionado
                  </label>
                  <div className="relative">
                    <select
                      id="signup-plan"
                      value={selectedPlanId}
                      onChange={(e) => setSelectedPlanId(e.target.value)}
                      disabled={isLoadingPlans || !plans.length}
                      className={`${inputBaseStyle} cursor-pointer appearance-none pr-10 ${isLoadingPlans ? 'animate-pulse' : ''}`}
                    >
                      {isLoadingPlans ? (
                        <option value="">Buscando planos disponíveis...</option>
                      ) : plans.length ? (
                        plans.map((p) => {
                          const price = p.validityPrice ?? p.monthlyPrice ?? '0.00';
                          return (
                            <option key={p.id} value={p.id}>
                              {p.name} — R$ {formatMoney(price)}
                            </option>
                          );
                        })
                      ) : (
                        <option value="">Nenhum plano disponível</option>
                      )}
                    </select>
                    {/* Seta Customizada para o Select */}
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400">
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              {/* Box de Erro (Se houver) */}
              {error && (
                <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
                  <svg className="h-5 w-5 shrink-0 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <p className="text-sm font-medium text-red-800">{error}</p>
                </div>
              )}

              {/* Botões de Ação */}
              <div className="flex flex-col gap-3 pt-4">
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    isLoadingPlans ||
                    !selectedPlanId ||
                    !isValidCompanyId(companyId) ||
                    companyIdAvailability.checking ||
                    companyIdAvailability.available === false
                  }
                  className={`relative flex min-h-[48px] w-full items-center justify-center rounded-xl px-6 text-base md:text-sm font-semibold text-white transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60 ${
                    isDarkTheme
                      ? 'bg-slate-900 shadow-md hover:bg-slate-800 hover:shadow-lg'
                      : 'bg-blue-600 shadow-md shadow-blue-500/20 hover:bg-blue-700 hover:shadow-lg hover:shadow-blue-500/30'
                  }`}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="animate-pulse">Processando...</span>
                    </span>
                  ) : (
                    'Finalizar cadastro'
                  )}
                </button>

                <Link
                  to={PRODUCT.loginPath}
                  className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-6 text-base md:text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100 active:scale-[0.98]"
                >
                  Já tenho uma conta
                </Link>
              </div>
            </form>
          </div>
          
          <p className="mt-6 sm:mt-8 text-center text-[13px] text-slate-600">
            Ao finalizar o cadastro, você concorda com os <Link to="/termos" target="_blank" className="text-slate-600 underline hover:text-slate-900">Termos de Serviço</Link>, a <Link to="/privacidade" target="_blank" className="text-slate-600 underline hover:text-slate-900">Política de Privacidade</Link> e a <Link to="/reembolso" target="_blank" className="text-slate-600 underline hover:text-slate-900">Política de Reembolso</Link>.
          </p>
        </div>
      </main>

      {/* Lado Direito - Ilustração/Branding (Visível apenas no Desktop lg ou superior) */}
      <div className="relative hidden h-full lg:flex lg:w-1/2 flex-col items-center justify-center overflow-hidden bg-slate-50">
        
        {/* Background Soft Gradients */}
        <div className="absolute inset-0 bg-gradient-to-br from-slate-50 via-slate-100 to-white" />
        

        <div className="relative z-10 max-w-lg px-12 text-center">
          <div className={`mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-2xl bg-white shadow-xl shadow-slate-200/50 ${isDarkTheme ? 'ring-1 ring-slate-900/5' : 'ring-1 ring-blue-900/5'}`}>
            <svg className={`h-10 w-10 ${isDarkTheme ? 'text-slate-800' : 'text-blue-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="mb-6 text-3xl font-bold tracking-tight text-slate-900 xl:text-4xl">
            Gestão inteligente para negócios modernos.
          </h2>
          <p className="text-lg leading-relaxed text-slate-500">
            Simplifique sua rotina, automatize processos e foque no que realmente importa: o crescimento da sua empresa.
          </p>
          
          <div className="mt-12 flex items-center justify-center gap-6">
            <div className="flex -space-x-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-10 w-10 rounded-full border-2 border-white bg-slate-200" />
              ))}
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-slate-900">Cadastro em minutos</p>
              <p className="text-xs font-medium text-slate-500">e painel pronto para usar</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
