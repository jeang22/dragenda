import { Skeleton } from '@/design-system';

/** Fallback de rota: espelha cabeçalho + cards + lista, com barra de progresso no topo. */
export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Carregando" className="motion-fade space-y-6">
      <div className="motion-progress" aria-hidden="true" />
      <div className="space-y-2">
        <Skeleton width={220} height={28} radius={8} />
        <Skeleton width={320} height={14} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={96} radius={12} />
        ))}
      </div>
      <Skeleton height={280} radius={12} />
    </div>
  );
}
