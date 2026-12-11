/** Skeletons do site público: ocupam o lugar da seção até o dado dela chegar. */
const Bar = ({ className = '' }: { className?: string }) => <div className={`rounded-full bg-slate-200/80 animate-pulse ${className}`} />;

export function HeroSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <header className="sticky top-0 z-50 bg-white border-b border-slate-100 h-16 lg:h-20 flex items-center justify-between px-6">
        <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-slate-200/80 animate-pulse" /><Bar className="h-5 w-32" /></div>
        <div className="w-11 h-11 rounded-full bg-slate-200/80 animate-pulse" />
      </header>
      <section className="min-h-[50vh] lg:min-h-[85vh] flex items-center bg-white">
        <div className="max-w-6xl w-full mx-auto px-6 space-y-5 py-8">
          <Bar className="h-7 w-40" />
          <Bar className="h-12 lg:h-16 w-11/12 max-w-xl rounded-2xl" />
          <Bar className="h-12 lg:h-16 w-2/3 max-w-md rounded-2xl" />
          <Bar className="h-5 w-full max-w-lg" />
          <Bar className="h-14 w-full sm:w-56 mt-4" />
        </div>
      </section>
    </div>
  );
}

export function ServiceListSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Carregando serviços">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-white rounded-[1.5rem] sm:rounded-[2rem] border border-slate-100 p-4 sm:p-5 flex gap-4 items-center">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-slate-200/80 animate-pulse shrink-0" />
          <div className="flex-1 space-y-3"><Bar className="h-4 w-2/3" /><Bar className="h-3 w-1/2" /><Bar className="h-7 w-24 rounded-lg" /></div>
        </div>
      ))}
    </div>
  );
}

export function TeamSkeleton() {
  return (
    <section className="py-16 lg:py-24 bg-white border-t border-slate-100" aria-busy="true" aria-label="Carregando equipe">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col items-center gap-4 mb-12"><Bar className="h-6 w-32" /><Bar className="h-10 w-64 rounded-2xl" /></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-[2rem] border border-slate-100 p-8 flex flex-col items-center gap-4">
              <div className="w-32 h-32 rounded-full bg-slate-200/80 animate-pulse" /><Bar className="h-5 w-32" /><Bar className="h-5 w-20" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
