

export const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full ${className}`}>{children}</div>
);
export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'slate',
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: any;
  tone?: 'slate' | 'green' | 'red' | 'amber' | 'indigo';
}) {
  const toneClass =
    tone === 'green'
      ? 'bg-emerald-50 text-emerald-700'
      : tone === 'red'
        ? 'bg-rose-50 text-rose-700'
        : tone === 'amber'
          ? 'bg-amber-50 text-amber-700'
          : tone === 'indigo'
            ? 'bg-indigo-50 text-indigo-700'
            : 'bg-slate-50 text-slate-700';

  return (
    <Card className="p-4 sm:p-5 w-full">
      <div className="flex items-start justify-between gap-3 sm:gap-4 w-full">
        <div className="min-w-0 flex-1 w-full">
          <div className="text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">{title}</div>
          <div className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 truncate">{value}</div>
          {subtitle ? <div className="mt-1 text-[9px] sm:text-xs text-slate-500 truncate">{subtitle}</div> : null}
        </div>
        <div className={`shrink-0 p-2 sm:p-2.5 rounded-xl ${toneClass}`}>
          <Icon size={18} className="sm:w-[20px] sm:h-[20px] w-4 h-4" />
        </div>
      </div>
    </Card>
  );
}
