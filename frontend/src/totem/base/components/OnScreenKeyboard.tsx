import { useEffect, useMemo, useRef, useState } from 'react';

type KeyboardMode = 'text' | 'numeric';

type ActiveEl = HTMLInputElement | HTMLTextAreaElement;

function isEditableTarget(el: any): el is ActiveEl {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;

  if (el.disabled) return false;
  if (el.readOnly) return false;

  if (tag === 'INPUT') {
    const type = String((el as HTMLInputElement).type || '').toLowerCase();
    // Não faz sentido abrir teclado para esses.
    if (type === 'checkbox' || type === 'radio' || type === 'button' || type === 'submit' || type === 'file' || type === 'range') {
      return false;
    }
  }

  return true;
}

function detectMode(el: ActiveEl): KeyboardMode {
  const inputMode = (el as any).inputMode ? String((el as any).inputMode).toLowerCase() : '';
  if (inputMode === 'numeric' || inputMode === 'decimal') return 'numeric';

  if ((el as HTMLInputElement).type) {
    const type = String((el as HTMLInputElement).type || '').toLowerCase();
    if (type === 'number' || type === 'tel') return 'numeric';
  }

  return 'text';
}

function setNativeValue(el: ActiveEl, value: string) {
  const proto = Object.getPrototypeOf(el);
  const desc = Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc?.set) desc.set.call(el, value);
  else (el as any).value = value;
}

function dispatchInput(el: ActiveEl) {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function insertText(el: ActiveEl, text: string) {
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : el.value.length;

  const next = el.value.slice(0, start) + text + el.value.slice(end);
  setNativeValue(el, next);
  dispatchInput(el);

  try {
    const caret = start + text.length;
    el.setSelectionRange(caret, caret);
  } catch {
    // ignore
  }
}

function backspace(el: ActiveEl) {
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : el.value.length;

  if (start !== end) {
    const next = el.value.slice(0, start) + el.value.slice(end);
    setNativeValue(el, next);
    dispatchInput(el);
    try {
      el.setSelectionRange(start, start);
    } catch {
      // ignore
    }
    return;
  }

  if (start <= 0) return;
  const next = el.value.slice(0, start - 1) + el.value.slice(end);
  setNativeValue(el, next);
  dispatchInput(el);
  try {
    const caret = start - 1;
    el.setSelectionRange(caret, caret);
  } catch {
    // ignore
  }
}

function clearValue(el: ActiveEl) {
  setNativeValue(el, '');
  dispatchInput(el);
  try {
    el.setSelectionRange(0, 0);
  } catch {
    // ignore
  }
}

export function OnScreenKeyboard() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<KeyboardMode>('text');
  const [shift, setShift] = useState(false);

  const activeRef = useRef<ActiveEl | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFocusIn = (e: any) => {
      const target = e?.target;
      if (!isEditableTarget(target)) return;
      activeRef.current = target;
      setMode(detectMode(target));
      setOpen(true);
    };

    const onFocusOut = () => {
      // Pequeno delay para não fechar ao clicar em elementos internos.
      window.setTimeout(() => {
        const el = document.activeElement;
        if (isEditableTarget(el)) {
          activeRef.current = el;
          setMode(detectMode(el));
          setOpen(true);
          return;
        }
        setOpen(false);
        activeRef.current = null;
        setShift(false);
      }, 0);
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
        activeRef.current = null;
        setShift(false);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const textRows = useMemo(
    () => [
      ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
      ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
      ['⇧', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '⌫'],
      ['123', '@', '.', '-', '_'],
      ['␣', 'OK'],
    ],
    []
  );

  const numericRows = useMemo(
    () => [
      ['1', '2', '3'],
      ['4', '5', '6'],
      ['7', '8', '9'],
      [',', '0', '.'],
      ['⌫', 'Limpar', 'OK'],
    ],
    []
  );

  if (!open) return null;

  const rows = mode === 'numeric' ? numericRows : textRows;

  const press = (key: string) => {
    const el = activeRef.current;
    if (!el) return;

    try {
      el.focus();
    } catch {
      // ignore
    }

    if (key === 'OK') {
      setOpen(false);
      setShift(false);
      try {
        el.blur();
      } catch {
        // ignore
      }
      activeRef.current = null;
      return;
    }

    if (key === '⌫') {
      backspace(el);
      return;
    }

    if (key === 'Limpar') {
      clearValue(el);
      return;
    }

    if (key === '⇧') {
      setShift((s) => !s);
      return;
    }

    if (key === '123') {
      setMode((m) => (m === 'numeric' ? 'text' : 'numeric'));
      setShift(false);
      return;
    }

    if (key === '␣') {
      insertText(el, ' ');
      return;
    }

    const out = shift ? key.toUpperCase() : key;
    insertText(el, out);

    // shift volta ao normal após 1 tecla (comportamento mais previsível em totem)
    if (shift && key.length === 1) setShift(false);
  };

  return (
    <div
      ref={rootRef}
      className="fixed inset-x-0 bottom-0 z-[9999] select-none"
      onPointerDown={(e) => {
        // Evita perder foco do input ao clicar no teclado.
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="mx-auto max-w-5xl px-3 pb-3">
        <div className="rounded-2xl border border-white/10 bg-slate-900/95 backdrop-blur-md shadow-2xl">
          <div className="px-4 py-2 text-xs text-white/70 flex items-center justify-between">
            <div>{mode === 'numeric' ? 'Teclado numérico' : 'Teclado'}</div>
            <button
              type="button"
              className="px-3 py-1 rounded-lg bg-white/10 text-white/80"
              onClick={() => {
                const el = activeRef.current;
                setOpen(false);
                setShift(false);
                activeRef.current = null;
                try {
                  el?.blur();
                } catch {
                  // ignore
                }
              }}
            >
              Fechar
            </button>
          </div>

          <div className="px-3 pb-3 space-y-2">
            {rows.map((row, idx) => (
              <div key={idx} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
                {row.map((key) => {
                  const isWide = key === '␣';
                  const isAction = key === 'OK' || key === '⌫' || key === '⇧' || key === '123' || key === 'Limpar';
                  const label = key === '␣' ? 'Espaço' : key;

                  return (
                    <button
                      key={key}
                      type="button"
                      className={
                        `h-12 rounded-xl text-base font-semibold ` +
                        (isAction ? 'bg-white/15 text-white' : 'bg-white/10 text-white') +
                        ' active:bg-white/20'
                      }
                      style={isWide ? ({ gridColumn: `span ${Math.min(row.length, 3)}` } as any) : undefined}
                      onClick={() => press(key)}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
