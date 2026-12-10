import { Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { buildAgendaMenu } from '../config/menu';
import { PRODUCT } from '@/config/product';
import { AgendaUiProvider, useAgendaUi } from '../ui/AgendaUiContext';
import { AGENDA_PANEL_BRANDING_KEY, companySettingGet, type AgendaPanelBranding } from '@/domains/company/companySettingsApi';
import { companyInfoAPI } from '@/agenda/api/companyApi';
import {
  applyPanelColors,
  applyPanelLightBrightness,
  applyPanelTheme,
  readPanelBrightnessFromStorage,
  readPanelColorsFromStorage,
  type PanelColors,
} from '@/shared/panelStyle';
import { readUiMode, saveUiMode, type UiMode } from '@/shared/uiMode';
import BillingNoticeBanner from '@/shared/components/BillingNoticeBanner';
import { WhatsAppConnectionBanner } from '@/agenda/components/WhatsAppConnectionBanner';
import { Topbar } from '@/design-system';
import { PageSkeleton } from '@/shared/motion/PageSkeleton';

import { getAgendaKanban, PRICE_MODE_CHANGE_EVENT } from '@/agenda/services/agendaWhatsAppInbox.service';

import '../profile/theme.css';
import { T } from '@/agenda/profile/terms';
import { BRANDING_CHANGE_EVENT, readBrandingFromStorage } from './AgendaLayout.shared';

function AgendaLayoutInner() {
  const { handleLogout, currentUser } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mode, setMode] = useState<UiMode>(readUiMode);
  const toggleMode = () => {
    setMode((m) => {
      const next: UiMode = m === 'dark' ? 'light' : 'dark';
      saveUiMode(next);
      return next;
    });
  };
  const [branding, setBranding] = useState<AgendaPanelBranding | null>(null);
  const [customColors, setCustomColors] = useState<PanelColors | null>(null);

  const ui = useAgendaUi();

  const brandingStorageKey = useMemo(() => `${ui.panelStoragePrefix}-panel-branding`, [ui.panelStoragePrefix]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const fromStorage = readBrandingFromStorage(brandingStorageKey);
    if (fromStorage) setBranding(fromStorage);

    const onBrandingChange = () => {
      const next = readBrandingFromStorage(brandingStorageKey);
      if (next) setBranding(next);
      else setBranding(null);
    };

    window.addEventListener(BRANDING_CHANGE_EVENT, onBrandingChange as any);
    window.addEventListener('storage', onBrandingChange);
    return () => {
      window.removeEventListener(BRANDING_CHANGE_EVENT, onBrandingChange as any);
      window.removeEventListener('storage', onBrandingChange);
    };
  }, [brandingStorageKey]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!currentUser) return;
        const resp = await companySettingGet<AgendaPanelBranding>(AGENDA_PANEL_BRANDING_KEY);
        if (!alive) return;
        const value = resp?.value as any;
        const name = typeof value?.name === 'string' ? value.name.trim() : '';
        const logo = typeof value?.logo === 'string' ? value.logo.trim() : '';
        let next: AgendaPanelBranding = { name: name || undefined, logo: logo || undefined };

        if (!next.name || !next.logo) {
          try {
            const info = await companyInfoAPI.get();
            if (alive && info) {
              const infoName = String((info as any)?.nome || '').trim();
              const infoLogo = String((info as any)?.logo || '').trim();
              next = {
                name: next.name || (infoName || undefined),
                logo: next.logo || (infoLogo || undefined),
              };
            }
          } catch {
            // ignore
          }
        }

        setBranding(next);

        try {
          localStorage.setItem(brandingStorageKey, JSON.stringify(next));
          window.dispatchEvent(new Event(BRANDING_CHANGE_EVENT));
        } catch {
          // ignore
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      alive = false;
    };
  }, [brandingStorageKey, currentUser?.id]);

  const companyInfo = useMemo(
    () => ({ nome: branding?.name || ui.panelTitle, logo: branding?.logo || undefined }),
    [branding?.logo, branding?.name, ui.panelTitle]
  );

  const [hasKanban, setHasKanban] = useState(false);
  useEffect(() => {
    const load = () => {
      getAgendaKanban({ modeOnly: true }).then((r) => setHasKanban(r.enabled)).catch(() => setHasKanban(false));
    };
    load();
    window.addEventListener(PRICE_MODE_CHANGE_EVENT, load);
    return () => window.removeEventListener(PRICE_MODE_CHANGE_EVENT, load);
  }, [currentUser?.id]);

  const menuSections = useMemo(() => {
    const termMap: Record<string, string> = {
      servicos: ui.terms.servicesPlural,
    };
    return buildAgendaMenu(ui.profile).map((section) => ({
      ...section,
      items: section.items.filter((it) => it.id !== 'quadro' || hasKanban).map((it) => ({
        ...it,
        label: termMap[it.id] || it.label,
      })),
    }));
  }, [ui.terms.servicesPlural, ui.profile, hasKanban]);

  const pageTitle = useMemo(() => {
    const full = `${location.pathname}${location.search || ''}`;
    const items = menuSections.flatMap((s) => s.items);

    const exact = items.find((it) => String(it.path || '') === full || String(it.path || '') === location.pathname);
    if (exact?.label) return String(exact.label);

    const candidates = items
      .filter((it) => {
        const path = String(it.path || '');
        if (!path) return false;
        if (path.includes('?')) return false;
        if (path === PRODUCT.basePath) return location.pathname === PRODUCT.basePath;
        return location.pathname === path || location.pathname.startsWith(`${path}/`) || location.pathname.startsWith(path);
      })
      .sort((a, b) => String(b.path || '').length - String(a.path || '').length);

    return String(candidates[0]?.label || 'Painel');
  }, [location.pathname, location.search, menuSections]);

  useEffect(() => {
    applyPanelTheme('light');

    const prefix = ui.panelStoragePrefix;
    const colors = readPanelColorsFromStorage(`${prefix}-panel-colors`);
    setCustomColors(colors);
    if (colors) applyPanelColors(colors);

    const brightness = readPanelBrightnessFromStorage(`${prefix}-panel-brightness`);
    applyPanelLightBrightness(brightness?.lightBrightness ?? 1);

    const handler = () => {
      const nextColors = readPanelColorsFromStorage(`${prefix}-panel-colors`);
      setCustomColors(nextColors);
      if (nextColors) applyPanelColors(nextColors);

      const nextBrightness = readPanelBrightnessFromStorage(`${prefix}-panel-brightness`);
      applyPanelLightBrightness(nextBrightness?.lightBrightness ?? 1);
    };

    window.addEventListener('storage', handler);
    window.addEventListener('agenda-panel-style-change', handler as any);
    return () => {
      window.removeEventListener('storage', handler);
      window.removeEventListener('agenda-panel-style-change', handler as any);
    };
  }, [ui.panelStoragePrefix]);

  const isPathActive = (rawPath: string) => {
    const current = `${location.pathname}${location.search || ''}`;
    const path = String(rawPath || '');
    const isExact = path.includes('?') ? current === path : location.pathname === path;
    const isPrefix = !path.includes('?') && path !== PRODUCT.basePath && (location.pathname.startsWith(`${path}/`) || location.pathname.startsWith(path));
    return isExact || isPrefix;
  };

  useEffect(() => {
    document.title = `${pageTitle} · ${companyInfo.nome || PRODUCT.name}`;
  }, [pageTitle, companyInfo.nome]);

  // Fecha o menu móvel com Esc e ao trocar de página
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSidebarOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);
  useEffect(() => { setSidebarOpen(false); }, [location.pathname, location.search]);

  const MenuLink = ({ item, onClick }: { item: any, onClick?: () => void }) => {
    const Icon = item.icon;
    const isActive = isPathActive(item.path);

    return (
      <Link
        to={item.path}
        onClick={onClick}
        aria-label={item.label}
        title={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`do-nav-item${isActive ? ' is-active' : ''}`}
      >
        <Icon
          className="h-5 w-5 flex-shrink-0"
          strokeWidth={isActive ? 2 : 1.75}
          aria-hidden="true"
        />
        <span className="agenda-nav-label flex-1 truncate">{item.label}</span>
      </Link>
    );
  };

  const brandInitials = String(companyInfo.nome || ui.panelTitle || T.business)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase();

  const BrandMark = ({ size }: { size: 'sm' | 'md' }) => (
    <div
      className={`${size === 'md' ? 'w-8 h-8 text-xs' : 'w-7 h-7 text-xs'} rounded-md overflow-hidden flex-shrink-0 flex items-center justify-center font-bold ${companyInfo.logo ? 'bg-white' : 'bg-brand-600 text-brand-on'}`}
      aria-hidden="true"
    >
      {companyInfo.logo ? <img src={companyInfo.logo} alt="" className="w-full h-full object-cover" /> : brandInitials}
    </div>
  );

  const NavSections = ({ onNavigate }: { onNavigate?: () => void }) => (
    <>
      {menuSections.map((section) => (
        <div key={section.id} className="pt-4 first:pt-0">
          {section.label && (
            <h3 className="agenda-sidebar-section mb-1 font-medium">
              {section.label}
            </h3>
          )}
          <div className="space-y-px">
            {section.items.map((item) => (
              <MenuLink key={item.id} item={item} onClick={onNavigate} />
            ))}
          </div>
        </div>
      ))}
    </>
  );

  // Atalhos da barra inferior (mobile): as telas de uso diário
  const bottomNavItems = useMemo(() => {
    const all = menuSections.flatMap((s) => s.items);
    return ['dashboard', 'agenda', 'atendimento', 'clientes']
      .map((id) => all.find((it) => it.id === id))
      .filter(Boolean) as typeof all;
  }, [menuSections]);

  const ModeToggle = ({ className = '' }: { className?: string }) => (
    <button
      type="button"
      onClick={toggleMode}
      className={`h-9 w-9 inline-flex items-center justify-center rounded-md text-[var(--sb-muted)] hover:bg-[var(--sb-hover)] hover:text-[var(--sb-text)] transition-colors ${className}`}
      aria-label={mode === 'dark' ? 'Usar modo claro' : 'Usar modo escuro'}
      title={mode === 'dark' ? 'Modo claro' : 'Modo escuro'}
    >
      {mode === 'dark' ? <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );

  const userLabel = String((currentUser as any)?.name || (currentUser as any)?.email || '').trim();
  const customPrimary = customColors?.primary?.match(/^#([0-9a-f]{6})$/i)?.[1];
  const customPrimaryRgb = customPrimary ? [0, 2, 4].map((offset) => parseInt(customPrimary.slice(offset, offset + 2), 16)).join(' ') : undefined;
  const colorStyle = {
    '--bg-brand': customColors?.primary,
    '--bg-brand-hover': customColors?.secondary,
    '--primary-color': customColors?.primary,
    '--secondary-color': customColors?.secondary,
    '--accent-color': customColors?.accent,
    '--b-600': customPrimaryRgb,
    '--sb-bg': customColors?.sidebarBg,
    '--sb-text': customColors?.sidebarText,
    '--panel-header-bg': customColors?.headerBg,
    '--panel-page-bg': customColors?.pageBg,
  } as CSSProperties;

  return (
    <div style={colorStyle} className={`${ui.profile.themeClass} studiotime-design-system agenda-shell${mode === 'dark' ? ' ui-dark' : ''} flex h-[100dvh] w-full max-w-[100vw] overflow-hidden bg-[var(--panel-page-bg)] text-[var(--panel-text-color)] font-sans relative`}>

      {/* Barra lateral (desktop) */}
      <aside className="agenda-sidebar hidden md:flex md:flex-col w-60 fixed inset-y-0 left-0 z-30 bg-[var(--sb-bg)] border-r border-[var(--sb-border)]">
        <div className="agenda-sidebar-brand flex items-center gap-2.5 flex-shrink-0">
          <BrandMark size="md" />
          <div className="agenda-brand-name min-w-0 text-sm font-semibold text-[var(--sb-text)] leading-tight truncate" title={companyInfo.nome || T.business}>
            {companyInfo.nome || T.business}
          </div>
        </div>

        <nav className="flex-1 px-2.5 pt-2 pb-4 overflow-y-auto custom-scrollbar" aria-label="Navegação principal">
          <NavSections />
        </nav>

        <div className="px-2.5 py-2.5 border-t border-[var(--sb-border)] flex items-center gap-2">
          <div className="agenda-sidebar-account min-w-0 flex-1 px-2 text-xs text-[var(--sb-muted)] truncate" title={userLabel}>{userLabel}</div>
          <ModeToggle />
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sair"
            className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-[var(--sb-muted)] hover:bg-[var(--sb-hover)] hover:text-[var(--sb-text)] transition-colors"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="agenda-logout-label">Sair</span>
          </button>
        </div>
      </aside>

      {/* Menu completo (mobile) */}
      <div
        className={`fixed inset-0 bg-[rgb(var(--n-950)/0.45)] z-40 md:hidden transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="agenda-mobile-menu"
        aria-label="Menu"
        aria-hidden={!sidebarOpen}
        {...((!sidebarOpen ? { inert: '' } : {}) as Record<string, string>)}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-[84vw] max-w-xs bg-[var(--sb-bg)] md:hidden transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between h-14 pl-4 pr-2 flex-shrink-0 border-b border-[var(--sb-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark size="md" />
            <div className="text-sm font-semibold text-[var(--sb-text)] truncate">{companyInfo.nome || T.business}</div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="w-11 h-11 flex items-center justify-center rounded-md text-[var(--sb-muted)] hover:bg-[var(--sb-hover)] hover:text-[var(--sb-text)]"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-3 overflow-y-auto custom-scrollbar" aria-label="Navegação principal">
          <NavSections onNavigate={() => setSidebarOpen(false)} />
        </nav>

        <div className="px-2.5 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] border-t border-[var(--sb-border)] flex items-center gap-2">
          <div className="min-w-0 flex-1 px-2 text-xs text-[var(--sb-muted)] truncate">{userLabel}</div>
          <ModeToggle className="!h-11 !w-11" />
          <button
            type="button"
            onClick={handleLogout}
            className="h-11 px-3 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-[var(--sb-text)] hover:bg-[var(--sb-hover)]"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Sair
          </button>
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="agenda-shell-content flex-1 flex flex-col md:pl-60 h-full w-full min-w-0 overflow-hidden">

        <div className="hidden md:block flex-shrink-0">
          <Topbar
            search={<span className="font-medium text-slate-900">{pageTitle}</span>}
            meta={[{ label: 'Hoje', value: new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' }) }]}
            actions={<ModeToggle />}
            user={{ name: userLabel || 'Minha conta' }}
            onUserClick={() => navigate(`${PRODUCT.basePath}/configuracoes`)}
          />
        </div>

        {/* Topo (mobile) */}
        <header className="agenda-mobile-header md:hidden sticky top-0 z-20 flex items-center gap-2 h-14 pl-2 pr-4 w-full flex-shrink-0 bg-[var(--panel-header-bg)] border-b border-[var(--panel-surface-border)]">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex items-center justify-center w-11 h-11 rounded-md text-slate-700 hover:bg-slate-900/5 flex-shrink-0"
            aria-label="Abrir menu"
            aria-expanded={sidebarOpen}
            aria-controls="agenda-mobile-menu"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <BrandMark size="sm" />
          <div className="min-w-0 text-sm font-semibold text-slate-900 truncate">{companyInfo.nome || T.business}</div>
        </header>

        <main className="agenda-main flex-1 overflow-y-auto overflow-x-hidden w-full px-4 pt-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-8 md:pt-7 md:pb-10">
          <div className="max-w-screen-2xl mx-auto min-h-full">
            <BillingNoticeBanner />
            <WhatsAppConnectionBanner />
            <Suspense fallback={<PageSkeleton />}>
              <div key={location.pathname} className="motion-page">
                <Outlet />
              </div>
            </Suspense>
          </div>
        </main>

        {/* Navegação inferior (mobile) */}
        <nav
          aria-label="Atalhos"
          className="agenda-bottomnav md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16">
            {bottomNavItems.map((item) => {
              const Icon = item.icon;
              const active = isPathActive(String(item.path || ''));
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 text-xs font-medium ${active ? 'text-brand-600' : 'text-slate-500'}`}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.75} aria-hidden="true" />
                  <span className="truncate max-w-full px-1">{item.id === 'dashboard' ? 'Início' : item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-expanded={sidebarOpen}
              aria-controls="agenda-mobile-menu"
              className="flex flex-col items-center justify-center gap-1 text-xs font-medium text-slate-500"
            >
              <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              Mais
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

export function AgendaLayout() {
  return (
    <AgendaUiProvider>
      <AgendaLayoutInner />
    </AgendaUiProvider>
  );
}
