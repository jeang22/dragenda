import { useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Search, Shield, Trash2, KeyRound, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall } from '@/utils/api';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';

type CompanyUser = {
  id: string;
  email: string;
  role: string;
  createdAt: string;
};

const ROLE_OPTIONS = [
  { value: 'company_admin', label: 'Admin (unidade)' },
  { value: 'company_operator', label: 'Operador' },
];

function formatDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString('pt-BR');
  } catch {
    return iso;
  }
}

export function UsersPage() {
  const { currentUser } = useAuth();
  const companyId = currentUser?.company || '';

  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<string>('company_operator');

  const canManage = useMemo(() => {
    const role = String(currentUser?.role || '').toLowerCase();
    return ['admin', 'company_admin', 'master_admin', 'superadmin', 'super_admin'].includes(role);
  }, [currentUser?.role]);

  const filteredUsers = useMemo(() => {
    const q = String(searchTerm || '').trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => String(u.email || '').toLowerCase().includes(q) || String(u.role || '').toLowerCase().includes(q));
  }, [users, searchTerm]);

  const stats = useMemo(() => {
    const total = users.length;
    const admins = users.filter((u) => u.role === 'company_admin').length;
    const operators = users.filter((u) => u.role === 'company_operator').length;
    return { total, admins, operators };
  }, [users]);

  const loadUsers = async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const data = await apiCall<CompanyUser[]>({ endpoint: '/company/users', method: 'GET', retry: true });
      setUsers(Array.isArray(data) ? data : []);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar equipe'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const handleCreate = async () => {
    if (!companyId) return;
    if (!canManage) return toast.error('Sem permissão para adicionar membros');
    if (!newEmail.trim() || !newPassword.trim()) return;

    setLoading(true);
    try {
      const created = await apiCall<CompanyUser>({
        endpoint: '/company/users',
        method: 'POST',
        retry: true,
        data: { email: newEmail.trim(), password: newPassword, role: newRole },
      });
      setUsers((prev) => [created, ...prev]);
      setNewEmail('');
      setNewPassword('');
      setNewRole('company_operator');
      toast.success('Usuário criado.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao criar usuário'));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRole = async (userId: string, role: string) => {
    if (!canManage) return toast.error('Sem permissão para editar membros');
    setLoading(true);
    try {
      const updated = await apiCall<CompanyUser>({
        endpoint: `/company/users/${encodeURIComponent(userId)}`,
        method: 'PATCH',
        retry: true,
        data: { role },
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      toast.success('Permissão atualizada.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao atualizar'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (userId: string) => {
    if (!canManage) return toast.error('Sem permissão para redefinir senha');
    const password = window.prompt('Nova senha (deixe vazio para cancelar):');
    if (!password) return;

    setLoading(true);
    try {
      await apiCall<CompanyUser>({
        endpoint: `/company/users/${encodeURIComponent(userId)}`,
        method: 'PATCH',
        retry: true,
        data: { password },
      });
      toast.success('Senha redefinida.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao redefinir senha'));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (userId: string) => {
    if (!canManage) return toast.error('Sem permissão para remover membros');
    const ok = window.confirm('Remover este usuário?');
    if (!ok) return;

    setLoading(true);
    try {
      await apiCall<void>({ endpoint: `/company/users/${encodeURIComponent(userId)}`, method: 'DELETE', retry: true });
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      toast.success('Usuário removido.');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao remover'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 font-sans text-slate-900 pb-20">
      
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-8">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 w-full">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">Equipe</h2>
            <p className="text-sm sm:text-base text-slate-500 leading-relaxed max-w-2xl">Gerencie acessos do painel e defina o nível de permissão.</p>
            <p className="text-[10px] sm:text-xs text-slate-400 mt-1 truncate">
              {T.business}: <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">{companyId || '-'}</span>
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto mt-2 md:mt-0">
            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 min-h-[44px] text-sm font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 hover:border-slate-300 disabled:opacity-60 active:scale-95"
            >
              <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full">
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/60 bg-white p-4 sm:p-5 shadow-sm w-full">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-indigo-50 text-indigo-600 p-2.5 shrink-0">
                <Users className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="text-2xl sm:text-3xl font-bold text-slate-900">{stats.total}</span>
            </div>
            <p className="mt-2 sm:mt-3 text-xs sm:text-sm font-medium text-slate-500 uppercase tracking-wider">Total da equipe</p>
          </div>
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/60 bg-white p-4 sm:p-5 shadow-sm w-full">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-emerald-50 text-emerald-600 p-2.5 shrink-0">
                <Shield className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="text-2xl sm:text-3xl font-bold text-slate-900">{stats.admins}</span>
            </div>
            <p className="mt-2 sm:mt-3 text-xs sm:text-sm font-medium text-slate-500 uppercase tracking-wider">Admins</p>
          </div>
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/60 bg-white p-4 sm:p-5 shadow-sm w-full">
            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-slate-100 text-slate-600 p-2.5 shrink-0">
                <Shield className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <span className="text-2xl sm:text-3xl font-bold text-slate-900">{stats.operators}</span>
            </div>
            <p className="mt-2 sm:mt-3 text-xs sm:text-sm font-medium text-slate-500 uppercase tracking-wider">Operadores</p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-8 w-full items-start">
          
          {/* Add Member Form */}
          <div className="xl:col-span-4 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden w-full">
            <div className="p-4 sm:p-6 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">Adicionar membro</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">Apenas admins podem gerenciar a equipe.</p>
            </div>

            <div className="p-4 sm:p-6 space-y-4 w-full">
              <div className="w-full">
                <label className="block text-[10px] sm:text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5 ml-1">Email / usuário</label>
                <input
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  disabled={!canManage || loading}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 transition-all placeholder:text-slate-400"
                  placeholder="ex: recepcao@studio.com"
                  inputMode="email"
                />
              </div>
              <div className="w-full">
                <label className="block text-[10px] sm:text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5 ml-1">Senha</label>
                <input
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={!canManage || loading}
                  type="password"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 transition-all placeholder:text-slate-400"
                  placeholder="••••••••"
                />
              </div>
              <div className="w-full">
                <label className="block text-[10px] sm:text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5 ml-1">Permissão (Role)</label>
                <div className="relative w-full">
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    disabled={!canManage || loading}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 transition-all appearance-none cursor-pointer pr-10"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={!canManage || loading || !newEmail.trim() || !newPassword.trim()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white shadow-md shadow-indigo-200 transition-all hover:bg-indigo-700 disabled:opacity-50 active:scale-[0.98] mt-2"
              >
                <Plus className="h-4 w-4 shrink-0" />
                {loading ? 'Processando...' : 'Criar usuário'}
              </button>
            </div>
          </div>

          {/* Users List */}
          <div className="xl:col-span-8 rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden w-full">
            <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4 w-full bg-slate-50/50">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">Lista de Usuários</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">Membros cadastrados nesta unidade</p>
              </div>
              <div className="relative w-full md:max-w-md">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 placeholder:text-slate-400"
                  placeholder="Buscar por email ou role…"
                />
              </div>
            </div>

            <div className="w-full overflow-x-auto custom-scrollbar p-0 sm:p-2">
              <div className="min-w-[700px] w-full">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50/50 sm:bg-transparent text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                    <tr>
                      <th className="px-4 sm:px-6 py-3">Usuário</th>
                      <th className="px-4 sm:px-6 py-3">Role</th>
                      <th className="px-4 sm:px-6 py-3">Criado em</th>
                      <th className="px-4 sm:px-6 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 sm:px-6 py-12 sm:py-16 text-center text-slate-500 text-sm">
                          {loading ? 'Carregando equipe...' : 'Nenhum usuário encontrado.'}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.id} className="transition-colors hover:bg-slate-50/50 group">
                          <td className="px-4 sm:px-6 py-3 sm:py-4">
                            <div className="font-semibold text-slate-900 truncate">{u.email}</div>
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate max-w-[150px] sm:max-w-full">{u.id}</div>
                          </td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4">
                            <div className="relative">
                              <select
                                value={u.role}
                                disabled={!canManage || loading}
                                onChange={(e) => void handleUpdateRole(u.id, e.target.value)}
                                className="min-h-[40px] sm:min-h-[36px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 transition-all appearance-none cursor-pointer pr-8"
                              >
                                {ROLE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                                {!ROLE_OPTIONS.some((opt) => opt.value === u.role) ? <option value={u.role}>{u.role}</option> : null}
                              </select>
                              <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-slate-500 font-medium whitespace-nowrap">
                            {formatDateTime(u.createdAt)}
                          </td>
                          <td className="px-4 sm:px-6 py-3 sm:py-4 text-right">
                            <div className="inline-flex items-center gap-2 justify-end w-full">
                              <button
                                type="button"
                                onClick={() => void handleResetPassword(u.id)}
                                disabled={!canManage || loading}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 sm:px-4 rounded-xl border border-slate-200 bg-white text-[10px] sm:text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all whitespace-nowrap"
                              >
                                <KeyRound className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                                <span className="hidden sm:inline">Senha</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(u.id)}
                                disabled={!canManage || loading}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 sm:px-4 rounded-xl border border-rose-200 bg-rose-50 text-[10px] sm:text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 transition-all whitespace-nowrap"
                              >
                                <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                                <span className="hidden sm:inline">Remover</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}