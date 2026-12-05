import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, UserPlus } from 'lucide-react';
import { Dialog } from '@/shared/ui/Dialog';
import { T } from '@/agenda/profile/terms';
import { getAgendaServices, type AgendaService } from '@/agenda/services/agendaServices.service';
import {
  addQueueCustomer,
  callQueueNext,
  getAdminQueue,
  queueTicketAction,
  saveQueueSettings,
  type AdminQueue,
  type QueueItem,
  type QueueProfessional,
} from '@/services/agendaQueue';

const POLL_MS = 5000;
const pad3 = (n: number) => String(n).padStart(3, '0');
const fmtWait = (min: number | null | undefined) => (min == null ? '—' : min <= 2 ? 'agora' : `~${Math.max(5, Math.round(min / 5) * 5)} min`);
const errMsg = (e: any, fallback: string) => String(e?.message || e?.data?.message || fallback);

export function QueuePage() {
  const [data, setData] = useState<AdminQueue | null>(null);
  const [services, setServices] = useState<AgendaService[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getAdminQueue());
    } catch (e: any) {
      if (!data) toast.error(errMsg(e, 'Não foi possível carregar a fila.'));
    } finally {
      setLoading(false);
    }
  }, [data]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => { if (!document.hidden) void load(); }, POLL_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    getAgendaServices().then((l) => setServices((Array.isArray(l) ? l : []).filter((s) => s.active !== false))).catch(() => null);
  }, []);

  const act = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusyId(key);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
    } catch (e: any) {
      toast.error(errMsg(e, 'Não foi possível concluir a ação.'));
    } finally {
      setBusyId(null);
      await load();
    }
  };

  const walkin = data?.settings.mode === 'walkin';
  const paused = new Set(data?.settings.pausedProfessionalKeys || []);

  const byPro = useMemo(() => {
    const map = new Map<string, { current: QueueItem | null; waiting: QueueItem[] }>();
    for (const p of data?.professionals || []) map.set(p.key, { current: null, waiting: [] });
    const general: QueueItem[] = [];
    for (const i of data?.items || []) {
      if (i.status === 'WAITING') {
        if (i.professionalKey) map.get(i.professionalKey)?.waiting.push(i);
        else general.push(i);
      } else if (i.assignedProfessionalKey) {
        const slot = map.get(i.assignedProfessionalKey);
        if (slot) slot.current = i;
      }
    }
    return { map, general };
  }, [data]);

  const togglePause = (p: QueueProfessional) => {
    const next = new Set(paused);
    if (next.has(p.key)) next.delete(p.key); else next.add(p.key);
    return act(`pause:${p.key}`, () => saveQueueSettings({ pausedProfessionalKeys: Array.from(next) }));
  };

  const Row = ({ i, pro }: { i: QueueItem; pro?: QueueProfessional }) => (
    <li className="flex items-center gap-3 py-2.5">
      <span className="w-11 text-[15px] font-semibold tabular">{pad3(i.number)}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-slate-900 truncate">{i.customerName}{i.origin === 'counter' ? <span className="ml-1.5 text-xs font-normal text-slate-500">balcão</span> : null}</div>
        <div className="text-[13px] text-slate-600 truncate">
          {i.serviceName} · aguarda {i.waitedMin} min{i.est ? ` · previsão ${fmtWait(i.est.waitMin)}` : ''}{!i.professionalKey && i.est?.professionalName ? ` · provável ${i.est.professionalName}` : ''}{i.skipCount > 0 ? ` · cedeu a vez ${i.skipCount}×` : ''}
        </div>
      </div>
      {pro ? (
        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" disabled={!!busyId || pro.state === 'busy' || pro.state === 'paused' || pro.state === 'closed'} onClick={() => act(`call:${i.id}`, () => callQueueNext(pro.key, i.id), `Senha ${pad3(i.number)} chamada.`)}>Chamar</button>
      ) : null}
      <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" disabled={!!busyId} onClick={() => act(`cancel:${i.id}`, () => queueTicketAction(i.id, 'cancel'), 'Removido da fila.')} aria-label={`Remover senha ${pad3(i.number)}`}>Remover</button>
    </li>
  );

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-slate-900">Fila de atendimento</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {!walkin ? 'Desligada: o site atende com hora marcada.' : data ? `${data.totalWaiting} ${data.totalWaiting === 1 ? 'pessoa aguardando' : 'pessoas aguardando'} hoje.` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <div className="ui-segmented" role="group" aria-label="Como o negócio atende">
            <button type="button" aria-pressed={!walkin} disabled={!!busyId} onClick={() => act('mode', () => saveQueueSettings({ mode: 'appointments' }), 'Site com hora marcada.')}>Hora marcada</button>
            <button type="button" aria-pressed={walkin} disabled={!!busyId} onClick={() => act('mode', () => saveQueueSettings({ mode: 'walkin' }), 'Site por ordem de chegada.')}>Ordem de chegada</button>
          </div>
          {walkin ? <button type="button" className="ui-btn ui-btn-primary" onClick={() => setAddOpen(true)}><UserPlus className="h-4 w-4" /> Adicionar cliente</button> : null}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Carregando">{[0, 1, 2].map((i) => <div key={i} className="h-56 rounded-xl bg-slate-100 animate-pulse" />)}</div>
      ) : !walkin ? (
        <div className="ui-surface p-6 max-w-2xl">
          <h2 className="text-[17px] font-semibold">Como funciona</h2>
          <p className="mt-2 text-sm text-slate-700">Com a <strong>ordem de chegada</strong> ligada, o site público deixa de pedir data e horário. O cliente vê a fila de cada {T.professionalLower}, entra com um cadastro rápido e recebe uma senha com previsão de espera. Pode escolher um {T.professionalLower} ou a fila geral (o primeiro que ficar livre chama), e pode ceder a vez.</p>
          <p className="mt-2 text-sm text-slate-700">Os agendamentos já marcados continuam na Agenda. Você pode voltar para hora marcada quando quiser.</p>
          <button type="button" className="mt-4 ui-btn ui-btn-primary" onClick={() => act('mode', () => saveQueueSettings({ mode: 'walkin' }), 'Site por ordem de chegada.')}>Ligar ordem de chegada</button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 items-start">
          {(data?.professionals || []).map((p) => {
            const slot = byPro.map.get(p.key)!;
            const cur = slot.current;
            const eligibleWaiting = (data?.items || []).filter((i) => i.status === 'WAITING' && (!i.professionalKey || i.professionalKey === p.key)).length;
            const isPaused = paused.has(p.key);
            return (
              <section key={p.key} className="ui-surface overflow-hidden" aria-label={p.name}>
                <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[15px] font-semibold truncate">{p.name}</h2>
                    <span className={`ui-status ${p.state === 'free' ? 'ui-status-confirmed' : p.state === 'busy' ? 'ui-status-pending' : 'ui-status-done'}`}>
                      {p.state === 'free' ? 'Livre' : p.state === 'busy' ? 'Atendendo' : p.state === 'paused' ? 'Em pausa' : 'Fora do expediente'}
                    </span>
                  </div>
                  <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" disabled={!!busyId} onClick={() => togglePause(p)}>{isPaused ? 'Retomar' : 'Pausar'}</button>
                </header>

                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                  {cur ? (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[22px] font-semibold tabular">{pad3(cur.number)}</span>
                        <span className="text-sm font-medium truncate">{cur.customerName}</span>
                      </div>
                      <p className="text-[13px] text-slate-600">
                        {cur.serviceName} · {cur.status === 'CALLED' ? `chamado, aguardando chegar${cur.graceLeftMin != null ? ` (${cur.graceLeftMin} min)` : ''}` : 'em atendimento'}
                      </p>
                      <div className="mt-2.5 flex gap-2 flex-wrap">
                        {cur.status === 'CALLED' ? (
                          <>
                            <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" disabled={!!busyId} onClick={() => act(`start:${cur.id}`, () => queueTicketAction(cur.id, 'start'))}>Iniciar</button>
                            <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" disabled={!!busyId} onClick={() => act(`noshow:${cur.id}`, () => queueTicketAction(cur.id, 'no-show'), 'Marcado como ausente.')}>Não compareceu</button>
                          </>
                        ) : (
                          <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" disabled={!!busyId} onClick={() => act(`finish:${cur.id}`, () => queueTicketAction(cur.id, 'finish'), 'Atendimento concluído e lançado no financeiro.')}>
                            {busyId === `finish:${cur.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Finalizar
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="ui-btn ui-btn-primary w-full"
                      disabled={!!busyId || isPaused || p.state === 'closed' || eligibleWaiting === 0}
                      onClick={() => act(`call:${p.key}`, () => callQueueNext(p.key), 'Cliente chamado.')}
                    >
                      {busyId === `call:${p.key}` ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Chamar próximo{eligibleWaiting > 0 ? ` (${eligibleWaiting})` : ''}
                    </button>
                  )}
                </div>

                <div className="px-4">
                  {slot.waiting.length === 0 ? (
                    <p className="py-4 text-sm text-slate-500">Ninguém na fila só dele{eligibleWaiting > 0 ? '. Há clientes na fila geral.' : '.'}</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">{slot.waiting.map((i) => <Row key={i.id} i={i} pro={p} />)}</ul>
                  )}
                </div>
              </section>
            );
          })}

          <section className="ui-surface overflow-hidden" aria-label="Fila geral">
            <header className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-[15px] font-semibold">Fila geral</h2>
              <p className="text-[13px] text-slate-600">Quem escolheu "qualquer {T.professionalLower}". O primeiro que ficar livre chama; a senha some da fila dos outros.</p>
            </header>
            <div className="px-4">
              {byPro.general.length === 0 ? <p className="py-4 text-sm text-slate-500">Ninguém na fila geral.</p> : <ul className="divide-y divide-slate-100">{byPro.general.map((i) => <Row key={i.id} i={i} />)}</ul>}
            </div>
          </section>
        </div>
      )}

      <AddDialog open={addOpen} onClose={() => setAddOpen(false)} services={services} professionals={data?.professionals || []} onAdded={async (n) => { setAddOpen(false); toast.success(`Senha ${pad3(n)} criada.`); await load(); }} />
    </div>
  );
}

function AddDialog(props: { open: boolean; onClose: () => void; services: AgendaService[]; professionals: QueueProfessional[]; onAdded: (n: number) => Promise<void> }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceKey, setServiceKey] = useState('');
  const [proKey, setProKey] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (props.open) { setName(''); setPhone(''); setProKey(''); } }, [props.open]);

  const submit = async () => {
    if (!name.trim() || !serviceKey) { toast.error('Informe o nome e o serviço.'); return; }
    setBusy(true);
    try {
      const r = await addQueueCustomer({ customerName: name.trim(), phone: phone.trim() || undefined, serviceKey, professionalKey: proKey || null });
      await props.onAdded(r.number);
    } catch (e: any) {
      toast.error(errMsg(e, 'Não foi possível adicionar.'));
    } finally { setBusy(false); }
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      busy={busy}
      title="Adicionar cliente na fila"
      description="Para quem chegou no balcão sem usar o site."
      footer={<>
        <button type="button" className="ui-btn ui-btn-secondary" onClick={props.onClose} disabled={busy}>Cancelar</button>
        <button type="button" className="ui-btn ui-btn-primary" onClick={submit} disabled={busy}>{busy ? 'Adicionando…' : 'Adicionar'}</button>
      </>}
    >
      <div className="space-y-4">
        <div><label className="ui-label" htmlFor="qa-name">Nome</label><input id="qa-name" className="ui-field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" data-autofocus /></div>
        <div><label className="ui-label" htmlFor="qa-phone">WhatsApp <span className="font-normal text-slate-500">(opcional, para avisar a vez)</span></label><input id="qa-phone" className="ui-field" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="DDD + número" /></div>
        <div>
          <label className="ui-label" htmlFor="qa-svc">Serviço</label>
          <select id="qa-svc" className="ui-field" value={serviceKey} onChange={(e) => setServiceKey(e.target.value)}>
            <option value="">Selecione o serviço</option>
            {props.services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.durationMinutes} min</option>)}
          </select>
        </div>
        <div>
          <label className="ui-label" htmlFor="qa-pro">{T.professional}</label>
          <select id="qa-pro" className="ui-field" value={proKey} onChange={(e) => setProKey(e.target.value)}>
            <option value="">Qualquer um (o primeiro que ficar livre)</option>
            {props.professionals.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </div>
      </div>
    </Dialog>
  );
}

export default QueuePage;
