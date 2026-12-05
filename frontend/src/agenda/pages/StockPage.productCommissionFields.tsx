import { T } from '@/agenda/profile/terms';
import { CommissionMode } from './StockPage.types';

export const InputLabel = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">
    {children} {required && <span className="text-rose-500">*</span>}
  </label>
);
export const InputField = (props: React.InputHTMLAttributes<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
  const baseClass = "w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-400";
  
  if (props.type === 'select' || (props as any).children) {
    return <select {...(props as any)} className={`${baseClass} appearance-none cursor-pointer pr-10 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%22%200%22%2020%22%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px] bg-no-repeat bg-[right_0.75rem_center]`} />;
  }
  return <input {...(props as any)} className={baseClass} />;
};
/** Comissão do profissional sobre a venda do produto (percentual ou valor fixo). */
export const ProductCommissionFields = ({
  mode,
  percent,
  fixed,
  disabled,
  onMode,
  onPercent,
  onFixed,
}: {
  mode: CommissionMode;
  percent: string;
  fixed: string;
  disabled: boolean;
  onMode: (m: CommissionMode) => void;
  onPercent: (v: string) => void;
  onFixed: (v: string) => void;
}) => (
  <div className="w-full sm:col-span-2">
    <InputLabel>{`Comissão ${T.ofProfessional}`}</InputLabel>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <InputField value={mode} onChange={(e) => onMode(e.target.value === 'fixed' ? 'fixed' : 'percent')} disabled={disabled}>
        <option value="percent">Porcentagem (%)</option>
        <option value="fixed">Valor fixo (R$)</option>
      </InputField>
      {mode === 'fixed' ? (
        <InputField value={fixed} onChange={(e) => onFixed(e.target.value)} placeholder="Ex: 10,00" inputMode="decimal" disabled={disabled} />
      ) : (
        <InputField value={percent} onChange={(e) => onPercent(e.target.value)} placeholder="Ex: 10" inputMode="decimal" disabled={disabled} />
      )}
    </div>
    <p className="mt-1 ml-1 text-[10px] sm:text-xs text-slate-400">Opcional. 0 = sem comissão.</p>
  </div>
);
