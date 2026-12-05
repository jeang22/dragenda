import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react';

// --- Componentes de UI Modernizados ---

export function StickySaveBar({ hasChanges, isSaving, onSave }: { hasChanges: boolean; isSaving: boolean; onSave: () => void }) {
  return (
    <div className="sticky top-0 z-30 mb-8 -mx-1">
      <div className="bg-white/80 backdrop-blur-md rounded-2xl border border-slate-200/60 p-4 shadow-lg shadow-slate-200/20 flex flex-col sm:flex-row items-center justify-between gap-4 transition-all duration-300">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-xl transition-colors duration-500 ${hasChanges ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'}`}>
            {hasChanges ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 truncate">Configuração de Avaliação</h3>
            <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              {hasChanges ? 'Você possui alterações pendentes' : 'As configurações estão salvas'}
            </p>
          </div>
        </div>
        <button
          onClick={onSave}
          disabled={!hasChanges || isSaving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold shadow-xl shadow-slate-200 hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Sincronizando...</span>
            </>
          ) : (
            <>
              <Save size={18} />
              <span>Salvar Alterações</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
export function ToggleCard({
  checked,
  onChange,
  title,
  description,
  icon: Icon,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  description: string;
  icon: any;
}) {
  return (
    <label 
      className={`group relative flex items-start gap-4 p-5 rounded-2xl border-2 transition-all duration-200 cursor-pointer 
        ${checked 
          ? 'border-indigo-600 bg-indigo-50/30 shadow-sm' 
          : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50'
        }`}
    >
      <div className={`mt-0.5 p-2 rounded-xl transition-colors duration-200 
        ${checked ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100' : 'bg-slate-100 text-slate-400 group-hover:text-slate-500'}`}>
        <Icon size={18} strokeWidth={checked ? 2.5 : 2} />
      </div>
      
      <div className="flex-1 min-w-0 pr-8">
        <div className={`text-sm font-bold transition-colors ${checked ? 'text-indigo-900' : 'text-slate-700'}`}>
          {title}
        </div>
        <div className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</div>
      </div>

      <div className="absolute right-5 top-5">
        <div className={`flex h-6 w-11 items-center rounded-full transition-colors duration-300
          ${checked ? 'bg-indigo-600' : 'bg-slate-200'}`}>
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="sr-only"
          />
          <div className={`h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ease-in-out shadow-sm
            ${checked ? 'translate-x-6' : 'translate-x-1'}`} 
          />
        </div>
      </div>
    </label>
  );
}
