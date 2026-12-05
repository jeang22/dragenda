import { type PublicAgendaService, registerPublicAgendaCustomer, loginPublicAgendaCustomer } from '@/services/publicAgenda';
import { type PublicQueue, getPublicQueue, joinPublicQueue } from '@/services/agendaQueue';
import { useState, useEffect, useMemo } from 'react';
import { Dialog } from '@/shared/ui/Dialog';
import { Loader2, AlertCircle, Users } from 'lucide-react';
import { T } from '@/agenda/profile/terms';
import { Avatar } from '@/pages/public-booking/parts';
import { Session } from './PublicQueuePage.types';
import { fmtWait, money } from './PublicQueuePage.shared';

export function JoinDialog(props: {
  open: boolean;
  onClose: () => void;
  cid: string;
  services: PublicAgendaService[];
  session: Session | null;
  onSession: (s: Session | null) => void;
  queue: PublicQueue | null;
  onJoined: () => Promise<void>;
}) {
  const { open, onClose, cid, services, session, onSession, onJoined } = props;
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [form, setForm] = useState({ name: '', phone: '', email: '', birth: '', identifier: '', password: '' });
  const [serviceKey, setServiceKey] = useState('');
  const [proKey, setProKey] = useState<string>('');
  const [probe, setProbe] = useState<PublicQueue | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (open) { setErr(null); if (!serviceKey && services.length === 1) setServiceKey(services[0].id); } }, [open, services, serviceKey]);

  // previsão de espera para o serviço escolhido
  useEffect(() => {
    if (!open || !serviceKey) return;
    let alive = true;
    getPublicQueue(cid, serviceKey).then((r) => { if (alive) setProbe(r); }).catch(() => null);
    return () => { alive = false; };
  }, [open, serviceKey, cid]);

  const q = probe || props.queue;
  const eligible = useMemo(() => {
    const svc: any = services.find((s) => s.id === serviceKey);
    const allowed: string[] = Array.isArray(svc?.enabledProfessionalIds) ? svc.enabledProfessionalIds : [];
    return (q?.professionals || []).filter((p) => (!allowed.length || allowed.includes(p.key)) && (p.state === 'free' || p.state === 'busy'));
  }, [q, services, serviceKey]);

  const submitAuth = async () => {
    setBusy(true); setErr(null);
    try {
      const r = mode === 'register'
        ? await registerPublicAgendaCustomer({ companyId: cid, name: form.name, phone: form.phone, email: form.email, password: form.password, birthDate: form.birth || null })
        : await loginPublicAgendaCustomer({ companyId: cid, identifier: form.identifier, password: form.password });
      if (!r?.token || !r?.customer) throw new Error('Não foi possível entrar. Confira os dados.');
      onSession({ token: r.token, customer: r.customer });
    } catch (e: any) {
      setErr(String(e?.message || 'Não foi possível entrar.'));
    } finally { setBusy(false); }
  };

  const submitJoin = async () => {
    if (!session) return;
    setBusy(true); setErr(null);
    try {
      await joinPublicQueue(cid, session.token, { serviceKey, professionalKey: proKey || null });
      await onJoined();
    } catch (e: any) {
      setErr(String(e?.message || 'Não foi possível entrar na fila.'));
    } finally { setBusy(false); }
  };

  const f = (k: keyof typeof form) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [k]: e.target.value })) });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={busy}
      size="md"
      title={session ? 'Entrar na fila' : 'Entre para pegar sua senha'}
      description={session ? 'Escolha o serviço e com quem quer ser atendido.' : 'Seu cadastro serve para chamar você e avisar quando chegar a vez.'}
      footer={session ? (
        <>
          <button type="button" className="ui-btn ui-btn-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="button" className="ui-btn ui-btn-primary" onClick={submitJoin} disabled={busy || !serviceKey}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Pegar senha</button>
        </>
      ) : (
        <button type="button" className="ui-btn ui-btn-primary ui-btn-lg w-full sm:w-auto" onClick={submitAuth} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {mode === 'register' ? 'Criar conta e continuar' : 'Entrar'}
        </button>
      )}
    >
      {err ? <div className="mb-4 ui-alert ui-alert-error" role="alert"><AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" /> {err}</div> : null}

      {!session ? (
        <div className="space-y-3.5">
          <div className="ui-segmented w-full" role="group" aria-label="Acesso">
            <button type="button" className="flex-1" aria-pressed={mode === 'register'} onClick={() => setMode('register')}>Primeiro acesso</button>
            <button type="button" className="flex-1" aria-pressed={mode === 'login'} onClick={() => setMode('login')}>Já tenho cadastro</button>
          </div>
          {mode === 'register' ? (
            <>
              <div><label className="ui-label" htmlFor="q-name">Nome completo</label><input id="q-name" className="ui-field" autoComplete="name" {...f('name')} /></div>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div><label className="ui-label" htmlFor="q-phone">WhatsApp</label><input id="q-phone" className="ui-field" type="tel" inputMode="tel" autoComplete="tel" placeholder="DDD + número" {...f('phone')} /></div>
                <div><label className="ui-label" htmlFor="q-birth">Nascimento</label><input id="q-birth" className="ui-field" type="date" autoComplete="bday" {...f('birth')} /></div>
              </div>
              <div><label className="ui-label" htmlFor="q-email">E-mail</label><input id="q-email" className="ui-field" type="email" inputMode="email" autoComplete="email" {...f('email')} /></div>
            </>
          ) : (
            <div><label className="ui-label" htmlFor="q-ident">WhatsApp ou e-mail</label><input id="q-ident" className="ui-field" autoComplete="username" {...f('identifier')} /></div>
          )}
          <div>
            <label className="ui-label" htmlFor="q-pass">{mode === 'register' ? 'Crie uma senha' : 'Senha'}</label>
            <input id="q-pass" className="ui-field" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} {...f('password')} />
            <p className="ui-hint">Mínimo de 6 caracteres.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="ui-label">Serviço</div>
            <ul className="ui-surface divide-y divide-slate-200 overflow-hidden" role="radiogroup" aria-label="Serviço">
              {services.map((s) => (
                <li key={s.id}>
                  <button type="button" role="radio" aria-checked={serviceKey === s.id} onClick={() => { setServiceKey(s.id); setProKey(''); }} className={`w-full text-left px-3.5 py-3 flex items-center gap-3 ${serviceKey === s.id ? 'bg-brand-50' : 'hover:bg-slate-50'}`}>
                    <span className={`h-4 w-4 rounded-full border flex-shrink-0 ${serviceKey === s.id ? 'border-brand-600 bg-brand-600 ring-2 ring-brand-200' : 'border-slate-300'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{s.name}</span><span className="block text-[13px] text-slate-600">{s.durationMinutes} min</span></span>
                    <span className="text-sm text-slate-700">{money(s.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {serviceKey ? (
            <div>
              <div className="ui-label">Com quem?</div>
              <ul className="space-y-2" role="radiogroup" aria-label={T.professional}>
                <li>
                  <button type="button" role="radio" aria-checked={proKey === ''} onClick={() => setProKey('')} className={`w-full text-left rounded-xl border p-3.5 flex items-center gap-3 ${proKey === '' ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
                    <span className="h-10 w-10 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center flex-shrink-0"><Users className="h-5 w-5" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">Qualquer {T.professionalLower} <span className="ml-1 text-xs font-medium text-brand-700">mais rápido</span></span>
                      <span className="block text-[13px] text-slate-600">O primeiro que ficar livre chama você. Sua senha vale em todas as filas e some das outras quando um deles chamar.</span>
                    </span>
                    <span className="text-right text-sm font-semibold flex-shrink-0">{fmtWait(q?.general.waitMin)}</span>
                  </button>
                </li>
                {eligible.map((p) => (
                  <li key={p.key}>
                    <button type="button" role="radio" aria-checked={proKey === p.key} onClick={() => setProKey(p.key)} className={`w-full text-left rounded-xl border p-3.5 flex items-center gap-3 ${proKey === p.key ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
                      <Avatar name={p.name} photoUrl={p.photoUrl} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-semibold">{p.name}</span>
                        <span className="block text-[13px] text-slate-600">{p.waiting === 0 ? 'Sem fila' : `${p.waiting} na fila`}{p.state === 'busy' ? ' · atendendo agora' : ' · livre'}</span>
                      </span>
                      <span className="text-right text-sm font-semibold flex-shrink-0">{fmtWait(p.waitMin)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
