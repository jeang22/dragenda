import { authThemeClass } from '@/shared/uiMode';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Icon, Input } from '@/design-system';
import { useAuth } from '@/contexts/AuthContext';
import { BRANDING_KEYS, PRODUCT } from '@/config/product';
import {
  getPublicModuleBranding,
  getPublicModuleBrandingCachedSync,
  MODULE_BRANDING_UPDATED_EVENT,
  type ModuleBrandingMap,
} from '@/services/publicModuleBranding';

export function LoginPage() {
  const { handleLogin, loginMessage, currentUser, isLoggedIn, isBootstrapped } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [branding, setBranding] = useState<ModuleBrandingMap>(() => getPublicModuleBrandingCachedSync());
  const navigate = useNavigate();
  const location = useLocation();

  // `next` só é aceito quando aponta para dentro do painel.
  const landingPath = useMemo(() => {
    const raw = String(new URLSearchParams(location.search || '').get('next') || '').trim();
    if (raw && (raw === PRODUCT.basePath || raw.startsWith(`${PRODUCT.basePath}/`))) return raw;
    return PRODUCT.basePath;
  }, [location.search]);

  const theme = useMemo(() => {
    const override = BRANDING_KEYS.reduce<Record<string, any>>((acc, key) => {
      if (acc && Object.keys(acc).length) return acc;
      const value = branding[key];
      if (value && typeof value === 'object') return value;
      return acc;
    }, {});

    return {
      label: override.label || PRODUCT.name,
      headline: override.headline || PRODUCT.theme.headline,
      description: override.description || PRODUCT.theme.description,
      accent: override.accent || PRODUCT.theme.accent,
      logo: override.logoUrl || PRODUCT.theme.logo,
      rightImage: override.rightImageUrl as string | undefined,
    };
  }, [branding]);

  const isVideoUrl = (value?: string) => /\.(mp4|webm)(\?|#|$)/.test(String(value || '').trim().toLowerCase());

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    setIsSubmitting(true);
    const result = await handleLogin(event);
    setIsSubmitting(false);
    if (result) navigate(landingPath, { replace: true });
  };

  // Já autenticado: vai direto para o painel.
  useEffect(() => {
    if (!isBootstrapped || !isLoggedIn || !currentUser) return;
    navigate(landingPath, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBootstrapped, isLoggedIn, currentUser, landingPath]);

  useEffect(() => {
    let mounted = true;
    getPublicModuleBranding()
      .then((map) => {
        if (mounted) setBranding(map || {});
      })
      .catch(() => {});
    const onUpdated = (ev: any) => {
      const next = ev?.detail?.branding;
      if (mounted && next && typeof next === 'object') setBranding(next as ModuleBrandingMap);
    };
    window.addEventListener(MODULE_BRANDING_UPDATED_EVENT, onUpdated as any);
    return () => {
      mounted = false;
      window.removeEventListener(MODULE_BRANDING_UPDATED_EVENT, onUpdated as any);
    };
  }, []);

  return (
    <div className={`${authThemeClass()} auth-layout`}>
      <main className="auth-form-panel">
        <div className="auth-form-content">
          <div className="auth-brand">
            <img src={theme.logo} alt="" loading="eager" />
            <span>{theme.label}</span>
          </div>

          <header className="auth-intro">
            <h1>Seu dia começa aqui.</h1>
            <p>Entre para acompanhar sua agenda, seus clientes e os próximos atendimentos.</p>
          </header>

          <form className="auth-form" onSubmit={onSubmit} aria-label="Entrar no painel">
            <Input id="login-email" label="E-mail" icon="mail" name="email" type="email" inputMode="email" autoComplete="username" required placeholder="voce@empresa.com" size="lg" />

            <div>
              <div className="auth-password-label">
                <label htmlFor="login-password">Senha</label>
                <Link to="/forgot-password" className="font-medium text-brand-700 hover:underline underline-offset-4">
                  Esqueci a senha
                </Link>
              </div>
              <Input id="login-password" icon="lock" name="password" type="password" autoComplete="current-password" required size="lg" />
            </div>

            {loginMessage && (
              <div className="ui-alert ui-alert-error" role="alert">{loginMessage}</div>
            )}

            <Button type="submit" loading={isSubmitting} icon="arrow-right" size="lg" fullWidth>{isSubmitting ? 'Entrando…' : 'Entrar no painel'}</Button>
          </form>

          <p className="auth-form-footer">
            Ainda não usa o {theme.label}?{' '}
            <Link to={PRODUCT.signupPath} className="font-semibold text-brand-700 hover:underline underline-offset-4">Criar conta</Link>
          </p>
        </div>
      </main>

      <aside className="auth-showcase" aria-label="Sobre o Studio Time">
        <div className="auth-showcase-content">
          <h2>{theme.headline}</h2>
          {theme.description ? <p>{theme.description}</p> : null}
          <div className="auth-feature-list">
            <div className="auth-feature"><span><Icon name="calendar-days" size={22} /></span><div><strong>Uma agenda organizada</strong><small>Horários, profissionais e reservas no mesmo lugar.</small></div></div>
            <div className="auth-feature"><span><Icon name="users" size={22} /></span><div><strong>Mais atenção a cada cliente</strong><small>Histórico e atendimento sempre por perto.</small></div></div>
            <div className="auth-feature"><span><Icon name="message-square" size={22} /></span><div><strong>Sua operação conectada</strong><small>WhatsApp, site de reservas e equipe integrados.</small></div></div>
          </div>

        {theme.rightImage && (
          <div className="auth-media">
            {isVideoUrl(theme.rightImage) ? (
              <video src={theme.rightImage} className="w-full h-auto object-cover" autoPlay muted loop playsInline />
            ) : (
              <img src={theme.rightImage} alt="Pré-visualização do painel" className="w-full h-auto object-cover" />
            )}
          </div>
        )}
        </div>
      </aside>
    </div>
  );
}
