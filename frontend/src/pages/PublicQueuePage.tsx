import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, Check, Clock, Loader2, LogOut, Users } from 'lucide-react';
import { Dialog } from '@/shared/ui/Dialog';
import { Avatar, brandStyleFromHex } from '@/pages/public-booking/parts';
import { getPublicAgendaServices, getPublicAgendaUi, type PublicAgendaService, type PublicAgendaUiConfig } from '@/services/publicAgenda';
import { getMyQueueTicket, getPublicQueue, leavePublicQueue, skipQueueTurn, type MyQueueTicket, type PublicQueue } from '@/services/agendaQueue';
import { T, getActiveProfile, setActiveProfile } from '@/agenda/profile/terms';
import { Session } from './PublicQueuePage.types';
import { JoinDialog } from './JoinDialog';
import { POLL_MS, STATE_LABEL, clockAt, fmtWait, pad3 } from './PublicQueuePage.shared';

export default function PublicQueuePage() {
  const { companyId } = useParams();
  const cid = String(companyId || '').trim();
  const storageKey = `agenda_customer_session:${cid}`;

  const [ui, setUi] = useState<PublicAgendaUiConfig>({});
  const [services, setServices] = useState<PublicAgendaService[]>([]);
  const [queue, setQueue] = useState<PublicQueue | null>(null);
  const [ticket, setTicket] = useState<MyQueueTicket | null>(null);
  const [recent, setRecent] = useState<{ number: number; status: 'NO_SHOW' | 'DONE' } | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [joinOpen, setJoinOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | 'skip' | 'leave'>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const lastStatus = useRef<string | null>(null);

  const brandName = String(ui.brandName || '').trim() || T.fallbackBrand;

  // identidade visual: a do perfil, ou a cor configurada pela empresa (mesmo mecanismo do site de agendamento)
  useEffect(() => {
    const root = document.documentElement;
    const cls = `site-${getActiveProfile().themeClass.replace('-theme', '')}`;
    root.classList.add(cls);
    const custom = brandStyleFromHex(ui.primaryColor) as Record<string, string> | undefined;
    const keys = custom ? Object.keys(custom) : [];
    for (const k of keys) root.style.setProperty(k, custom![k]);
    return () => {
      root.classList.remove(cls);
      for (const k of keys) root.style.removeProperty(k);
    };
  }, [ui.primaryColor, loading]);

  useEffect(() => {
    document.title = `Fila · ${brandName}`;
  }, [brandName]);

  // sessão do cliente (compartilhada com o site de agendamento)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as Session) : null;
      if (parsed?.token && parsed?.customer?.id) setSession(parsed);
    } catch {
      /* sem sessão */
    }
  }, [storageKey]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [u, s] = await Promise.all([getPublicAgendaUi(cid), getPublicAgendaServices(cid)]);
        if (!alive) return;
        setActiveProfile((u as any)?.profile);
        setUi(u?.ui || {});
        setServices((s?.services || []).filter((x) => x.active !== false && (x as any).channels?.site !== false));
      } catch (e: any) {
        if (alive) setError(String(e?.message || 'Não foi possível carregar.'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [cid]);

  const refresh = useCallback(async () => {
    try {
      if (session) {
        const r = await getMyQueueTicket(cid, session.token);
        setQueue(r.queue);
        setTicket(r.ticket);
        setRecent(r.recent);
      } else {
        const r = await getPublicQueue(cid);
        setQueue(r);
      }
      setError(null);
    } catch (e: any) {
      if (/login|401/i.test(String(e?.message || e?.status))) {
        // sessão expirada: volta a ser visitante
        try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
        setSession(null);
      } else {
        setError(String(e?.message || 'Falha ao atualizar a fila.'));
      }
    }
  }, [cid, session, storageKey]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); };
  }, [refresh]);

  // avisa (vibração + título) quando o cliente é chamado
  useEffect(() => {
    const st = ticket?.status || null;
    if (st === 'CALLED' && lastStatus.current !== 'CALLED') {
      try { navigator.vibrate?.([300, 150, 300, 150, 300]); } catch { /* ignore */ }
    }
    lastStatus.current = st;
    document.title = st === 'CALLED' ? `É a sua vez! · ${brandName}` : `Fila · ${brandName}`;
  }, [ticket?.status, brandName]);

  const saveSession = (s: Session | null) => {
    setSession(s);
    try {
      if (s) localStorage.setItem(storageKey, JSON.stringify(s));
      else localStorage.removeItem(storageKey);
    } catch { /* ignore */ }
  };

  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      if (okMsg) setNotice(okMsg);
      await refresh();
      return true;
    } catch (e: any) {
      setNotice(String(e?.message || 'Não foi possível concluir.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const whenWord = (min: number | null | undefined) => (min == null ? '' : min <= 2 ? 'agora' : `por volta das ${clockAt(min)}`);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto h-14 px-4 flex items-center gap-3">
          {ui.logoUrl ? <img src={ui.logoUrl} alt={brandName} className="h-8 w-auto max-w-[160px] object-contain" /> : <span className="text-[17px] font-semibold truncate">{loading ? '' : brandName}</span>}
          <div className="ml-auto flex items-center gap-2">
            {session ? (
              <>
                <span className="hidden sm:inline text-sm text-slate-600 truncate max-w-[160px]">{session.customer.name}</span>
                <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => saveSession(null)} aria-label="Sair da conta"><LogOut className="h-4 w-4" /> Sair</button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 pb-28">
        {error ? <div className="ui-alert ui-alert-error mb-4" role="alert"><AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" /> {error}</div> : null}
        {notice ? <div className="ui-alert ui-alert-warning mb-4" role="status">{notice}</div> : null}

        {/* Minha senha */}
        {ticket ? (
          <section aria-label="Sua senha" className="mb-8">
            {ticket.status === 'CALLED' ? (
              <div className="rounded-xl bg-brand-600 text-brand-on p-5">
                <p className="text-sm opacity-90">Senha {pad3(ticket.number)}</p>
                <h1 className="mt-1 text-[28px] font-semibold leading-tight">É a sua vez!</h1>
                <p className="mt-2 text-[17px]">Vá até {ticket.assignedProfessionalName || 'o profissional'}.</p>
                {ticket.graceLeftMin != null ? <p className="mt-1 text-sm opacity-90">Você tem {ticket.graceLeftMin} min para chegar.</p> : null}
              </div>
            ) : ticket.status === 'IN_SERVICE' ? (
              <div className="ui-surface p-5">
                <p className="text-sm text-slate-600">Senha {pad3(ticket.number)}</p>
                <h1 className="mt-1 text-2xl font-semibold">Em atendimento</h1>
                <p className="mt-1 text-slate-700">com {ticket.assignedProfessionalName}</p>
              </div>
            ) : (
              <div className="ui-surface p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm text-slate-600">Sua senha</p>
                    <div className="mt-0.5 text-[56px] leading-none font-semibold text-brand-700">{pad3(ticket.number)}</div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-600">Previsão</p>
                    <div className="mt-0.5 text-[28px] leading-none font-semibold">{fmtWait(ticket.est?.waitMin)}</div>
                    {ticket.est && ticket.est.waitMin > 2 ? <p className="mt-1 text-[13px] text-slate-500">{whenWord(ticket.est.waitMin)}</p> : null}
                  </div>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-200 space-y-1.5 text-[15px]">
                  <p className="flex items-center gap-2"><Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    {ticket.est ? (ticket.est.position <= 1 ? 'Você é o próximo a ser chamado.' : `Você é o ${ticket.est.position}º a ser chamado.`) : 'Aguardando um profissional ficar disponível.'}
                  </p>
                  <p className="flex items-center gap-2 text-slate-700"><Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    {ticket.professionalKey
                      ? <>Fila do {ticket.professionalName}</>
                      : <>Fila geral{ticket.est?.professionalName ? <>: provável com {ticket.est.professionalName}</> : null}</>}
                  </p>
                  <p className="text-[13px] text-slate-500">{ticket.serviceName}</p>
                </div>
                {!ticket.professionalKey ? (
                  <p className="mt-3 text-[13px] text-slate-600 rounded-lg bg-slate-50 border border-slate-200 p-3">
                    Você está na fila de todos os {T.professionalsLower} ao mesmo tempo. Quem ficar livre primeiro chama você, e a sua senha sai das outras filas sozinha.
                  </p>
                ) : null}
                <div className="mt-5 flex flex-col sm:flex-row gap-2">
                  <button type="button" disabled={busy || !ticket.canSkip} onClick={() => setConfirm('skip')} className="ui-btn ui-btn-secondary flex-1">
                    Pular minha vez{ticket.skipsLeft < 3 ? ` (${ticket.skipsLeft} restante${ticket.skipsLeft === 1 ? '' : 's'})` : ''}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setConfirm('leave')} className="ui-btn ui-btn-ghost text-[rgb(var(--st-cancelled-fg))]">Sair da fila</button>
                </div>
                {!ticket.canSkip ? <p className="mt-2 text-[13px] text-slate-500">Só dá para pular a vez quando há alguém atrás de você.</p> : null}
              </div>
            )}
          </section>
        ) : (
          <section className="mb-8">
            {recent?.status === 'NO_SHOW' ? (
              <div className="ui-alert ui-alert-warning mb-4" role="status">
                A sua vez (senha {pad3(recent.number)}) passou porque você não apareceu a tempo. Entre na fila de novo quando quiser.
              </div>
            ) : recent?.status === 'DONE' ? (
              <div className="ui-alert ui-alert-success mb-4" role="status"><Check className="h-4 w-4 mt-0.5 flex-shrink-0" /> Atendimento concluído. Obrigado pela visita!</div>
            ) : null}
            <h1 className="text-[28px] font-semibold leading-tight">Fila de atendimento</h1>
            <p className="mt-1.5 text-slate-600">Atendemos por ordem de chegada. Entre na fila, acompanhe sua vez pelo celular e chegue só quando estiver perto.</p>
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
              <button type="button" onClick={() => setJoinOpen(true)} disabled={!queue?.open} className="ui-btn ui-btn-primary ui-btn-lg">Entrar na fila</button>
              <p className="text-sm text-slate-600">
                {!queue ? 'Carregando…' : !queue.open ? 'Ninguém está atendendo agora.' : queue.totalWaiting === 0 ? 'Sem fila agora.' : `${queue.totalWaiting} ${queue.totalWaiting === 1 ? 'pessoa aguardando' : 'pessoas aguardando'}.`}
              </p>
            </div>
          </section>
        )}

        {/* Fila de cada profissional */}
        <section aria-label="Filas">
          <h2 className="text-[17px] font-semibold mb-3">Fila agora</h2>
          {!queue ? (
            <div className="space-y-2" role="status" aria-label="Carregando">{[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />)}</div>
          ) : (
            <ul className="space-y-2">
              {queue.professionals.map((p) => (
                <li key={p.key} className={`ui-surface p-4 flex items-center gap-3 ${ticket?.assignedProfessionalKey === p.key || ticket?.professionalKey === p.key ? 'border-brand-600' : ''}`}>
                  <Avatar name={p.name} photoUrl={p.photoUrl} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[15px] font-semibold truncate">{p.name}</span>
                      <span className={`ui-status ${p.state === 'free' ? 'ui-status-confirmed' : p.state === 'busy' ? 'ui-status-pending' : 'ui-status-done'}`}>{STATE_LABEL[p.state]}</span>
                    </div>
                    <p className="text-[13px] text-slate-600">
                      {p.current ? `Atendendo a senha ${pad3(p.current.number)}` : p.state === 'free' ? 'Disponível agora' : p.specialty || ''}
                      {p.waiting > 0 ? ` · ${p.waiting} na fila dele${p.waitingNumbers?.length ? ` (${p.waitingNumbers.map(pad3).join(', ')})` : ''}` : ''}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-[17px] font-semibold">{p.waitMin == null ? '—' : fmtWait(p.waitMin)}</div>
                    <div className="text-xs text-slate-500">espera</div>
                  </div>
                </li>
              ))}
              <li className="ui-surface p-4 flex items-center gap-3 bg-slate-50">
                <span className="h-11 w-11 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center flex-shrink-0"><Users className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">Fila geral</div>
                  <p className="text-[13px] text-slate-600">O primeiro {T.professionalLower} que ficar livre chama você.{queue.general.waiting > 0 ? ` ${queue.general.waiting} aguardando (${queue.general.waitingNumbers.map(pad3).join(', ')}).` : ''}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="text-[17px] font-semibold">{queue.general.waitMin == null ? '—' : fmtWait(queue.general.waitMin)}</div>
                  <div className="text-xs text-slate-500">espera</div>
                </div>
              </li>
            </ul>
          )}
          <p className="mt-3 text-[13px] text-slate-500">A previsão muda conforme os atendimentos andam. Você não precisa ficar na tela: o aviso aparece aqui e, se o WhatsApp estiver ativo, também chega por mensagem.</p>
        </section>
      </main>

      {/* Barra de ação no celular quando não há senha */}
      {!ticket && queue?.open ? (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden">
          <button type="button" onClick={() => setJoinOpen(true)} className="ui-btn ui-btn-primary ui-btn-lg w-full">Entrar na fila</button>
        </div>
      ) : null}

      <JoinDialog
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        cid={cid}
        services={services}
        session={session}
        onSession={saveSession}
        queue={queue}
        onJoined={async () => { setJoinOpen(false); await refresh(); }}
      />

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        busy={busy}
        size="sm"
        title={confirm === 'skip' ? 'Pular a minha vez?' : 'Sair da fila?'}
        description={confirm === 'skip'
          ? `Quem está logo atrás de você passa na sua frente. Você continua na fila com a mesma senha, uma posição abaixo. Você ainda pode pular ${ticket?.skipsLeft ?? 0} ${ticket?.skipsLeft === 1 ? 'vez' : 'vezes'}.`
          : 'Você perde a senha e a sua posição. Para voltar, entre na fila de novo (vai para o fim).'}
        footer={
          <>
            <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setConfirm(null)} disabled={busy}>Voltar</button>
            <button
              type="button"
              className={`ui-btn ${confirm === 'leave' ? 'ui-btn-danger' : 'ui-btn-primary'}`}
              disabled={busy}
              onClick={async () => {
                if (!session || !ticket) return;
                const ok = await run(() => (confirm === 'skip' ? skipQueueTurn(cid, session.token, ticket.id) : leavePublicQueue(cid, session.token, ticket.id)), confirm === 'skip' ? 'Pronto: você cedeu a vez.' : 'Você saiu da fila.');
                if (ok) setConfirm(null);
              }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {confirm === 'skip' ? 'Pular a vez' : 'Sair da fila'}
            </button>
          </>
        }
      >
        <span />
      </Dialog>
    </div>
  );
}
