import { useEffect, useMemo, useState } from 'react';
import { Outlet, useParams, useNavigate, useLocation } from 'react-router-dom';
import { TotemRuntimeProvider, useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { useInactivityTimeout } from '@/hooks/useInactivityTimeout';
import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { authHeadersFor, getSession } from '@/totem/public/deviceStorage';
import { installPwaFullscreenHandlers, isRunningAsPwa } from '@/totem/public/pwa';
import { OnScreenKeyboard } from '@/totem/base/components/OnScreenKeyboard';
import { TotemSplashScreen } from '@/totem/base/components/TotemSplashScreen';

export function TotemRuntimeLayout() {
  const { companyId = '', totemSlug = '' } = useParams();

  const session = useMemo(() => getSession(totemSlug), [totemSlug]);
  
  const refreshIntervalMs = useMemo(() => {
    const segment = String(session?.segment || '').trim().toLowerCase();
    if (segment === 'midias' || segment === 'midia' || segment === 'media' || segment.includes('midia') || segment.includes('media')) {
      return 30_000;
    }
    return 3_000;
  }, [session?.segment]);
  
  const authHeaders = useMemo(() => {
    if (!session?.deviceToken) return undefined;
    return authHeadersFor(totemSlug) as Record<string, string>;
  }, [session?.deviceToken, totemSlug]);

  return (
    <TotemRuntimeProvider
      companyId={companyId}
      totemSlug={totemSlug}
      authHeaders={authHeaders}
      useSecureSlugEndpoint
      refreshIntervalMs={refreshIntervalMs}
    >
      <TotemRuntimeBoundary />
    </TotemRuntimeProvider>
  );
}

function TotemRuntimeBoundary() {
  const { loading, error, pages, totemConfig } = useTotemRuntime();
  const location = useLocation();
  const navigate = useNavigate();
  const { companyId, totemSlug } = useParams();

  const [triedFullscreen, setTriedFullscreen] = useState(false);
  useEffect(() => installPwaFullscreenHandlers(), []);
  
  useEffect(() => {
    const isPwa = isRunningAsPwa();
    if (!isPwa) return;
    if (triedFullscreen) return;
    if (document.fullscreenElement) return;

    const handler = async () => {
      setTriedFullscreen(true);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // ignore fallback
      }
    };

    window.addEventListener('pointerdown', handler, { once: true });
    return () => window.removeEventListener('pointerdown', handler);
  }, [triedFullscreen]);

  const idleSettings = (totemConfig as any)?.settings?.idleScreen || {};
  const screensaverEnabled = idleSettings.enabled !== false;
  const rawTimeoutSeconds = idleSettings.timeoutSeconds ?? idleSettings.screensaverTimeoutSeconds ?? totemConfig?.idleTimeout;
  const timeoutSeconds = Number.isFinite(rawTimeoutSeconds) && rawTimeoutSeconds! > 0 ? rawTimeoutSeconds! : 60;
  const screensaverTimeout = screensaverEnabled ? timeoutSeconds * 1000 : Number.MAX_SAFE_INTEGER;

  useInactivityTimeout({
    welcomeTimeout: 60000,
    screensaverTimeout,
    currentPath: location.pathname,
    onScreensaver: () => {
      if (!screensaverEnabled) return;
      navigate(buildTotemPath({ kind: 'totem', companyId: companyId || '', totemSlug: totemSlug || '' }, 'idle'));
    }
  });

  if (loading || error) {
    return <TotemSplashScreen />;
  }

  return (
    <main className="via-totem-runtime relative flex flex-col w-screen h-screen min-h-[100dvh] bg-slate-50 font-sans text-slate-900 overflow-hidden selection:bg-indigo-100 selection:text-indigo-900">
      <Outlet />
      <OnScreenKeyboard />
    </main>
  );
}
