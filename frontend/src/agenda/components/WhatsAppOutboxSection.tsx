import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  cancelWhatsAppOutboxMessage,
  getWhatsAppOutbox,
  getWhatsAppOutboxSettings,
  saveWhatsAppOutboxSettings,
  type OutboxItem,
  type OutboxSettings,
  type OutboxStatus,
} from '@/agenda/services/whatsAppOutbox.service';

const STATUS_LABEL: Record<OutboxStatus, string> = {
  PENDING: 'Na fila',
  SENDING: 'Enviando',
  SENT: 'Enviada',
  FAILED: 'Falhou',
  CANCELLED: 'Cancelada',
  EXPIRED: 'Expirada',
};

const STATUS_CLASS: Record<OutboxStatus, string> = {
  PENDING: 'ui-status-pending',
  SENDING: 'ui-status-pending',
  SENT: 'ui-status-confirmed',
  FAILED: 'ui-status-cancelled',
  CANCELLED: 'ui-status-done',
  EXPIRED: 'ui-status-done',
};

const KIND_LABEL: Record<string, string> = {
  booking_confirmation: 'Confirmação de agendamento',
  booking_confirmation_batch: 'Confirmação de agendamento',
  queue_called: 'Chamada da fila',
  waitlist_joined: 'Entrada na lista de espera',
  waitlist_cancelled: 'Saída da lista de espera',
  reminder: 'Lembrete',
  review_link: 'Pedido de avaliação',
  waitlist_offer: 'Oferta de vaga',
  waitlist_offer_no_reply: 'Oferta sem resposta',
  inactive_no_booking: 'Lembrete de retorno',
  weak_day_promo: 'Promoção de dia fraco',
  marketing: 'Campanha',
};

const REASON_LABEL: Record<string, string> = {
  opted_out: 'Cliente pediu para não receber promoções',
  client_promo_cap: 'Cliente já recebeu promoção nesta semana',
  cancelled_by_user: 'Cancelada no painel',
  expired: 'Passou do prazo antes de sair',
  interrupted: 'Envio interrompido (não reenviada para não duplicar)',
  number_not_on_whatsapp: 'Número sem WhatsApp',
  outbox_timeout: 'Tempo de envio esgotado',
};

const minToHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hhmmToMin = (v: string) => {
  const [h, m] = v.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const fmtDateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

export function WhatsAppOutboxSection() {
  const [counts, setCounts] = useState<Record<OutboxStatus, number> | null>(null);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [settings, setSettings] = useState<OutboxSettings | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await getWhatsAppOutbox();
      setCounts(r.counts);
      setItems(r.items);
    } catch {
      // mantém o último estado; a próxima atualização tenta de novo
    }
  }, []);

  useEffect(() => {
    void load();
    getWhatsAppOutboxSettings()
      .then((r) => setSettings(r.settings))
      .catch(() => toast.error('Não foi possível carregar a configuração da fila.'));
    const id = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(id);
  }, [load]);

  const cancel = async (id: string) => {
    try {
      await cancelWhatsAppOutboxMessage(id);
      toast.success('Mensagem cancelada.');
    } catch {
      toast.error('Essa mensagem já saiu da fila.');
    }
    void load();
  };

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const r = await saveWhatsAppOutboxSettings(settings);
      setSettings(r.settings);
      toast.success('Configuração da fila salva.');
    } catch {
      toast.error('Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  const setGap = (key: 'gapP0Ms' | 'gapP12Ms', idx: 0 | 1, raw: string) => {
    if (!settings || raw === '') return;
    const seconds = Number(raw);
    const next = [...settings[key]] as [number, number];
    next[idx] = Math.max(0, Math.round(seconds * 1000));
    setSettings({ ...settings, [key]: next });
  };

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-2xl border border-slate-200/60 shadow-sm p-5 sm:p-6">
        <h3 className="text-lg font-semibold text-slate-900">Fila de envio</h3>
        <p className="text-sm text-slate-500 mt-1">
          Mensagens automáticas e campanhas saem uma por vez, com intervalo, para proteger seu número contra bloqueio.
        </p>

        <div className="flex flex-wrap gap-2 mt-4">
          {(Object.keys(STATUS_LABEL) as OutboxStatus[]).map((s) => (
            <span key={s} className={`ui-status ${STATUS_CLASS[s]}`}>
              {STATUS_LABEL[s]}: {counts ? counts[s] : '…'}
            </span>
          ))}
        </div>

        <div className="mt-5 overflow-x-auto">
          {items.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Nenhuma mensagem na fila ainda.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-medium">Para</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 pr-3 font-medium">Situação</th>
                  <th className="py-2 pr-3 font-medium">Quando</th>
                  <th className="py-2 pr-3 font-medium">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 text-slate-700 whitespace-nowrap">{i.toPhone}</td>
                    <td className="py-2 pr-3 text-slate-700">{KIND_LABEL[i.kind] || i.kind}</td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-col items-start gap-1.5">
                        <span className={`ui-status ${STATUS_CLASS[i.status]}`}>{STATUS_LABEL[i.status]}</span>
                        {i.status === 'PENDING' && (
                          <button type="button" className="ui-btn ui-btn-sm ui-btn-danger" onClick={() => void cancel(i.id)}>
                            Cancelar
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-slate-600 whitespace-nowrap">
                      {fmtDateTime(i.status === 'SENT' ? i.sentAt : i.status === 'PENDING' ? i.notBefore : i.createdAt)}
                    </td>
                    <td className="py-2 text-slate-500">{i.lastError ? REASON_LABEL[i.lastError] || i.lastError : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-slate-200/60 shadow-sm p-5 sm:p-6">
        <h3 className="text-lg font-semibold text-slate-900">Proteção contra bloqueio</h3>
        <p className="text-sm text-slate-500 mt-1">Os valores padrão já são seguros. Mude só se souber o que está fazendo.</p>

        {!settings ? (
          <p className="text-sm text-slate-500 mt-4">Carregando…</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <label className="text-sm text-slate-700">
              Intervalo entre automações e campanhas (segundos)
              <div className="flex items-center gap-2 mt-1">
                <input type="number" min={0} className="ui-field" value={settings.gapP12Ms[0] / 1000} onChange={(e) => setGap('gapP12Ms', 0, e.target.value)} />
                <span className="text-slate-500">a</span>
                <input type="number" min={0} className="ui-field" value={settings.gapP12Ms[1] / 1000} onChange={(e) => setGap('gapP12Ms', 1, e.target.value)} />
              </div>
            </label>
            <label className="text-sm text-slate-700">
              Intervalo entre confirmações (segundos)
              <div className="flex items-center gap-2 mt-1">
                <input type="number" min={0} className="ui-field" value={settings.gapP0Ms[0] / 1000} onChange={(e) => setGap('gapP0Ms', 0, e.target.value)} />
                <span className="text-slate-500">a</span>
                <input type="number" min={0} className="ui-field" value={settings.gapP0Ms[1] / 1000} onChange={(e) => setGap('gapP0Ms', 1, e.target.value)} />
              </div>
            </label>
            <label className="text-sm text-slate-700">
              Automações e campanhas por hora (máximo)
              <input type="number" min={0} className="ui-field mt-1" value={settings.maxPerHour} onChange={(e) => e.target.value !== '' && setSettings({ ...settings, maxPerHour: Number(e.target.value) })} />
            </label>
            <label className="text-sm text-slate-700">
              Automações e campanhas por dia (máximo)
              <input type="number" min={0} className="ui-field mt-1" value={settings.maxPerDay} onChange={(e) => e.target.value !== '' && setSettings({ ...settings, maxPerDay: Number(e.target.value) })} />
            </label>
            <label className="text-sm text-slate-700">
              Promoções não saem entre
              <div className="flex items-center gap-2 mt-1">
                <input type="time" className="ui-field" value={minToHHMM(settings.quietStartMin)} onChange={(e) => e.target.value !== '' && setSettings({ ...settings, quietStartMin: hhmmToMin(e.target.value) })} />
                <span className="text-slate-500">e</span>
                <input type="time" className="ui-field" value={minToHHMM(settings.quietEndMin)} onChange={(e) => e.target.value !== '' && setSettings({ ...settings, quietEndMin: hhmmToMin(e.target.value) })} />
              </div>
            </label>
            <label className="text-sm text-slate-700">
              Cada cliente recebe no máximo 1 promoção a cada (dias)
              <input
                type="number"
                min={0}
                className="ui-field mt-1"
                value={settings.clientPromoWindowDays}
                onChange={(e) => e.target.value !== '' && setSettings({ ...settings, clientPromoWindowDays: Number(e.target.value) })}
              />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <button type="button" className="ui-btn ui-btn-primary" disabled={saving} onClick={() => void save()}>
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        )}
        <p className="text-xs text-slate-500 mt-4">
          Confirmações de agendamento e respostas do atendente não entram nos limites. O horário de silêncio vale só para promoções.
          Clientes que respondem “parar” ou “sair” deixam de receber promoções.
        </p>
      </section>
    </div>
  );
}
