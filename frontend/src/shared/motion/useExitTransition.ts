import { useEffect, useState } from 'react';

/** Mantém o overlay montado durante a animação de saída. `closing` = está saindo. */
export function useExitTransition(open: boolean, ms = 120) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return; }
    const t = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(t);
  }, [open, ms]);
  return { mounted: open || mounted, closing: !open && mounted };
}
