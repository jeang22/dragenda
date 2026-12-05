import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, Input, Textarea } from '@/design-system';

import { approveWeakDay, dismissWeakDay, getWeakDaySuggestions, type WeakDaySuggestion } from '@/agenda/services/agendaWeakDays.service';
import { appLogger } from '@/utils/logger';

const WEEKDAY_CODE = ['DOMINGO', 'SEGUNDA', 'TERCA', 'QUARTA', 'QUINTA', 'SEXTA', 'SABADO'];
const pct = (n: number) => `${Math.round(n * 100)}%`;

function previewText(template: string, s: WeakDaySuggestion, percent: number) {
  const [y, m, d] = s.day.split('-').map(Number);
  const vars: Record<string, string> = {
    nome: 'Maria',
    empresa: 'sua barbearia',
    dia: s.dayLabel,
    desconto: String(percent),
    cupom: `${WEEKDAY_CODE[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}${percent}`,
    link_agendamento: 'link do seu site',
  };
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, k) => vars[k] ?? all);
}

function SuggestionItem({ s, defaultMessage, onDone }: { s: WeakDaySuggestion; defaultMessage: string; onDone: (id: string) => void }) {
  const [percent, setPercent] = useState(String(s.suggestedPercent));
  const [message, setMessage] = useState(defaultMessage);
  const [busy, setBusy] = useState<'approve' | 'dismiss' | null>(null);
  const n = Math.round(Number(percent));
  const percentOk = Number.isFinite(n) && n >= 1 && n <= 95;

  const approve = async () => {
    if (!percentOk) return toast.error('Desconto entre 1% e 95%.');
    setBusy('approve');
    try {
      const r = await approveWeakDay(s.id, { percent: n, message });
      toast.success(`Cupom ${r.couponCode} criado. ${r.queued} mensage${r.queued === 1 ? 'm' : 'ns'} na fila.`);
      onDone(s.id);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao aprovar'));
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async () => {
    setBusy('dismiss');
    try {
      await dismissWeakDay(s.id);
      onDone(s.id);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao dispensar'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card padding="lg" className="w-full min-w-0">
      <div className="space-y-4">
        <div>
          <p className="text-base font-semibold text-slate-900">
            {s.dayLabel}: {pct(s.occupancyNow)} ocupada, normal {pct(s.occupancyBaseline)}
          </p>
          <p className="text-sm text-slate-600">
            Sugestão: desconto para {s.audienceSize} cliente{s.audienceSize === 1 ? '' : 's'} que costuma{s.audienceSize === 1 ? '' : 'm'} vir e não {s.audienceSize === 1 ? 'tem' : 'têm'} horário marcado.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <Input label="Desconto" suffix="%" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value)} error={percentOk ? undefined : 'Entre 1 e 95'} />
          <Textarea label="Mensagem" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} hint="Variáveis: {{nome}}, {{dia}}, {{desconto}}, {{cupom}}, {{empresa}}, {{link_agendamento}}" />
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Prévia</p>
          <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{previewText(message, s, percentOk ? n : s.suggestedPercent)}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => void dismiss()} loading={busy === 'dismiss'} disabled={!!busy}>
            Dispensar
          </Button>
          <Button variant="primary" icon="send" onClick={() => void approve()} loading={busy === 'approve'} disabled={!!busy || message.trim().length < 10}>
            Aprovar e enviar
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** Sugestões de dia fraco (some quando não há nenhuma). */
export function WeakDaySuggestionsCard() {
  const [items, setItems] = useState<WeakDaySuggestion[]>([]);
  const [defaultMessage, setDefaultMessage] = useState('');

  useEffect(() => {
    getWeakDaySuggestions()
      .then((r) => {
        setItems(r?.suggestions || []);
        setDefaultMessage(r?.defaultMessage || '');
      })
      .catch((e) => appLogger.error(e));
  }, []);

  if (!items.length) return null;
  return (
    <section aria-label="Dias com agenda fraca" className="space-y-3">
      <h2 className="text-lg font-semibold text-slate-900">Dias com agenda fraca</h2>
      {items.map((s) => (
        <SuggestionItem key={s.id} s={s} defaultMessage={defaultMessage} onDone={(id) => setItems((cur) => cur.filter((x) => x.id !== id))} />
      ))}
    </section>
  );
}
