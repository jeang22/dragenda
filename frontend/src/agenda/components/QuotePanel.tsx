import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, Loader2 } from 'lucide-react';

import { getAgendaProfessionals, type AgendaProfessional } from '@/agenda/services/agendaProfessionals.service';
import {
  QUOTE_STATUS_LABEL,
  cancelQuote,
  centsToBRLInput,
  confirmQuoteDeposit,
  createQuoteSession,
  fetchQuoteReference,
  formatBRL,
  getQuoteByConversation,
  parseBRLToCents,
  releaseQuoteSlot,
  sendQuote,
  type AgendaQuote,
} from '@/agenda/services/agendaQuotes.service';

const field = 'w-full min-h-[40px] px-3 bg-white border border-slate-200 rounded-xl text-sm';

function minutesToHHMM(min: number | null) {
  const m = min || 60;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

function hhmmToMinutes(v: string): number | null {
  const m = v.trim().match(/^(\d{1,2})(?::(\d{2}))?$/);
  if (!m) return null;
  const total = Number(m[1]) * 60 + Number(m[2] || 0);
  return total >= 15 && total <= 720 ? total : null;
}

function errorMessage(e: unknown, fallback: string) {
  return (e as any)?.response?.data?.message || (e as any)?.message || fallback;
}

function References({ quote }: { quote: AgendaQuote }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    const created: string[] = [];
    Promise.all(
      Array.from({ length: quote.referencesCount }, (_, i) =>
        fetchQuoteReference(quote.id, i).then((u) => { created.push(u); return u; }).catch(() => ''),
      ),
    ).then((list) => { if (alive) setUrls(list); });
    return () => { alive = false; created.forEach((u) => URL.revokeObjectURL(u)); };
  }, [quote.id, quote.referencesCount]);

  if (!quote.referencesCount) return <p className="text-xs text-slate-400">Sem imagens de referência.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((u, i) =>
        u ? (
          <a key={i} href={u} target="_blank" rel="noreferrer">
            <img src={u} alt={`Referência ${i + 1}`} className="h-20 w-20 rounded-lg object-cover border border-slate-200" />
          </a>
        ) : (
          <span key={i} className="h-20 w-20 rounded-lg border border-dashed border-slate-200 text-[10px] text-slate-400 flex items-center justify-center text-center p-1">
            Ver no WhatsApp
          </span>
        ),
      )}
    </div>
  );
}

