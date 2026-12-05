import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { activateTotem } from '@/totem/public/api';
import { getOrCreateDeviceId, getSession, setSession } from '@/totem/public/deviceStorage';
import { configureAndroidTotemFromLink, isViaAndroidApp, logTotemAndroidLink } from '@/totem/public/androidTotemApp';

type DevLinkState =
  | { status: 'loading'; message: string }
  | { status: 'error'; message: string }
  | { status: 'done'; message: string };

function appTotemPath(companyId: string, totemSlug: string) {
  return `/totem/${encodeURIComponent(companyId)}/${encodeURIComponent(totemSlug)}?viaApp=1`;
}

export function AndroidTotemDevLinkPage() {
  const { companyId = '', totemSlug = '' } = useParams();
  const navigate = useNavigate();
  const deviceId = useMemo(() => getOrCreateDeviceId(totemSlug), [totemSlug]);
  const [state, setState] = useState<DevLinkState>({
    status: 'loading',
    message: 'Configurando totem no app VIA Android...',
  });

  useEffect(() => {
    let cancelled = false;

    async function configure() {
      const normalizedCompanyId = String(companyId || '').trim();
      const normalizedSlug = String(totemSlug || '').trim();
      logTotemAndroidLink('TOTEM_LINK_OPENED', {
        route: 'dev_totem',
        companyId: normalizedCompanyId,
        totemSlug: normalizedSlug,
        androidApp: isViaAndroidApp(),
      });

      if (!normalizedCompanyId || !normalizedSlug) {
        setState({ status: 'error', message: 'Link do totem incompleto.' });
        return;
      }

      if (!isViaAndroidApp()) {
        logTotemAndroidLink('ANDROID_APP_DETECTED', { detected: false, route: 'dev_totem' }, 'warn');
        setState({
          status: 'error',
          message: 'Este link é exclusivo para configurar o totem dentro do app VIA Android.',
        });
        return;
      }

      try {
        const existingSession = getSession(normalizedSlug);
        if (existingSession?.deviceToken && (!existingSession.companyId || existingSession.companyId === normalizedCompanyId)) {
          const finalPath = appTotemPath(existingSession.companyId || normalizedCompanyId, normalizedSlug);
          const finalUrl = new URL(finalPath, window.location.origin).toString();
          logTotemAndroidLink('TOTEM_ALREADY_BOUND', {
            route: 'dev_totem',
            companyId: existingSession.companyId || normalizedCompanyId,
            totemId: existingSession.totemId || null,
            totemSlug: normalizedSlug,
          });
          logTotemAndroidLink('TOTEM_SKIP_BIND_SCREEN_ANDROID_APP', {
            route: 'dev_totem',
            finalUrl,
          });
          const bridgeResult = configureAndroidTotemFromLink({
            companyId: existingSession.companyId || normalizedCompanyId,
            totemId: String(existingSession.totemId || '').trim() || undefined,
            totemSlug: normalizedSlug,
            segment: String(existingSession.segment || '').trim() || undefined,
            deviceId,
            token: String(existingSession.deviceToken || '').trim() || undefined,
            refreshToken: String(existingSession.refreshToken || '').trim() || undefined,
            finalUrl,
            autoStart: true,
          });
          if (bridgeResult.ok === false) {
            throw new Error(bridgeResult.error || 'Falha ao salvar configuraÃ§Ã£o no app Android.');
          }
          if (!cancelled) {
            setState({ status: 'done', message: 'Totem jÃ¡ vinculado. Abrindo painel...' });
            logTotemAndroidLink('TOTEM_OPERATIONAL_ROUTE_SELECTED', { route: 'dev_totem', finalUrl });
            navigate(finalPath, { replace: true });
            logTotemAndroidLink('TOTEM_HISTORY_REPLACE_DONE', { route: 'dev_totem', finalPath });
          }
          return;
        }

        logTotemAndroidLink('PWA_INSTALL_SKIPPED_ANDROID_APP', {
          route: 'dev_totem',
          companyId: normalizedCompanyId,
          totemSlug: normalizedSlug,
        });
        logTotemAndroidLink('TOTEM_AUTO_CONFIG_STARTED', {
          route: 'dev_totem',
          companyId: normalizedCompanyId,
          totemSlug: normalizedSlug,
        });

        const result = await activateTotem(normalizedSlug, {
          companyId: normalizedCompanyId,
          deviceId,
        });
        const resolvedDeviceId = String(result.deviceId || deviceId).trim();

        setSession({
          slug: normalizedSlug,
          deviceId: resolvedDeviceId,
          deviceToken: result.deviceToken,
          refreshToken: result.refreshToken,
          segment: result.segment,
          totemId: result.totemId,
          companyId: result.companyId || normalizedCompanyId,
        });

        const finalPath = appTotemPath(result.companyId || normalizedCompanyId, normalizedSlug);
        const finalUrl = new URL(finalPath, window.location.origin).toString();
        const bridgeResult = configureAndroidTotemFromLink({
          companyId: result.companyId || normalizedCompanyId,
          totemId: String(result?.totemId || '').trim() || undefined,
          totemSlug: normalizedSlug,
          segment: String(result?.segment || '').trim() || undefined,
          deviceId: resolvedDeviceId,
          token: String(result?.deviceToken || '').trim() || undefined,
          refreshToken: String(result?.refreshToken || '').trim() || undefined,
          finalUrl,
          printMode: String(result?.config?.settings?.queue?.printMode || '').trim() || undefined,
          autoStart: true,
        });

        if (bridgeResult.ok === false) {
          throw new Error(bridgeResult.error || 'Falha ao salvar configuração no app Android.');
        }

        logTotemAndroidLink('TOTEM_AUTO_CONFIG_SUCCESS', {
          route: 'dev_totem',
          companyId: result.companyId || normalizedCompanyId,
          totemId: result.totemId || null,
          totemSlug: normalizedSlug,
        });

        if (!cancelled) {
          setState({ status: 'done', message: 'Totem configurado. Abrindo painel...' });
          logTotemAndroidLink('TOTEM_OPERATIONAL_ROUTE_SELECTED', { route: 'dev_totem', finalUrl });
          navigate(finalPath, { replace: true });
          logTotemAndroidLink('TOTEM_HISTORY_REPLACE_DONE', { route: 'dev_totem', finalPath });
        }
      } catch (err: any) {
        const message = String(err?.message || err || 'Não foi possível configurar o totem.');
        logTotemAndroidLink('TOTEM_AUTO_CONFIG_ERROR', {
          route: 'dev_totem',
          companyId: normalizedCompanyId,
          totemSlug: normalizedSlug,
          error: message,
        }, 'error');
        if (!cancelled) setState({ status: 'error', message });
      }
    }

    configure();

    return () => {
      cancelled = true;
    };
  }, [companyId, deviceId, navigate, totemSlug]);

  const normalPath = `/totem/${encodeURIComponent(companyId)}/${encodeURIComponent(totemSlug)}`;

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 px-6 text-white">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-slate-900 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        <h1 className="text-2xl font-black tracking-tight">Link do app Android</h1>
        <p className="mt-3 text-sm font-medium text-white/70">{state.message}</p>
        <div className="mt-5 rounded-xl bg-white/5 px-4 py-3 text-left text-xs text-white/50">
          <div>Empresa: <span className="font-mono text-white/80">{companyId || '-'}</span></div>
          <div className="mt-1">Totem: <span className="font-mono text-white/80">{totemSlug || '-'}</span></div>
          <div className="mt-1">Device: <span className="font-mono text-white/80">{deviceId || '-'}</span></div>
        </div>
        {state.status === 'error' ? (
          <Link
            to={normalPath}
            className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-black text-slate-950 shadow-lg transition hover:bg-slate-100"
          >
            Abrir link normal
          </Link>
        ) : null}
      </div>
    </div>
  );
}
