

// --- Componentes Atômicos de UI ---

export const FormCard = ({ title, description, children, icon: Icon }: any) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-in fade-in duration-500 w-full max-w-full">
    <div className="px-4 py-4 md:px-6 md:py-5 border-b border-slate-100 flex items-center gap-3 md:gap-4">
      {Icon && (
        <div className="p-2 md:p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
          <Icon size={20} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <h3 className="text-base md:text-lg font-bold text-slate-900 tracking-tight truncate">{title}</h3>
        {description && <p className="text-xs md:text-sm text-slate-500 font-medium truncate">{description}</p>}
      </div>
    </div>
    <div className="p-4 md:p-6 w-full">{children}</div>
  </div>
);
export const InputWrapper = ({ label, children, required, hint }: any) => (
  <div className="flex flex-col gap-1.5 w-full max-w-full">
    <label className="text-xs md:text-sm font-semibold text-slate-700 ml-1">
      {label} {required && <span className="text-rose-500">*</span>}
    </label>
    {children}
    {hint && <p className="text-[10px] md:text-xs text-slate-500 ml-1 mt-0.5">{hint}</p>}
  </div>
);
export const InputClass = "h-11 min-h-[44px] w-full max-w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 disabled:bg-slate-50 disabled:text-slate-400";
