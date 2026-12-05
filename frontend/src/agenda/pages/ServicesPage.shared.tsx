

// --- Utilitários de Lógica (Mantidos Intactos) ---
export function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `s_${Date.now()}_${Math.floor(Math.random() * 1e9)}`;
  }
}
export function moneyToNumber(raw: string) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const normalized = s.replace(/\./g, '').replace(',', '.').replace(/[^0-9.\-]/g, '');
  const v = Number(normalized);
  return Number.isFinite(v) ? v : null;
}
export function percentToNumber(raw: string) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const normalized = s.replace(',', '.').replace(/[^0-9.\-]/g, '');
  const v = Number(normalized);
  return Number.isFinite(v) ? v : null;
}
// --- Componentes Visuais (Ícones SVG Inline) ---
export const Icons = {
  Plus: () => <svg width="24" height="24" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>,
  X: () => <svg width="24" height="24" className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>,
  Image: () => <svg width="24" height="24" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>,
  Edit: () => <svg width="24" height="24" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>,
  Check: () => <svg width="24" height="24" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>,
  Upload: () => <svg width="24" height="24" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
};
