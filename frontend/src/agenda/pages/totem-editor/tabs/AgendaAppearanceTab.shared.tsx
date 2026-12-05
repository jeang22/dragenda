import React from 'react';

// --- Helpers de Lógica (Mantidos 100%) ---

export function normalizeMediaUrlToSave(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('data:')) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) return value;
  return '';
}
// --- Componentes de UI Clean Humanizado ---

export function InputLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500 mb-2 ml-1">
      {children}
    </label>
  );
}
export function ColorControl({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <div className="group relative h-12 w-full bg-white border border-slate-200 rounded-xl px-3 flex items-center gap-3 transition-all focus-within:ring-4 focus-within:ring-indigo-500/10 focus-within:border-indigo-500">
      <div className="relative h-7 w-7 shrink-0 rounded-lg overflow-hidden border border-slate-200 shadow-inner cursor-pointer">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute -inset-2 h-12 w-12 cursor-pointer border-none p-0 opacity-0 z-10"
        />
        <div className="absolute inset-0 w-full h-full" style={{ backgroundColor: value }} />
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent outline-none text-slate-700 text-sm font-bold font-mono uppercase tracking-wider"
      />
    </div>
  );
}
