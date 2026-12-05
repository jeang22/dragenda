import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Stamp } from 'lucide-react';

import { getAgendaServices, type AgendaService } from '@/agenda/services/agendaServices.service';
import { getAgendaLoyaltySettings, saveAgendaLoyaltySettings } from '@/agenda/services/agendaLoyalty.service';
import { appLogger } from '@/utils/logger';

const inputCls =
  'w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none';
const labelCls = 'text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wide ml-1';

/** Configuração do cartão fidelidade virtual (carimbo por atendimento fechado). */
export function LoyaltySettingsCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [services, setServices] = useState<AgendaService[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [stamps, setStamps] = useState('10');
  const [eligible, setEligible] = useState<string[]>([]);
  const [reward, setReward] = useState('');
  const [allowCoupon, setAllowCoupon] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const [resp, list] = await Promise.all([getAgendaLoyaltySettings(), getAgendaServices()]);
        const s = resp?.settings;
        setServices(list);
        if (s) {
          setEnabled(s.enabled);
          setStamps(String(s.stampsRequired));
          setEligible(s.eligibleServiceKeys);
          setReward(s.rewardServiceKey || '');
          setAllowCoupon(s.allowCouponWithLoyalty);
        }
      } catch (e) {
        appLogger.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toggleEligible = (id: string) => setEligible((cur) => (cur.includes(id) ? cur.filter((k) => k !== id) : [...cur, id]));

  const save = async () => {
    const n = Math.round(Number(stamps));
    if (!Number.isFinite(n) || n < 2 || n > 50) return toast.error('Carimbos para ganhar: entre 2 e 50.');
    if (enabled && !reward) return toast.error('Escolha o serviço de recompensa.');
    setSaving(true);
    try {
      await saveAgendaLoyaltySettings({ enabled, stampsRequired: n, eligibleServiceKeys: eligible, rewardServiceKey: reward || null, allowCouponWithLoyalty: allowCoupon });
      toast.success('Cartão fidelidade salvo.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar cartão fidelidade'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 shadow-sm overflow-hidden w-full">
      <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 truncate">
          <Stamp className="h-4 w-4 text-indigo-600 shrink-0" />
          Cartão fidelidade
        </h3>
      </div>
      <div className="p-4 sm:p-6 space-y-4 w-full">
        <div className="flex items-center justify-between gap-3 w-full">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Carimbo a cada atendimento</p>
            <p className="text-[10px] sm:text-xs text-slate-500">O cliente vê o cartão na conta dele no seu site.</p>
          </div>
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => setEnabled((v) => !v)}
            aria-pressed={enabled}
            className={`min-h-[40px] px-3 sm:px-4 rounded-xl text-[10px] sm:text-xs font-bold border transition-all active:scale-95 disabled:opacity-50 shrink-0 ${
              enabled ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {enabled ? 'Ativado' : 'Desativado'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="loyalty-stamps" className={labelCls}>Carimbos para ganhar</label>
          <input id="loyalty-stamps" value={stamps} onChange={(e) => setStamps(e.target.value)} inputMode="numeric" disabled={loading} className={inputCls} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="loyalty-reward" className={labelCls}>Recompensa (serviço grátis)</label>
          <select id="loyalty-reward" value={reward} onChange={(e) => setReward(e.target.value)} disabled={loading} className={inputCls}>
            <option value="">Escolha um serviço</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <p className="text-[10px] text-slate-400 ml-1">O desconto vale até o valor do serviço feito no dia. Produtos não entram.</p>
        </div>

        <fieldset className="space-y-1.5">
          <legend className={labelCls}>Serviços que dão carimbo</legend>
          <p className="text-[10px] text-slate-400 ml-1">Nenhum marcado = todos dão carimbo.</p>
          <div className="max-h-40 overflow-y-auto space-y-1 pt-1">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm text-slate-700 min-h-[32px] px-1 cursor-pointer">
                <input type="checkbox" checked={eligible.includes(s.id)} onChange={() => toggleEligible(s.id)} disabled={loading} className="h-4 w-4 accent-indigo-600" />
                <span className="truncate">{s.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex items-start gap-2 text-sm text-slate-700 cursor-pointer">
          <input type="checkbox" checked={allowCoupon} onChange={(e) => setAllowCoupon(e.target.checked)} disabled={loading} className="h-4 w-4 mt-0.5 accent-indigo-600" />
          <span>
            Cupom vale junto com a recompensa
            <span className="block text-[10px] text-slate-400">O % do cupom incide sobre o que sobrar.</span>
          </span>
        </label>

        <button
          type="button"
          disabled={loading || saving}
          onClick={() => void save()}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-md shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : 'Salvar cartão fidelidade'}
        </button>
      </div>
    </div>
  );
}
