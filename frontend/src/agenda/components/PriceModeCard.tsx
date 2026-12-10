import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { companySettingUpsert } from '@/domains/company/companySettingsApi';
import { getAgendaKanban, PRICE_MODE_CHANGE_EVENT, type PriceMode } from '@/agenda/services/agendaWhatsAppInbox.service';
import { useAgendaUi } from '@/agenda/ui/AgendaUiContext';

/** Como a empresa cobra: define se o quadro de atendimento aparece. */
export function PriceModeCard() {
  const { profile } = useAgendaUi();
  const [mode, setMode] = useState<PriceMode | null>(null);

  useEffect(() => {
    getAgendaKanban({ modeOnly: true }).then((r) => setMode(r.mode)).catch(() => toast.error('Erro ao carregar o modo de preço'));
  }, []);

  if (profile.key === 'barbearia') return null;

  const change = async (next: PriceMode) => {
    const previous = mode;
    setMode(next);
    try {
      await companySettingUpsert('agenda_price_mode', { mode: next });
      window.dispatchEvent(new Event(PRICE_MODE_CHANGE_EVENT));
      toast.success('Modo de preço salvo.');
    } catch {
      setMode(previous);
      toast.error('Erro ao salvar o modo de preço');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/60 p-4 sm:p-6 w-full space-y-2">
      <label htmlFor="price-mode" className="text-sm font-bold text-slate-900">Como você cobra</label>
      <p className="text-xs text-slate-500">Com orçamento ou misto, aparece o Quadro de atendimento no menu.</p>
      <select
        id="price-mode"
        value={mode ?? ''}
        disabled={mode === null}
        onChange={(e) => void change(e.target.value as PriceMode)}
        className="w-full min-h-[44px] px-4 bg-white border border-slate-200 rounded-xl text-sm"
      >
        <option value="fixo">Preço fixo (tabela)</option>
        <option value="orcamento">Sob orçamento</option>
        <option value="misto">Misto</option>
      </select>
    </div>
  );
}
