import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Users } from 'lucide-react';
import { toast } from 'sonner';

import { getAgendaClubMembers, type AgendaClubMember } from '@/agenda/services/agendaClubMembers.service';

const InputStyle =
  'w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all';

function digitsOnly(v: string) {
  return String(v || '').replace(/\D+/g, '');
}

function formatCpf(raw: string | null) {
  const d = digitsOnly(String(raw || ''));
  if (d.length !== 11) return raw || '—';
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function formatWhatsApp(raw: string | null) {
  const d = digitsOnly(String(raw || ''));
  if (!d) return '—';
  // formatação simples BR (não perfeita, mas ajuda leitura)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw || d;
}

function statusBadge(member: AgendaClubMember) {
  if (member.paymentStatus === 'paid') return { label: 'PAGO', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (member.paymentStatus === 'late') return { label: 'ATRASADO', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  return { label: 'INATIVO', cls: 'bg-slate-50 text-slate-600 border-slate-200' };
}

export function AgendaClubMembersTab() {
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<AgendaClubMember[]>([]);
  const [q, setQ] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const list = await getAgendaClubMembers();
      setMembers(list);
    } catch (err: any) {
      toast.error(String(err?.message || 'Falha ao carregar membros'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const query = String(q || '').trim().toLowerCase();
    if (!query) return members;
    return members.filter((m) => {
      const hay = [m.name, m.cpf || '', m.whatsapp || '', m.planTitle || '', m.paymentStatus, m.mpStatus || '']
        .join(' ')
        .toLowerCase();
      return hay.includes(query);
    });
  }, [members, q]);

  return (
    <section className="bg-white rounded-[16px] border border-slate-200/60 shadow-sm overflow-hidden">
      <div className="p-6 border-b border-slate-100 bg-white">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600">
              <Users size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 tracking-tight">Membros</h3>
              <p className="text-xs text-slate-500 mt-0.5">Nome, CPF, WhatsApp e status do clube.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              Atualizar
            </button>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
          <div className="relative w-full md:max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className={InputStyle + ' pl-9'}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por nome, CPF, WhatsApp, plano..."
            />
          </div>
          <div className="text-xs font-black text-slate-600 uppercase tracking-widest">
            Total: <span className="text-slate-900">{filtered.length}</span>
          </div>
        </div>

        {loading ? (
          <div className="text-sm text-slate-500">Carregando membros...</div>
        ) : filtered.length === 0 ? (
          <div className="text-sm text-slate-500">Nenhum membro encontrado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">Nome</th>
                  <th className="py-3 pr-4">CPF</th>
                  <th className="py-3 pr-4">WhatsApp</th>
                  <th className="py-3 pr-4">Plano</th>
                  <th className="py-3 pr-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const b = statusBadge(m);
                  return (
                    <tr key={m.customerId} className="hover:bg-slate-50/60">
                      <td className="py-3 pr-4">
                        <div className="font-black text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-500">ID: {m.customerId}</div>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{formatCpf(m.cpf)}</td>
                      <td className="py-3 pr-4 text-slate-700">{formatWhatsApp(m.whatsapp)}</td>
                      <td className="py-3 pr-4 text-slate-700">{m.planTitle || m.planId || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-black ${b.cls}`}>
                          {b.label}
                        </span>
                        {m.mpStatus ? <div className="text-[11px] text-slate-400 mt-1">MP: {m.mpStatus}</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default AgendaClubMembersTab;
