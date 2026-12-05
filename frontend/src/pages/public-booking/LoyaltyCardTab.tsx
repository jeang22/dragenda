import { useEffect, useState } from 'react';
import { Gift, Check } from 'lucide-react';
import { apiCall } from '@/utils/api';
import { formatDateTimeBR } from '@/pages/public-booking/format';

export type PublicLoyaltyCard = { stamps: number; balance: number; available: boolean; remaining: number; stampsRequired: number; stampDates: string[] };
type PublicLoyalty = { enabled: boolean; rewardServiceKey?: string | null; card?: PublicLoyaltyCard | null };

/** Cartão fidelidade do cliente logado; null enquanto carrega ou se a barbearia não usa. */
export function usePublicLoyalty(companyId: string, token: string | null | undefined): PublicLoyalty | null {
  const [data, setData] = useState<PublicLoyalty | null>(null);
  useEffect(() => {
    setData(null);
    const cid = String(companyId || '').trim();
    if (!cid || !token) return;
    let alive = true;
    apiCall<{ success: boolean } & PublicLoyalty>({
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/loyalty/me`,
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => {
        if (alive && r?.enabled) setData({ enabled: true, rewardServiceKey: r.rewardServiceKey ?? null, card: r.card ?? null });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [companyId, token]);
  return data;
}

export function LoyaltyCardTab({ loyalty, rewardName }: { loyalty: PublicLoyalty; rewardName: string }) {
  const card = loyalty.card;
  if (!card) return <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-500 text-center">Cadastre seu telefone para usar o cartão fidelidade.</div>;
  const filled = Math.min(card.balance, card.stampsRequired);
  const recent = card.stampDates.slice(-filled).reverse();
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl border border-rose-100 bg-rose-50/40">
        <div className="grid grid-cols-5 gap-2" role="img" aria-label={`${filled} de ${card.stampsRequired} carimbos`}>
          {Array.from({ length: card.stampsRequired }, (_, i) => (
            <div
              key={i}
              className={`aspect-square rounded-full flex items-center justify-center border-2 ${i < filled ? 'bg-rose-500 border-rose-500 text-white' : 'border-dashed border-rose-200 bg-white'}`}
            >
              {i < filled ? <Check size={16} /> : null}
            </div>
          ))}
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-700 text-center">
          {card.available ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-700">
              <Gift size={14} /> Recompensa disponível: {rewardName} grátis!
            </span>
          ) : (
            <>
              Faltam {card.remaining} para seu {rewardName} grátis
            </>
          )}
        </p>
        {card.available ? <p className="mt-1 text-xs text-slate-500 text-center">Avise no seu próximo atendimento.</p> : null}
      </div>
      {recent.length > 0 ? (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Carimbos</p>
          <ul className="space-y-1.5">
            {recent.map((iso) => (
              <li key={iso} className="text-xs text-slate-500 flex items-center gap-2">
                <Check size={12} className="text-rose-400" /> {formatDateTimeBR(iso).date}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
