import { useState } from 'react';
import { Calendar as CalendarIcon } from 'lucide-react';

// --- Shared UI Components ---

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-2xl border border-slate-200/60 shadow-sm w-full ${className}`}>
      {children}
    </div>
  );
}
export function DateRangeControls() {
  const today = new Date();
  const yyyy = String(today.getFullYear());
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const todayStr = `${yyyy}-${mm}-${dd}`;

  const [start, setStart] = useState(todayStr);
  const [end, setEnd] = useState(todayStr);

  return (
    <Card className="p-4 w-full">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 w-full">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider pl-1 sm:pl-0">Período</span>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="flex-1 sm:flex-none rounded-xl border border-slate-200 bg-slate-50 px-3 min-h-[44px] sm:min-h-[36px] text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-full sm:w-auto"
            />
            <span className="text-slate-400 text-sm px-1">até</span>
            <input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="flex-1 sm:flex-none rounded-xl border border-slate-200 bg-slate-50 px-3 min-h-[44px] sm:min-h-[36px] text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-full sm:w-auto"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setStart(todayStr);
            setEnd(todayStr);
          }}
          className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-white border border-slate-200 px-4 min-h-[44px] sm:min-h-[36px] text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all active:scale-95 shadow-sm shrink-0"
        >
          <CalendarIcon className="h-4 w-4" />
          Hoje
        </button>
      </div>
    </Card>
  );
}
