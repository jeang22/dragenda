import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useExitTransition } from '@/shared/motion/useExitTransition';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Ações fixas no rodapé (ficam visíveis com o teclado aberto no celular). */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Impede fechar (ex.: durante um envio). */
  busy?: boolean;
};

const SIZES = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' } as const;

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Diálogo acessível: folha inferior no celular, janela central no desktop. */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md', busy = false }: DialogProps) {
  const { mounted, closing } = useExitTransition(open);
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('[data-autofocus]') || panel?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, busy]);

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-6">
      <div
        className={`absolute inset-0 bg-[rgb(var(--n-950)/0.45)] ${closing ? 'motion-fade-out' : 'animate-fade-in'}`}
        onClick={() => { if (!busy) onClose(); }}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={`relative w-full ${SIZES[size]} max-h-[92dvh] sm:max-h-[86vh] flex flex-col bg-white text-slate-900 rounded-t-2xl sm:rounded-xl shadow-overlay ${closing ? 'motion-exit' : 'animate-sheet-in'}`}
      >
        <div className="sm:hidden mx-auto mt-2 h-1 w-9 rounded-full bg-slate-300" aria-hidden="true" />
        <div className="flex items-start gap-3 px-5 pt-4 pb-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-[17px] font-semibold leading-snug">{title}</h2>
            {description ? <p id={descId} className="mt-1 text-sm text-slate-600">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="-mr-2 -mt-1 ui-btn ui-btn-ghost ui-btn-icon text-slate-500"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="px-5 pb-5 overflow-y-auto overscroll-contain flex-1">{children}</div>
        {footer ? (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 py-3.5 border-t border-slate-200 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default Dialog;
