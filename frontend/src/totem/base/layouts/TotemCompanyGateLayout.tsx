import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { ActivateTotemScreen } from '@/totem/public/components/ActivateTotemScreen';
import { clearSession, getInstallUnlocked, getOrCreateDeviceId, getSession, setInstallUnlocked } from '@/totem/public/deviceStorage';
import { validateSession } from '@/totem/public/api';
import { clearDeferredInstallPrompt, isRunningAsPwa, registerSegmentedSW, resetSegmentedSW, setDynamicManifest } from '@/totem/public/pwa';
import { PwaInstallButton } from '@/totem/public/components/PwaInstallButton';
import { TotemRuntimeLayout } from '@/totem/base/layouts/TotemRuntimeLayout';
import { OnScreenKeyboard } from '@/totem/base/components/OnScreenKeyboard';
import { MonitorOff, ShieldCheck, AlertCircle } from 'lucide-react';
import { hasViaAndroidTotemRuntime, isViaAndroidApp, logTotemAndroidLink, markViaAndroidTotemRuntime } from '@/totem/public/androidTotemApp';
import { appLogger } from '@/utils/logger';
import { gateMemory, getGateMemoryKey } from './TotemCompanyGateLayout.shared';

export function TotemCompanyGateLayout() {
  const { companyId = '', totemSlug = '' } = useParams();
  const location = useLocation();
  const slug = totemSlug;

  const isPwa = useMemo(() => isRunningAsPwa(), []);
  const isViaAppRuntime = useMemo(() => {
    try {
      const search = new URLSearchParams(location.search || '');
      const hasQueryRuntime = search.get('viaApp') === '1' && isViaAndroidApp();
      if (hasQueryRuntime) {
        markViaAndroidTotemRuntime(companyId, slug);
        return true;
      }
      return hasViaAndroidTotemRuntime(companyId, slug);
    } catch {
      return false;
    }
  }, [companyId, location.search, slug]);
  const canRunOutsideBrowserInstall = isPwa || isViaAppRuntime;
  const deviceId = useMemo(() => getOrCreateDeviceId(slug), [slug]);
  const runtimeMode = isViaAppRuntime ? 'android' : isPwa ? 'pwa' : 'browser';
  const memoryKey = useMemo(() => getGateMemoryKey(companyId, slug, runtimeMode), [companyId, runtimeMode, slug]);
  const initialMemory = useMemo(() => {
    const session = getSession(slug);
    const cached = gateMemory.get(memoryKey);
    if (!session?.deviceToken || !cached) return null;
    if (cached.deviceToken !== session.deviceToken) return null;
    if (companyId && cached.companyId && cached.companyId !== companyId) return null;
    return cached;
  }, [companyId, memoryKey, slug]);

  const [checking, setChecking] = useState(() => !initialMemory);
  const [canRunRuntime, setCanRunRuntime] = useState(() => initialMemory?.canRunRuntime ?? false);
  const [installUnlocked, setInstallUnlockedState] = useState(() => initialMemory?.installUnlocked ?? false);
  const [gateError, setGateError] = useState<{ title: string; message: string } | null>(null);
  const [needsActivationInPwa, setNeedsActivationInPwa] = useState(() => initialMemory?.needsActivationInPwa ?? false);

  const bootstrap = useCallback(async () => {
    if (!slug) return;
    const session = getSession(slug);
    const cached = gateMemory.get(memoryKey);
    const cachedSessionStillValid = Boolean(
      cached?.canRunRuntime &&
      session?.deviceToken &&
      cached.deviceToken === session.deviceToken &&
      (!companyId || !cached.companyId || cached.companyId === companyId)
    );

    if (cachedSessionStillValid) {
      setCanRunRuntime(true);
      setNeedsActivationInPwa(false);
      setInstallUnlockedState(cached?.installUnlocked ?? getInstallUnlocked(slug));
      setChecking(false);
      logTotemAndroidLink('AUTH_VALIDATION_SKIPPED_SESSION_VALID', {
        companyId,
        totemSlug: slug,
        runtimeMode,
      });
      return;
    }

    logTotemAndroidLink('TOTEM_ROUTE_ENTERED', {
      companyId,
      totemSlug: slug,
      path: window.location.pathname,
      search: window.location.search,
      viaApp: isViaAppRuntime,
      pwa: isPwa,
    });
    logTotemAndroidLink('AUTH_VALIDATION_STARTED', {
      companyId,
      totemSlug: slug,
      runtimeMode,
    });
    setChecking(true);
    setGateError(null);
    setNeedsActivationInPwa(false);

    // Regra do usuário: fora do PWA, o navegador sempre mostra ativação/instalação.
    // A exceção é o link reservado do app Android (/dev/totem -> ?viaApp=1),
    // que já configurou o device via bridge nativa.
    if (!canRunOutsideBrowserInstall) {
      setCanRunRuntime(false);

      // Regra do usuário: no navegador não pode validar deviceToken.
      // O botão de instalar é liberado apenas após ativação bem-sucedida (flag local).
      setInstallUnlockedState(getInstallUnlocked(slug));

      setChecking(false);
      logTotemAndroidLink('AUTH_VALIDATION_COMPLETED', {
        companyId,
        totemSlug: slug,
        runtimeMode,
        canRunRuntime: false,
        reason: 'browser_requires_install',
      });
      return;
    }

    logTotemAndroidLink('TOTEM_BIND_STATE_CHECK_START', {
      companyId,
      totemSlug: slug,
      viaApp: isViaAppRuntime,
      canRunOutsideBrowserInstall,
    });

    const hasUsableSession = Boolean(
      session?.deviceToken &&
      (!companyId || !session.companyId || session.companyId === companyId)
    );

    logTotemAndroidLink('TOTEM_BIND_STATE_CHECK_RESULT', {
      companyId,
      totemSlug: slug,
      viaApp: isViaAppRuntime,
      hasSession: Boolean(session?.deviceToken),
      sessionCompanyId: session?.companyId || null,
      companyMatches: !companyId || !session?.companyId || session.companyId === companyId,
    });

    if (isViaAppRuntime && hasUsableSession) {
      setCanRunRuntime(true);
      setNeedsActivationInPwa(false);
      setChecking(false);
      gateMemory.set(memoryKey, {
        canRunRuntime: true,
        needsActivationInPwa: false,
        installUnlocked: getInstallUnlocked(slug),
        deviceToken: session?.deviceToken || '',
        companyId: session?.companyId || companyId,
      });
      logTotemAndroidLink('TOTEM_ALREADY_BOUND', {
        companyId,
        totemSlug: slug,
        totemId: session?.totemId || null,
      });
      logTotemAndroidLink('TOTEM_SKIP_BIND_SCREEN_ANDROID_APP', { companyId, totemSlug: slug });
      logTotemAndroidLink('TOTEM_OPERATIONAL_ROUTE_SELECTED', { companyId, totemSlug: slug });
      logTotemAndroidLink('AUTH_VALIDATION_COMPLETED', {
        companyId,
        totemSlug: slug,
        runtimeMode,
        canRunRuntime: true,
        reason: 'android_local_session',
      });
      return;
    }

    if (!session?.deviceToken || (companyId && session.companyId && session.companyId !== companyId)) {
      setCanRunRuntime(false);
      if (canRunOutsideBrowserInstall) setNeedsActivationInPwa(true);
      if (isViaAppRuntime) {
        logTotemAndroidLink('TOTEM_BIND_STATE_CHECK_RESULT', {
          companyId,
          totemSlug: slug,
          viaApp: true,
          needsActivation: true,
        }, 'warn');
      }
      setChecking(false);
      logTotemAndroidLink('AUTH_VALIDATION_COMPLETED', {
        companyId,
        totemSlug: slug,
        runtimeMode,
        canRunRuntime: false,
        reason: 'missing_session',
      });
      return;
    }

    let validationCompletedCanRun = false;
    let validationCompletedReason = 'validated';

    try {
      await validateSession(slug);
      setCanRunRuntime(true);
      validationCompletedCanRun = true;
      gateMemory.set(memoryKey, {
        canRunRuntime: true,
        needsActivationInPwa: false,
        installUnlocked: getInstallUnlocked(slug),
        deviceToken: session.deviceToken,
        companyId: session.companyId || companyId,
      });
    } catch (e: any) {
      const status = Number(e?.status);
      const message = String(e?.message || '').trim();

      const isSessionInvalid = status === 401;
      const isTotemUnavailable = status === 403 && (message.toLowerCase().includes('offline') || message.toLowerCase().includes('desativada'));

      // Regra do usuário: se o backend cair / ficar offline, o totem NÃO pode perder ativação.
      // Só limpamos sessão quando o servidor explicitamente indicar que o token é inválido.
      if (isSessionInvalid) {
        clearSession(slug);
        gateMemory.delete(memoryKey);
        setCanRunRuntime(false);
        setNeedsActivationInPwa(true);
        validationCompletedCanRun = false;
        validationCompletedReason = 'session_invalid';
        if (isViaAppRuntime) {
          logTotemAndroidLink('TOTEM_REDIRECT_BLOCKED_LOOP', {
            companyId,
            totemSlug: slug,
            reason: 'server_rejected_session_after_local_bind',
            status,
            message,
          }, 'warn');
        }
      } else if (isTotemUnavailable) {
        setCanRunRuntime(false);
        validationCompletedCanRun = false;
        validationCompletedReason = 'totem_unavailable';
        setGateError({
          title: 'Totem Indisponível',
          message: message || 'Este terminal encontra-se temporariamente inativo. Verifique o status no painel de controle.'
        });
      } else if (status === 403) {
        setCanRunRuntime(true);
        validationCompletedCanRun = true;
        validationCompletedReason = 'forbidden_preserved';
        gateMemory.set(memoryKey, {
          canRunRuntime: true,
          needsActivationInPwa: false,
          installUnlocked: getInstallUnlocked(slug),
          deviceToken: session.deviceToken,
          companyId: session.companyId || companyId,
        });
        logTotemAndroidLink('TOTEM_SESSION_403_PRESERVED', {
          companyId,
          totemSlug: slug,
          status,
          message,
        }, 'warn');
      } else {
        setCanRunRuntime(true);
        validationCompletedCanRun = true;
        validationCompletedReason = 'offline_or_unknown_preserved';
        gateMemory.set(memoryKey, {
          canRunRuntime: true,
          needsActivationInPwa: false,
          installUnlocked: getInstallUnlocked(slug),
          deviceToken: session.deviceToken,
          companyId: session.companyId || companyId,
        });
      }
    } finally {
      setChecking(false);
      logTotemAndroidLink('AUTH_VALIDATION_COMPLETED', {
        companyId,
        totemSlug: slug,
        runtimeMode,
        canRunRuntime: validationCompletedCanRun,
        reason: validationCompletedReason,
      });
    }
  }, [canRunOutsideBrowserInstall, companyId, isPwa, isViaAppRuntime, memoryKey, runtimeMode, slug]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const onActivated = useCallback(
    async (result?: any) => {
      // Após ativar: libera instalação do PWA.
      // Importante: fora do PWA continuamos SEMPRE na tela de ativação.
      const segment = String(result?.segment || '').trim();
      if (isViaAppRuntime) {
        logTotemAndroidLink('PWA_INSTALL_SKIPPED_ANDROID_APP', { companyId, totemSlug: slug });
      }
      if (segment && !isViaAppRuntime) {
        // Evita instalar usando um prompt antigo (manifest genérico).
        clearDeferredInstallPrompt();

        setDynamicManifest({
          mode: 'totem',
          companyId,
          slug,
          segment,
          name: `Totem ${slug}`,
          orientation: 'landscape',
        });

        try {
          await resetSegmentedSW({ scopeBases: ['/totem/'] });
          await registerSegmentedSW(segment, { scopeBase: '/totem/' });
        } catch (err) {
          // eslint-disable-next-line no-console
          appLogger.warn('[PWA] Falha ao registrar SW em /totem:', err);
        }
      }

      setInstallUnlocked(slug, true);
      setInstallUnlockedState(true);

      // No PWA, ou no runtime autorizado do app Android, pode entrar no fluxo normal.
      if (canRunOutsideBrowserInstall) {
        setCanRunRuntime(true);
        const session = getSession(slug);
        if (session?.deviceToken) {
          gateMemory.set(memoryKey, {
            canRunRuntime: true,
            needsActivationInPwa: false,
            installUnlocked: true,
            deviceToken: session.deviceToken,
            companyId: session.companyId || companyId,
          });
        }
        logTotemAndroidLink('TOTEM_OPEN_OPERATIONAL_SCREEN', { companyId, totemSlug: slug });
      }
      setChecking(false);
    },
    [canRunOutsideBrowserInstall, companyId, isViaAppRuntime, memoryKey, slug]
  );

  // ESTADO: VALIDANDO DISPOSITIVO
  if (checking) {
    logTotemAndroidLink('AUTH_SCREEN_RENDERED', {
      companyId,
      totemSlug: slug,
      runtimeMode,
    });
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-slate-50 font-sans text-slate-900 selection:bg-indigo-100">
        <div className="flex flex-col items-center justify-center gap-5 p-8 sm:p-12 animate-in fade-in zoom-in-95 duration-500">
          <div className="relative flex items-center justify-center w-20 h-20">
            <div className="absolute inset-0 rounded-full border-[3px] border-slate-200" />
            <div className="absolute inset-0 rounded-full border-[3px] border-indigo-600 border-t-transparent animate-spin" />
            <ShieldCheck className="w-8 h-8 text-indigo-600 animate-pulse" />
          </div>
          <div className="text-center space-y-2">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">Validando Autenticidade</h2>
            <p className="text-sm font-medium text-slate-500">Estabelecendo conexão segura com o terminal...</p>
          </div>
          <div className="mt-4 px-4 py-1.5 bg-slate-100 border border-slate-200 rounded-lg">
            <p className="text-[10px] font-mono font-bold text-slate-400 tracking-widest uppercase">ID: {deviceId}</p>
          </div>
        </div>
      </div>
    );
  }

  // ESTADO: FORA DO PWA (Sempre mostra ativação no navegador)
  if (!canRunOutsideBrowserInstall) {
    return (
      <div className="relative min-h-screen w-full bg-slate-50 font-sans">
        {installUnlocked && (
          <div className="absolute right-6 top-6 z-50 animate-in slide-in-from-top-4 fade-in duration-500">
            <div className="bg-white/80 backdrop-blur-md p-1.5 rounded-2xl shadow-lg border border-slate-200/60 ring-4 ring-indigo-500/10">
              <PwaInstallButton />
            </div>
          </div>
        )}
        
        {installUnlocked && (
           <div className="absolute top-8 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
              <div className="bg-emerald-50 text-emerald-700 px-5 py-2.5 rounded-full text-sm font-bold shadow-sm border border-emerald-200 flex items-center gap-2 animate-in slide-in-from-top-4 fade-in duration-500">
                 <ShieldCheck className="w-4 h-4" />
                 Terminal validado. Instale o aplicativo para uso público.
              </div>
           </div>
        )}

        <ActivateTotemScreen slug={slug} companyId={companyId} onActivated={onActivated} />
        <OnScreenKeyboard />
      </div>
    );
  }

  // ESTADO: DENTRO DO PWA - BLOQUEIOS DE ACESSO
  if (!canRunRuntime) {
    // 1. Precisa de ativação (Token expirou ou não existe)
    if (needsActivationInPwa) {
      return (
        <div className="relative min-h-screen w-full bg-slate-50 font-sans">
          <ActivateTotemScreen slug={slug} companyId={companyId} onActivated={onActivated} />
          <OnScreenKeyboard />
        </div>
      );
    }

    // 2. Totem indisponível no painel (Desativado pelo Admin)
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 font-sans p-6">
        <div className="w-full max-w-lg bg-white rounded-[32px] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 p-10 text-center animate-in zoom-in-95 fade-in duration-500">
          <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-rose-100 shadow-sm">
            <MonitorOff className="w-10 h-10 text-rose-500" />
          </div>
          
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mb-3">
            {gateError?.title || 'Terminal Inativo'}
          </h1>
          
          <p className="text-base font-medium text-slate-500 leading-relaxed max-w-sm mx-auto mb-8">
            {gateError?.message || 'Acesso suspenso. Por favor, solicite a liberação deste terminal no painel administrativo.'}
          </p>
          
          <div className="inline-flex items-center justify-center gap-3 px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl w-full">
            <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
            <div className="text-left flex-1 min-w-0">
              <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Identificação Única</span>
              <span className="block text-xs font-mono font-bold text-slate-600 truncate">{deviceId}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // FLUXO NORMAL: DENTRO DO PWA E ATIVADO COM SUCESSO
  return (
    <div className="min-h-screen w-full bg-slate-50 font-sans">
      <TotemRuntimeLayout />
    </div>
  );
}
