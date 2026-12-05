import { Star, ExternalLink, Scissors, Users } from 'lucide-react';

// --- SUBCOMPONENTES ---

export function MetricCard({ title, value, subValue, icon }: any) {
  return (
    <div className="group rounded-2xl sm:rounded-3xl border border-slate-200/60 bg-white p-4 sm:p-6 shadow-sm transition-all hover:shadow-md w-full">
      <div className="flex items-start justify-between w-full">
        <div className="space-y-1.5 sm:space-y-2 min-w-0 flex-1">
          <p className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">{title}</p>
          <h4 className="text-2xl sm:text-3xl font-bold text-slate-900 truncate">{value}</h4>
          <p className="text-[10px] sm:text-sm font-medium text-slate-500 truncate">{subValue}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-2 sm:p-2.5 group-hover:bg-white group-hover:shadow-inner transition-colors shrink-0 ml-2">
          {icon}
        </div>
      </div>
    </div>
  );
}
export function FeedbackListItem({ customer, rating, service, staff, comment, isGoogle }: any) {
  return (
    <div className="p-4 sm:p-6 hover:bg-slate-50/50 transition-all w-full">
      <div className="flex items-start justify-between mb-3 gap-3 w-full">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <div className="h-10 w-10 sm:h-10 sm:w-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-600 shrink-0">
            {customer.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-bold text-slate-900 truncate">{customer}</h4>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="flex shrink-0">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`h-3 w-3 ${i < rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
                ))}
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-tighter truncate">Via {isGoogle ? 'Google' : 'Interno'}</span>
            </div>
          </div>
        </div>
        {isGoogle && <ExternalLink className="h-4 w-4 text-blue-500 shrink-0" />}
      </div>
      
      <p className="text-xs sm:text-sm text-slate-600 italic mb-3 w-full line-clamp-3">"{comment}"</p>
      
      <div className="flex flex-wrap items-center gap-2 sm:gap-4 w-full">
        <span className="flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded-md max-w-[150px] sm:max-w-[200px] truncate">
          <Scissors className="h-3 w-3 shrink-0" /> <span className="truncate">{service}</span>
        </span>
        <span className="flex items-center gap-1.5 text-[10px] sm:text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded-md max-w-[150px] sm:max-w-[200px] truncate">
          <Users className="h-3 w-3 shrink-0" /> <span className="truncate">{staff}</span>
        </span>
      </div>
    </div>
  );
}
export function RatingBar({ star, percent, color }: any) {
  return (
    <div className="flex items-center gap-3 w-full">
      <span className="text-xs sm:text-sm font-bold text-slate-600 w-3 sm:w-4 text-right shrink-0">{star}</span>
      <Star className="h-3 w-3 sm:h-3 sm:w-3 fill-amber-400 text-amber-400 shrink-0" />
      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full`} style={{ width: `${percent}%` }} />
      </div>
      <span className="text-[10px] sm:text-xs font-bold text-slate-400 w-6 sm:w-8 text-right shrink-0">{percent}%</span>
    </div>
  );
}
