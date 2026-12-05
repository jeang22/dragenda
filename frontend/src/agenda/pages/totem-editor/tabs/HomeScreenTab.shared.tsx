

export const PLACEHOLDER_WELCOME = {
  backgroundColor: '#0f172a',
  primaryColor: '#4F46E5',
  secondaryColor: '#764ba2',
};
// --- Helpers de Lógica (Mantidos 100%) ---

export function pickColorWithDefaults(value: unknown, placeholder: string, fallback: string) {
  const v = String(value || '').trim();
  if (!v) return fallback;
  if (v.toLowerCase() === String(placeholder).toLowerCase()) return fallback;
  return v;
}
export function normalizeMediaUrlToSave(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('data:')) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) return value;
  return '';
}
export function ColorControl({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div className="group relative flex items-center h-12 w-full bg-white border border-slate-200 rounded-xl px-3 gap-3 transition-all focus-within:ring-4 focus-within:ring-indigo-500/10 focus-within:border-indigo-500">
      <div className="relative h-7 w-7 shrink-0 rounded-lg border border-slate-200 shadow-sm overflow-hidden cursor-pointer">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer scale-150"
        />
        <div className="w-full h-full" style={{ backgroundColor: value }} />
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent outline-none text-slate-700 text-sm font-mono font-bold uppercase"
      />
    </div>
  );
}
