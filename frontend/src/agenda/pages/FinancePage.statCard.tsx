import { ArrowUpRight, ArrowDownRight } from 'lucide-react';

// --- Componentes Atômicos de UI ---

export const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl border border-slate-200/70 shadow-sm overflow-hidden w-full ${className}`}>
    {children}
  </div>
);
export const StatCard = ({ label, value, subtext, icon: Icon, trend }: any) => (
  <Card className="p-5 sm:p-6 transition-all duration-300 hover:shadow-md hover:border-slate-300/80 group w-full">
    <div className="flex items-start justify-between">
      <div className="space-y-2 sm:space-y-3 min-w-0 flex-1">
        <span className="text-xs sm:text-sm font-medium text-slate-500 group-hover:text-slate-600 transition-colors truncate block">{label}</span>
        <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight truncate">{value}</h3>
        <div className="flex items-center gap-1.5">
          {trend === 'up' && <div className="flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-50 shrink-0"><ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600" /></div>}
          {trend === 'down' && <div className="flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-rose-50 shrink-0"><ArrowDownRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-600" /></div>}
          <span className="text-[10px] sm:text-xs text-slate-500 font-medium truncate">{subtext}</span>
        </div>
      </div>
      <div className={`p-3 sm:p-3.5 rounded-2xl transition-colors shrink-0 ml-3
        ${trend === 'up' ? 'bg-emerald-50/50 text-emerald-600 group-hover:bg-emerald-100' : 
          trend === 'down' ? 'bg-rose-50/50 text-rose-600 group-hover:bg-rose-100' : 
          'bg-indigo-50/50 text-indigo-600 group-hover:bg-indigo-100'}`}>
        <Icon size={20} className="sm:w-[22px] sm:h-[22px]" strokeWidth={2} />
      </div>
    </div>
  </Card>
);
