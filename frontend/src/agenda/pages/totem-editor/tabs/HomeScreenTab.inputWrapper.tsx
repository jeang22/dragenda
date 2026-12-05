import React from 'react';

// --- Novos Componentes Visuais Refinados ---

export function InputLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block text-xs font-bold uppercase tracking-widest text-slate-500 mb-2 ml-1">
      {children} {required && <span className="text-rose-500">*</span>}
    </label>
  );
}
// Pequeno wrapper interno apenas para simplificar o código repetitivo no tema
export function InputWrapper({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <InputLabel>{label}</InputLabel>
      {children}
    </div>
  );
}
