import { useEffect, useMemo, useState } from 'react';
import { getDeferredInstallPrompt, isRunningAsPwa, setDeferredInstallPrompt, type BeforeInstallPromptEvent } from '@/totem/public/pwa';
import { appLogger } from '@/utils/logger';

export function PwaInstallButton({ label = 'Instalar Totem (Recomendado)' }: { label?: string }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const installed = useMemo(() => isRunningAsPwa(), []);

  useEffect(() => {
    if (!window.isSecureContext) {
      // PWA install / SW are blocked on non-secure contexts.
      // (localhost over http is OK; https with invalid cert may not be.)
      appLogger.warn('[PWA] Contexto não seguro: instalação pode não estar disponível.');
    }

    // Reaproveita prompt salvo (ex.: navegação entre /f/:slug e /f/:slug/app)
    const cached = getDeferredInstallPrompt();
    if (cached && !deferred) {
      setDeferred(cached);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      const ev = e as BeforeInstallPromptEvent;
      setDeferredInstallPrompt(ev);
      setDeferred(ev);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (installed) return null;
  if (!deferred) return null;

  const onClick = async () => {
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setDeferredInstallPrompt(null);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
    >
      {label}
    </button>
  );
}
