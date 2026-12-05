import { Check, Copy } from 'lucide-react';
import React from 'react';

// --- Componentes Visuais Auxiliares ---

export const StatusBadge = ({ status }: { status: string }) => {
  const config = {
    online: {
      className: 'bg-emerald-50 text-emerald-700 border-emerald-100 ring-emerald-600/20',
      label: 'Online',
      dot: 'bg-emerald-500'
    },
    offline: {
      className: 'bg-rose-50 text-rose-700 border-rose-100 ring-rose-600/20',
      label: 'Offline',
      dot: 'bg-rose-500'
    },
    maintenance: {
      className: 'bg-amber-50 text-amber-700 border-amber-100 ring-amber-600/20',
      label: 'Manutenção',
      dot: 'bg-amber-500'
    },
  };

  const current = config[status as keyof typeof config] || config.offline;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ring-1 ring-inset ${current.className}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${current.dot} animate-pulse`} />
      {current.label}
    </span>
  );
};
export const CopyField = ({ label, value, onCopy, isCopied, masked = false, actionLabel = "Copiar" }: any) => (
  <div className="group relative w-full">
    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 block pl-1">
      {label}
    </label>
    <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1 pr-1.5 transition-all group-hover:border-slate-300 group-hover:bg-white min-h-[44px]">
      <div className={`flex-1 px-3 py-2 text-xs sm:text-sm font-mono truncate ${masked ? 'text-slate-400 tracking-widest' : 'text-slate-600'}`}>
        {value || '—'}
      </div>
      <button
        onClick={onCopy}
        disabled={!value || value === '—'}
        className="w-10 h-10 flex items-center justify-center hover:bg-slate-200 text-slate-500 hover:text-slate-900 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
        title={actionLabel}
        aria-label={actionLabel}
      >
        {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  </div>
);
// --- Componentes Menores ---

export const StatCard = ({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: 'slate' | 'emerald' | 'rose' | 'amber' }) => {
    const styles = {
        slate: 'bg-white border-slate-200 text-slate-600',
        emerald: 'bg-emerald-50 border-emerald-100 text-emerald-700',
        rose: 'bg-rose-50 border-rose-100 text-rose-700',
        amber: 'bg-amber-50 border-amber-100 text-amber-700',
    };

    const iconColors = {
        slate: 'text-slate-400',
        emerald: 'text-emerald-500',
        rose: 'text-rose-500',
        amber: 'text-amber-500',
    }

    return (
        <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-0 ${styles[color]} w-full`}>
            <div>
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider opacity-80 mb-0.5 sm:mb-1 truncate">{label}</p>
                <span className="text-2xl sm:text-3xl font-bold text-slate-900">{value}</span>
            </div>
            <div className={`hidden sm:flex w-10 h-10 sm:w-12 sm:h-12 rounded-xl items-center justify-center bg-white/50 ${iconColors[color]}`}>
                {React.cloneElement(icon as React.ReactElement, { className: "w-5 h-5 sm:w-6 sm:h-6" })}
            </div>
        </div>
    )
}
