import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { companySettingGet, companySettingUpsert } from '@/domains/company/companySettingsApi';
import { getAgendaKanban, PRICE_MODE_CHANGE_EVENT, type PriceMode } from '@/agenda/services/agendaWhatsAppInbox.service';
import { QUOTE_DEPOSIT_SETTING_KEY, type DepositSettings } from '@/agenda/services/agendaQuotes.service';
import { useAgendaUi } from '@/agenda/ui/AgendaUiContext';

const field = 'w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm';
const EMPTY: DepositSettings = { enabled: false, valueType: 'percent', value: 30, mode: 'manual', pixKey: '' };

/** Sinal dos orçamentos: se cobra, quanto, e se a confirmação é manual (dono) ou automática (Pix do Mercado Pago). */
export function QuoteDepositCard() {
  const { profile } = useAgendaUi();
  const [mode, setMode] = useState<PriceMode | null>(null);
  const [s, setS] = useState<DepositSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadMode = () => getAgendaKanban({ modeOnly: true }).then((r) => setMode(r.mode)).catch(() => undefined);
    void loadMode();
    window.addEventListener(PRICE_MODE_CHANGE_EVENT, loadMode);
    companySettingGet<Partial<DepositSettings>>(QUOTE_DEPOSIT_SETTING_KEY)
      .then((r) => setS({ ...EMPTY, ...(r.value || {}) }))
      .catch(() => setS(EMPTY));
    return () => window.removeEventListener(PRICE_MODE_CHANGE_EVENT, loadMode);
  }, []);

  if (profile.key === 'barbearia' || !mode || mode === 'fixo' || !s) return null;

  const save = async () => {
    if (s.enabled && s.mode === 'manual' && !String(s.pixKey || '').trim()) return toast.error('Informe a chave Pix para o sinal manual.');
    if (s.enabled && !(s.value > 0)) return toast.error('Informe o valor do sinal.');
    setSaving(true);
    try {
      await companySettingUpsert(QUOTE_DEPOSIT_SETTING_KEY, { ...s, pixKey: String(s.pixKey || '').trim() });
      toast.success('Sinal salvo.');
    } catch {
      toast.error('Erro ao salvar o sinal');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/60 p-4 sm:p-6 w-full space-y-3">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-bold text-slate-900">Sinal dos orçamentos</span>
          <span className="block text-xs text-slate-500">O horário fica reservado até o sinal ser confirmado.</span>
        </span>
        <input type="checkbox" className="h-5 w-5" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} />
      </label>

      {s.enabled && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-slate-600">Tipo
              <select className={field} value={s.valueType} onChange={(e) => setS({ ...s, valueType: e.target.value as DepositSettings['valueType'] })}>
                <option value="percent">% do orçamento</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">{s.valueType === 'percent' ? 'Percentual' : 'Valor (R$)'}
              <input className={field} type="number" min={0} max={s.valueType === 'percent' ? 100 : undefined} step={s.valueType === 'percent' ? 1 : 0.01} value={s.value} onChange={(e) => setS({ ...s, value: Number(e.target.value) })} />
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-600">Confirmação
            <select className={field} value={s.mode} onChange={(e) => setS({ ...s, mode: e.target.value as DepositSettings['mode'] })}>
              <option value="manual">Manual — cliente paga na sua chave Pix e você confirma</option>
              <option value="auto">Automática — Pix do Mercado Pago confirma sozinho</option>
            </select>
          </label>
          {s.mode === 'auto' && (
            <p className="ui-alert text-xs text-slate-600">
              Precisa da sua conta do Mercado Pago conectada em <strong>Pagamentos</strong>. Sem ela, o bot passa a chave Pix abaixo e você confirma manualmente.
            </p>
          )}
          <label className="block text-xs font-medium text-slate-600">Chave Pix{s.mode === 'manual' ? '' : ' (reserva, se o automático falhar)'}
            <input className={field} maxLength={140} value={s.pixKey || ''} onChange={(e) => setS({ ...s, pixKey: e.target.value })} />
          </label>
        </>
      )}

      <button type="button" onClick={() => void save()} disabled={saving} className="ui-btn min-h-[44px] w-full rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
        Salvar
      </button>
    </div>
  );
}
