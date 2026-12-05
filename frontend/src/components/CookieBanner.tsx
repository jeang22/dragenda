import { useEffect, useState } from 'react';
import { LEGAL } from '@/config/legal';

const KEY = 'cookie-notice-ack';
const AUTO_HIDE_MS = 7000;

/**
 * Aviso de cookies. Só há armazenamento essencial hoje; se entrar tracking, voltar a exigir aceite explícito.
 * Não bloqueia nada: o cartão deixa os cliques passarem (só o link e o botão respondem) e some sozinho
 * ao rolar, digitar ou após alguns segundos.
 */
export function CookieBanner() {
  const [open, setOpen] = useState(() => {
    try {
      return !localStorage.getItem(KEY);
    } catch {
      return true;
    }
  });

  const accept = () => {
    try {
      localStorage.setItem(KEY, new Date().toISOString());
    } catch {
      /* sem storage: aviso reaparece */
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(accept, AUTO_HIDE_MS);
    const events = ['scroll', 'keydown', 'wheel', 'touchmove'] as const;
    for (const e of events) window.addEventListener(e, accept, { once: true, passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, accept, { capture: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div role="region" aria-label="Aviso de cookies" className="pointer-events-none fixed inset-x-3 bottom-3 z-[100] flex sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-sm">
      <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
        <p className="text-[13px] leading-snug text-slate-700">
          Usamos só armazenamento essencial (login e preferências).{' '}
          <a href={LEGAL.paths.privacidade} className="pointer-events-auto underline">
            Saiba mais
          </a>
        </p>
        <button
          type="button"
          onClick={accept}
          className="pointer-events-auto h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-[13px] font-semibold text-white hover:bg-slate-800"
        >
          Ok
        </button>
      </div>
    </div>
  );
}
