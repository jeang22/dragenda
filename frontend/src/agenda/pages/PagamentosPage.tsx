import React from 'react';
import MercadoPagoConnect from '@/components/agenda/MercadoPagoConnect';

export function PagamentosPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--panel-text-color)]">Pagamentos</h1>
        <p className="mt-1 text-sm text-[var(--panel-text-muted)]">Conecte sua conta do Mercado Pago</p>
      </div>

      <MercadoPagoConnect />
    </div>
  );
}
