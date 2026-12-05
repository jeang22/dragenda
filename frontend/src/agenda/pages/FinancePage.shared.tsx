import { useExitTransition } from '@/shared/motion/useExitTransition';
import { X } from 'lucide-react';

export const formatBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number.isFinite(v) ? v : 0);
export const inputClass =
  'flex w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 disabled:opacity-50 disabled:bg-slate-50';
export const labelClass = 'block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5 ml-1';
export const Modal = ({ isOpen, onClose, title, subtitle, children }: { isOpen: boolean, onClose: () => void, title: string, subtitle: string, children: React.ReactNode }) => {
  const x = useExitTransition(isOpen);
  if (!x.mounted) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className={`absolute inset-0 bg-slate-900/40 backdrop-blur-sm ${x.closing ? 'motion-fade-out' : 'animate-fade-in'}`} onClick={onClose} aria-hidden="true" />
      <div className={`relative w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh] ${x.closing ? 'motion-exit' : 'animate-sheet-in'}`}>
        <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div className="min-w-0 pr-4">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 sm:p-2.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 bg-slate-100/50"
            aria-label="Fechar"
          >
            <X size={20} className="sm:w-5 sm:h-5 w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar">
          {children}
        </div>
      </div>
    </div>
  );
};
