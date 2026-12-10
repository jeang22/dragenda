import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/shared/ui/Dialog';
import { adminApi, brl, dateBR, errorMessage, SEGMENTS, segmentLabel } from './adminApi';

type Situacao = 'teste' | 'ativa' | 'carencia' | 'vencida' | 'bloqueada' | 'isenta';
type Company = {
  id: string;
  name: string;
  segment: string;
  active: boolean;
  plan: { id: string; name: string } | null;
  billing: { trialEndsAt: string | null; activeUntil: string | null };
  situacao: Situacao;
};
type Plan = { id: string; name: string; segment: string; monthlyPrice: string; active: boolean };

const SITUACAO: Record<Situacao, { label: string; cls: string }> = {
  teste: { label: 'Em teste', cls: 'ui-status-pending' },
  ativa: { label: 'Ativa', cls: 'ui-status-confirmed' },
  carencia: { label: 'Em carência', cls: 'ui-status-pending' },
  vencida: { label: 'Vencida', cls: 'ui-status-cancelled' },
  bloqueada: { label: 'Bloqueada', cls: 'ui-status-cancelled' },
  isenta: { label: 'Sem cobrança', cls: 'ui-status-done' },
};

type Action = { kind: 'block' | 'plan' | 'extend'; company: Company } | null;

export function AdminCompaniesPage() {
  const [q, setQ] = useState('');
  const [segment, setSegment] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ total: number; pageSize: number; companies: Company[] }>({ total: 0, pageSize: 50, companies: [] });
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [action, setAction] = useState<Action>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await adminApi.get('/companies', { params: { q, segment, page } });
      setResult(data.data);
    } catch (err) {
      toast.error(errorMessage(err, 'Erro ao carregar empresas.'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, [segment, page]);
  useEffect(() => {
    adminApi.get('/plans').then((r) => setPlans(r.data.data)).catch(() => undefined);
  }, []);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      setAction(null);
      void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível concluir.'));
    } finally {
      setBusy(false);
    }
  };

  const onAction = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!action) return;
    const f = new FormData(e.currentTarget);
    const id = action.company.id;
    if (action.kind === 'block') {
      void run(() => adminApi.post(`/companies/${id}/block`, { active: !action.company.active }), action.company.active ? 'Empresa bloqueada.' : 'Empresa desbloqueada.');
    } else if (action.kind === 'plan') {
      void run(() => adminApi.post(`/companies/${id}/plan`, { planId: f.get('planId') }), 'Plano alterado.');
    } else {
      void run(() => adminApi.post(`/companies/${id}/extend`, { days: Number(f.get('days')) }), 'Dias adicionados.');
    }
  };

  const c = action?.company;
  const plansForCompany = c ? plans.filter((p) => p.active && [c.segment.toLowerCase(), 'todos'].includes(p.segment.toLowerCase())) : [];
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">Empresas</h1>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void load();
        }}
      >
        <input className="ui-field max-w-xs" placeholder="Buscar por nome ou identificador" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar empresa" />
        <select className="ui-field max-w-[200px]" value={segment} onChange={(e) => { setSegment(e.target.value); setPage(1); }} aria-label="Tipo de negócio">
          <option value="">Todos os tipos</option>
          {SEGMENTS.filter((s) => s.id !== 'todos').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <button className="ui-btn ui-btn-secondary">Buscar</button>
      </form>

      <div className="ui-surface overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="p-3 font-medium">Empresa</th>
              <th className="p-3 font-medium">Tipo</th>
              <th className="p-3 font-medium">Plano</th>
              <th className="p-3 font-medium">Situação</th>
              <th className="p-3 font-medium">Vence em</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td className="p-3 text-slate-500" colSpan={6}>Carregando…</td></tr>}
            {!loading && !result.companies.length && <tr><td className="p-3 text-slate-500" colSpan={6}>Nenhuma empresa.</td></tr>}
            {result.companies.map((co) => (
              <tr key={co.id} className="border-t border-slate-100">
                <td className="p-3">
                  <div className="font-medium text-slate-900">{co.name}</div>
                  <div className="text-xs text-slate-500">{co.id}</div>
                </td>
                <td className="p-3">{segmentLabel(co.segment)}</td>
                <td className="p-3">{co.plan?.name ?? '—'}</td>
                <td className="p-3"><span className={`ui-status ${SITUACAO[co.situacao].cls}`}>{SITUACAO[co.situacao].label}</span></td>
                <td className="p-3">{dateBR(co.billing.activeUntil ?? co.billing.trialEndsAt)}</td>
                <td className="p-3">
                  <div className="flex justify-end gap-1.5">
                    <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setAction({ kind: 'extend', company: co })}>Dar dias</button>
                    <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setAction({ kind: 'plan', company: co })}>Plano</button>
                    <button className={`ui-btn ui-btn-sm ${co.active ? 'ui-btn-danger' : 'ui-btn-secondary'}`} onClick={() => setAction({ kind: 'block', company: co })}>
                      {co.active ? 'Bloquear' : 'Desbloquear'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center gap-2 justify-end text-sm">
          <button className="ui-btn ui-btn-sm ui-btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
          <span>Página {page} de {pages}</span>
          <button className="ui-btn ui-btn-sm ui-btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Próxima</button>
        </div>
      )}

      <Dialog
        open={!!action}
        onClose={() => setAction(null)}
        busy={busy}
        size="sm"
        title={action?.kind === 'block' ? (c?.active ? 'Bloquear empresa?' : 'Desbloquear empresa?') : action?.kind === 'plan' ? 'Trocar plano' : 'Dar dias grátis'}
        description={c?.name}
      >
        <form id="company-action" onSubmit={onAction} className="space-y-3">
          {action?.kind === 'block' && (
            <p className="text-sm text-slate-600">
              {c?.active
                ? 'A equipe da empresa perde o acesso ao painel na hora, inclusive quem já está conectado. O site de reservas e o WhatsApp não são desligados.'
                : 'A empresa volta a acessar o painel normalmente.'}
            </p>
          )}
          {action?.kind === 'plan' && (
            <label className="block">
              <span className="ui-label">Plano</span>
              <select className="ui-field" name="planId" defaultValue={plansForCompany.some((p) => p.id === c?.plan?.id) ? c?.plan?.id : ''} required>
                <option value="" disabled>Escolha…</option>
                {plansForCompany.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {brl(p.monthlyPrice)} · {segmentLabel(p.segment)}</option>
                ))}
              </select>
              <span className="ui-hint">Só planos do tipo da empresa ou de todos os tipos. Não altera o vencimento.</span>
            </label>
          )}
          {action?.kind === 'extend' && (
            <label className="block">
              <span className="ui-label">Dias</span>
              <input className="ui-field" name="days" type="number" min={1} max={365} defaultValue={30} required />
              <span className="ui-hint">Soma ao vencimento atual; se já venceu, conta a partir de hoje.</span>
            </label>
          )}
        </form>
        <div className="flex justify-end gap-2 pt-4">
          <button className="ui-btn ui-btn-secondary" type="button" onClick={() => setAction(null)} disabled={busy}>Cancelar</button>
          <button
            className={`ui-btn ${action?.kind === 'block' && c?.active ? 'ui-btn-danger' : 'ui-btn-primary'}`}
            type="submit"
            form="company-action"
            disabled={busy}
          >
            {busy ? 'Salvando…' : action?.kind === 'block' ? (c?.active ? 'Bloquear' : 'Desbloquear') : 'Confirmar'}
          </button>
        </div>
      </Dialog>
    </section>
  );
}