/** Orçamento da conversa: triagem do bot, formulário do orçamento e ações do sinal/sessões. */
export function QuotePanel({ conversationId }: { conversationId: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getQuoteByConversation>> | null>(null);
  const [pros, setPros] = useState<AgendaProfessional[]>([]);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ professionalKey: '', price: '', sessions: '1', duration: '2:00', deposit: '', message: '' });
  const [nextAt, setNextAt] = useState('');

  const load = async () => {
    try {
      const r = await getQuoteByConversation(conversationId);
      setData(r);
      const q = r.quote;
      if (q) {
        setForm({
          professionalKey: q.professionalKey || '',
          price: centsToBRLInput(q.totalPriceCents),
          sessions: String(q.sessions || 1),
          duration: minutesToHHMM(q.sessionMinutes),
          deposit: centsToBRLInput(q.depositCents ?? r.suggestedDepositCents),
          message: q.messageToCustomer || '',
        });
      }
    } catch {
      setData(null);
    }
  };

  useEffect(() => { setData(null); void load(); }, [conversationId]);
  useEffect(() => { getAgendaProfessionals().then((l) => setPros(l.filter((p) => p.active !== false))).catch(() => undefined); }, []);

  const quote = data?.quote;
  if (!quote) return null;

  const run = async (fn: () => Promise<unknown>, ok: string, fail: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, fail));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    const totalPriceCents = parseBRLToCents(form.price);
    const sessionMinutes = hhmmToMinutes(form.duration);
    const sessions = Number(form.sessions);
    const depositCents = depositOn && form.deposit.trim() ? parseBRLToCents(form.deposit) : 0;
    if (!form.professionalKey) return toast.error('Escolha o tatuador.');
    if (!totalPriceCents) return toast.error('Informe o valor total.');
    if (!sessionMinutes) return toast.error('Duração da sessão inválida (ex: 2:30).');
    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 20) return toast.error('Número de sessões inválido.');
    if (depositCents == null || depositCents > totalPriceCents) return toast.error('Sinal inválido (não pode passar do total).');
    void run(
      () => sendQuote(quote.id, { professionalKey: form.professionalKey, totalPriceCents, sessions, sessionMinutes, depositCents, messageToCustomer: form.message.trim() || null }),
      'Orçamento enviado ao cliente.',
      'Erro ao enviar o orçamento',
    );
  };

  const depositOn = Boolean(data?.depositSettings?.enabled);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const remainingSessions = (quote.sessions || 1) - quote.bookingIds.length;

  return (
    <section className="border-b border-slate-100 bg-white shrink-0">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full px-8 py-3 flex items-center justify-between gap-3 text-left" aria-expanded={open}>
        <span className="text-sm font-bold text-slate-900">
          Orçamento <span className="ml-2 rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{QUOTE_STATUS_LABEL[quote.status]}</span>
          {quote.totalPriceCents ? <span className="ml-2 text-xs text-slate-500">{formatBRL(quote.totalPriceCents)}</span> : null}
        </span>
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-8 pb-5 max-h-[45vh] overflow-y-auto space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-slate-500">Ideia</dt><dd className="text-slate-900">{quote.description || '—'}</dd>
            <dt className="text-slate-500">Tamanho</dt><dd className="text-slate-900">{quote.sizeCm ? `${quote.sizeCm} cm` : '—'}</dd>
            <dt className="text-slate-500">Local</dt><dd className="text-slate-900">{quote.bodyPart || '—'}</dd>
            <dt className="text-slate-500">Primeira tattoo</dt><dd className="text-slate-900">{quote.firstTattoo == null ? '—' : quote.firstTattoo ? 'Sim' : 'Não'}</dd>
          </dl>
          {quote.notes.length > 0 && (
            <ul className="text-xs text-slate-600 list-disc pl-4 space-y-0.5">
              {quote.notes.map((n, i) => <li key={i}>{n.text}</li>)}
            </ul>
          )}
          <References quote={quote} />

          {data.canResend && (
            <div className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-xs font-medium text-slate-600">Tatuador
                <select className={field} value={form.professionalKey} onChange={set('professionalKey')}>
                  <option value="">Escolha…</option>
                  {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">Valor total (R$)
                <input className={field} inputMode="decimal" placeholder="450,00" value={form.price} onChange={set('price')} />
              </label>
              {depositOn ? (
                <label className="text-xs font-medium text-slate-600">Sinal (R$)
                  <input className={field} inputMode="decimal" placeholder="0,00" value={form.deposit} onChange={set('deposit')} />
                </label>
              ) : (
                <p className="text-xs text-slate-500 self-end pb-2">Sem sinal (ligue em Configurações).</p>
              )}
              <label className="text-xs font-medium text-slate-600">Sessões
                <input className={field} type="number" min={1} max={20} value={form.sessions} onChange={set('sessions')} />
              </label>
              <label className="text-xs font-medium text-slate-600">Duração por sessão (h:mm)
                <input className={field} placeholder="2:30" value={form.duration} onChange={set('duration')} />
              </label>
              <label className="col-span-2 text-xs font-medium text-slate-600">Mensagem ao cliente (opcional)
                <textarea className={`${field} py-2`} rows={2} maxLength={500} value={form.message} onChange={set('message')} />
              </label>
              <button type="button" onClick={submit} disabled={busy} className="ui-btn col-span-2 min-h-[44px] rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
                {busy ? <Loader2 size={16} className="animate-spin inline" /> : quote.status === 'aguardando_orcamento' ? 'Enviar orçamento' : 'Reenviar orçamento'}
              </button>
            </div>
          )}

          {!['aguardando_sinal', 'agendado', 'recusado', 'cancelado'].includes(quote.status) && (
            <button type="button" disabled={busy} onClick={() => { if (window.confirm('Cancelar este orçamento? O bot deixa de tratar o pedido.')) void run(() => cancelQuote(quote.id), 'Orçamento cancelado.', 'Erro ao cancelar o orçamento'); }} className="text-xs font-medium text-rose-600 hover:underline disabled:opacity-50">
              Cancelar orçamento
            </button>
          )}

          {quote.status === 'aguardando_sinal' && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm text-amber-900">
                Vaga segura esperando o sinal de {formatBRL(quote.depositCents || 0)}{quote.depositMode === 'auto' ? ' (Pix automático — confirma sozinho quando cair).' : '.'}
              </p>
              {quote.depositProof?.text && <p className="text-xs text-amber-800">Cliente disse: “{quote.depositProof.text}”</p>}
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void run(() => confirmQuoteDeposit(quote.id), 'Sinal confirmado. Cliente avisado.', 'Erro ao confirmar o sinal')} className="ui-btn flex-1 min-h-[40px] rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50">
                  Sinal recebido
                </button>
{quote.depositMode !== 'auto' && (
                <button type="button" disabled={busy} onClick={() => { if (window.confirm('Liberar o horário? O cliente será avisado para escolher outro.')) void run(() => releaseQuoteSlot(quote.id), 'Horário liberado.', 'Erro ao liberar o horário'); }} className="ui-btn flex-1 min-h-[40px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold disabled:opacity-50">
                  Liberar vaga
                </button>
                )}
              </div>
            </div>
          )}

          {quote.status === 'agendado' && (
            <div className="space-y-2">
              <p className="text-sm text-slate-700">
                {quote.bookingIds.length} de {quote.sessions || 1} {(quote.sessions || 1) === 1 ? 'sessão marcada' : 'sessões marcadas'}.
              </p>
              {remainingSessions > 0 && (
                <div className="flex gap-2 items-end">
                  <label className="flex-1 text-xs font-medium text-slate-600">Próxima sessão
                    <input className={field} type="datetime-local" value={nextAt} onChange={(e) => setNextAt(e.target.value)} />
                  </label>
                  <button type="button" disabled={busy || !nextAt} onClick={() => void run(() => createQuoteSession(quote.id, new Date(nextAt).toISOString()), 'Sessão marcada.', 'Erro ao marcar a sessão').then(() => setNextAt(''))} className="ui-btn min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
                    Agendar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
