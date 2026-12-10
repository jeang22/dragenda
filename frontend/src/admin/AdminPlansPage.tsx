import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/shared/ui/Dialog';
import { adminApi, brl, errorMessage, SEGMENTS, segmentLabel, VALIDITIES, validityLabel } from './adminApi';

type Plan = {
  id: string;
  name: string;
  segment: string;
  validity: string;
  monthlyPrice: string;
  annualPrice: string | null;
  validityPrice: string | null;
  userLimit: number | null;
  modules: (Record<string, unknown> & { ai?: { managed?: boolean; monthlyLimit?: number } }) | null;
  visible: boolean;
  active: boolean;
  _count?: { companies: number };
};

// Aceita "1.234,56" e "49.90". Texto inválido vira NaN, que o JSON manda como null e a API recusa.
const numOrNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? '').trim();
  if (s === '') return null;
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
};

export function AdminPlansPage() {
  const [filter, setFilter] = useState<string>('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await adminApi.get('/plans', { params: filter ? { segment: filter } : {} });
      setPlans(data.data);
    } catch (err) {
      toast.error(errorMessage(err, 'Erro ao carregar planos.'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, [filter]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: f.get('name'),
      segment: f.get('segment'),
      validity: f.get('validity'),
      monthlyPrice: numOrNull(f.get('monthlyPrice')),
      validityPrice: numOrNull(f.get('validityPrice')),
      userLimit: numOrNull(f.get('userLimit')),
      visible: f.get('visible') === 'on',
      active: f.get('active') === 'on',
      // modules é substituído inteiro na API: preserva o que o plano já tem (ex.: dias de teste).
      modules: {
        ...(editing !== 'new' ? editing?.modules ?? {} : {}),
        ai: { managed: f.get('aiManaged') === 'on', monthlyLimit: Number(f.get('aiLimit')) || 3000 },
      },
    };
    setSaving(true);
    try {
      if (editing === 'new') await adminApi.post('/plans', body);
      else if (editing) await adminApi.put(`/plans/${editing.id}`, body);
      toast.success('Plano salvo.');
      setEditing(null);
      void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Erro ao salvar plano.'));
    } finally {
      setSaving(false);
    }
  };

  const p = editing && editing !== 'new' ? editing : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Planos</h1>
        <button className="ui-btn ui-btn-primary" onClick={() => setEditing('new')}>Novo plano</button>
      </div>

      <div className="ui-scroll-x">
        <div className="ui-segmented" role="tablist" aria-label="Filtrar por tipo">
          {[{ id: '', label: 'Todos' }, ...SEGMENTS].map((s) => (
            <button key={s.id} aria-pressed={filter === s.id} onClick={() => setFilter(s.id)}>
              {s.id === 'todos' ? 'Para todos os tipos' : s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ui-surface overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="p-3 font-medium">Nome</th>
              <th className="p-3 font-medium">Tipo</th>
              <th className="p-3 font-medium">Preço</th>
              <th className="p-3 font-medium">Validade</th>
              <th className="p-3 font-medium">Empresas</th>
              <th className="p-3 font-medium">Situação</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td className="p-3 text-slate-500" colSpan={7}>Carregando…</td></tr>}
            {!loading && !plans.length && <tr><td className="p-3 text-slate-500" colSpan={7}>Nenhum plano.</td></tr>}
            {plans.map((pl) => (
              <tr key={pl.id} className="border-t border-slate-100">
                <td className="p-3 font-medium text-slate-900">{pl.name}</td>
                <td className="p-3">{segmentLabel(pl.segment)}</td>
                <td className="p-3">{brl(pl.validity === 'MONTHLY' ? pl.monthlyPrice : pl.validityPrice ?? pl.monthlyPrice)}</td>
                <td className="p-3">{validityLabel(pl.validity)}</td>
                <td className="p-3">{pl._count?.companies ?? 0}</td>
                <td className="p-3">
                  <span className={`ui-status ${pl.active ? (pl.visible ? 'ui-status-confirmed' : 'ui-status-pending') : 'ui-status-cancelled'}`}>
                    {!pl.active ? 'Desativado' : pl.visible ? 'À venda' : 'Oculto'}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setEditing(pl)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editing} onClose={() => setEditing(null)} busy={saving} title={p ? 'Editar plano' : 'Novo plano'}>
        <form id="plan-form" onSubmit={onSubmit} className="space-y-3">
          <label className="block">
            <span className="ui-label">Nome</span>
            <input className="ui-field" name="name" defaultValue={p?.name ?? ''} required maxLength={80} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="ui-label">Tipo de negócio</span>
              <select className="ui-field" name="segment" defaultValue={p?.segment ?? 'todos'}>
                {SEGMENTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="ui-label">Validade</span>
              <select className="ui-field" name="validity" defaultValue={p?.validity ?? 'MONTHLY'}>
                {VALIDITIES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="ui-label">Preço mensal (R$)</span>
              <input className="ui-field" name="monthlyPrice" inputMode="decimal" defaultValue={p?.monthlyPrice ?? ''} required />
            </label>
            <label className="block">
              <span className="ui-label">Preço do período (R$)</span>
              <input className="ui-field" name="validityPrice" inputMode="decimal" defaultValue={p?.validityPrice ?? ''} />
              <span className="ui-hint">Para trimestral, semestral ou anual.</span>
            </label>
          </div>
          <label className="block">
            <span className="ui-label">Limite de usuários</span>
            <input className="ui-field" name="userLimit" inputMode="numeric" defaultValue={p?.userLimit ?? ''} placeholder="Sem limite" />
          </label>
          <div className="grid grid-cols-2 gap-3 items-end">
            <label className="flex items-center gap-2 text-sm pb-2">
              <input type="checkbox" name="aiManaged" defaultChecked={p?.modules?.ai?.managed ?? false} /> IA do Studio Time inclusa
            </label>
            <label className="block">
              <span className="ui-label">Mensagens com IA por mês</span>
              <input className="ui-field" name="aiLimit" type="number" min={1} defaultValue={p?.modules?.ai?.monthlyLimit ?? 3000} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="visible" defaultChecked={p?.visible ?? true} /> Aparece no cadastro e na tela de pagamento
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={p?.active ?? true} /> Ativo (desmarcar impede novas compras)
          </label>
        </form>
        <div className="flex justify-end gap-2 pt-4">
          <button className="ui-btn ui-btn-secondary" type="button" onClick={() => setEditing(null)} disabled={saving}>Cancelar</button>
          <button className="ui-btn ui-btn-primary" type="submit" form="plan-form" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </Dialog>
    </section>
  );
}
