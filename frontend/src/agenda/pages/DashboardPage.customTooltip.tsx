

export function currencyBRL(value: number) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(safe);
}
export function CustomTooltip({ active, payload, label, type = 'bar' }: any) {
  if (active && payload && payload.length) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3 z-50">
        {type === 'bar' && <p className="mb-1 text-xs font-medium text-slate-500">{label}</p>}
        <p className="text-sm font-bold text-slate-900">
          {type === 'bar' 
            ? currencyBRL(payload[0].value) 
            : `${payload[0].name}: ${payload[0].value}x`}
        </p>
      </div>
    );
  }
  return null;
}
