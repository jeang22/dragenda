import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/shared/ui/Dialog';
import { adminApi, dateBR, errorMessage, SEGMENTS, segmentLabel, VALIDITIES, validityLabel } from './adminApi';

type Coupon = {
  id: string;
  code: string;
  percent: number;
  appliesTo: string | null;
  segment: string | null;
  maxRedemptions: number | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  used: number;
};

const toInputDate = (v: string | null) => (v ? v.slice(0, 10) : '');
const orNull = (v: FormDataEntryValue | null) => (String(v ?? '').trim() === '' ? null : String(v));

export function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await adminApi.get('/coupons');
      setCoupons(data.data);
    } catch (err) {
      toast.error(errorMessage(err, 'Erro ao carregar cupons.'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      code: f.get('code'),
      percent: Number(f.get('percent')),
      appliesTo: orNull(f.get('appliesTo')),
      segment: orNull(f.get('segment')),
      maxRedemptions: orNull(f.get('maxRedemptions')) === null ? null : Number(f.get('maxRedemptions')),
      // Datas no fuso de Brasília: o cupom vale o dia inteiro aqui.
      startsAt: orNull(f.get('startsAt')) && `${f.get('startsAt')}T00:00:00-03:00`,
      endsAt: orNull(f.get('endsAt')) && `${f.get('endsAt')}T23:59:59-03:00`,
      active: f.get('active') === 'on',
    };
    setSaving(true);
    try {
      if (editing === 'new') await adminApi.post('/coupons', body);
      else if (editing) await adminApi.put(`/coupons/${editing.id}`, body);
      toast.success('Cupom salvo.');
      setEditing(null);
      void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Erro ao salvar cupom.'));
    } finally {
      setSaving(false);
    }
  };

  const c = editing && editing !== 'new' ? editing : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Cupons</h1>
        <button className="ui-btn ui-btn-primary" onClick={() => setEditing('new')}>Novo cupom</button>
      </div>

      <div className="ui-surface overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500">
            <tr>
              <th className="p-3 font-medium">Código</th>
              <th className="p-3 font-medium">Desconto</th>
              <th className="p-3 font-medium">Tipo de negócio</th>
              <th className="p-3 font-medium">Validade do plano</th>
              <th className="p-3 font-medium">Usos</th>
              <th className="p-3 font-medium">Período</th>
              <th className="p-3 font-medium">Situação</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td className="p-3 text-slate-500" colSpan={8}>Carregando…</td></tr>}
            {!loading && !coupons.length && <tr><td className="p-3 text-slate-500" colSpan={8}>Nenhum cupom.</td></tr>}
            {coupons.map((cp) => (
              <tr key={cp.id} className="border-t border-slate-100">
                <td className="p-3 font-mono font-medium text-slate-900">{cp.code}</td>
                <td className="p-3">{cp.percent}%</td>
                <td className="p-3">{segmentLabel(cp.segment)}</td>
                <td className="p-3">{validityLabel(cp.appliesTo)}</td>
                <td className="p-3">{cp.used}{cp.maxRedemptions ? ` / ${cp.maxRedemptions}` : ''}</td>
                <td className="p-3">{dateBR(cp.startsAt)} – {dateBR(cp.endsAt)}</td>
                <td className="p-3">
                  <span className={`ui-status ${cp.active ? 'ui-status-confirmed' : 'ui-status-cancelled'}`}>{cp.active ? 'Ativo' : 'Desativado'}</span>
                </td>
                <td className="p-3 text-right">
                  <button className="ui-btn ui-btn-sm ui-btn-secondary" onClick={() => setEditing(cp)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editing} onClose={() => setEditing(null)} busy={saving} title={c ? 'Editar cupom' : 'Novo cupom'}>
        <form id="coupon-form" onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="ui-label">Código</span>
              <input className="ui-field uppercase" name="code" defaultValue={c?.code ?? ''} required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" />
            </label>
            <label className="block">
              <span className="ui-label">Desconto (%)</span>
              <input className="ui-field" name="percent" type="number" min={1} max={100} defaultValue={c?.percent ?? 10} required />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="ui-label">Tipo de negócio</span>
              <select className="ui-field" name="segment" defaultValue={c?.segment ?? ''}>
                <option value="">Todos os tipos</option>
                {SEGMENTS.filter((s) => s.id !== 'todos').map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="ui-label">Validade do plano</span>
              <select className="ui-field" name="appliesTo" defaultValue={c?.appliesTo ?? ''}>
                <option value="">Qualquer</option>
                {VALIDITIES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="ui-label">Limite de usos</span>
            <input className="ui-field" name="maxRedemptions" type="number" min={1} defaultValue={c?.maxRedemptions ?? ''} placeholder="Sem limite" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="ui-label">Começa em</span>
              <input className="ui-field" name="startsAt" type="date" defaultValue={toInputDate(c?.startsAt ?? null)} />
            </label>
            <label className="block">
              <span className="ui-label">Termina em</span>
              <input className="ui-field" name="endsAt" type="date" defaultValue={toInputDate(c?.endsAt ?? null)} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={c?.active ?? true} /> Ativo
          </label>
        </form>
        <div className="flex justify-end gap-2 pt-4">
          <button className="ui-btn ui-btn-secondary" type="button" onClick={() => setEditing(null)} disabled={saving}>Cancelar</button>
          <button className="ui-btn ui-btn-primary" type="submit" form="coupon-form" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </Dialog>
    </section>
  );
}
