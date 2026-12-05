import React, { useState } from 'react';
import { useExitTransition } from '@/shared/motion/useExitTransition';
import { Link, useNavigate } from 'react-router-dom';
import { Monitor, MapPin, Clock, Trash2, Plus, Search, AlertTriangle, Power, Check, Image, LayoutGrid, Smartphone, ShieldAlert, RefreshCw, Unplug } from 'lucide-react';

import { useTotems, Totem } from '@/agenda/hooks/useTotems';
import { useAuth } from '@/contexts/AuthContext';
import { appLogger } from '@/utils/logger';
import { TotemCardProps } from './TotemsListPage.types';
import { CopyField, StatCard, StatusBadge } from './TotemsListPage.shared';

const TotemCard: React.FC<TotemCardProps> = ({
  totem,
  onDelete,
  onToggleStatus,
  canSeeActivationCode,
  onResetActivationCode,
  canUnbindDevice,
  onUnbindDevice,
}) => {
  const navigate = useNavigate();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [resettingCode, setResettingCode] = useState(false);
  const [unbinding, setUnbinding] = useState(false);

  const nextStatus: Totem['status'] = totem.status === 'online' ? 'offline' : 'online';
  
  const totemSlug = totem.slug || totem.id;
  const frontendUrl = import.meta.env.VITE_FRONTEND_URL || window.location.origin;
  const totemLink = `${frontendUrl}/totem/${encodeURIComponent(totem.companyId)}/${encodeURIComponent(totemSlug)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(totemLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (error) {
      appLogger.error('Erro ao copiar link:', error);
    }
  };

  const activationCode = canSeeActivationCode ? String(totem.activationCode || '').trim() : '';

  const handleCopyActivationCode = async () => {
    if (!activationCode) return;
    try {
      await navigator.clipboard.writeText(activationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch (error) {
      appLogger.error('Erro ao copiar código:', error);
    }
  };

  const handleResetActivationCode = async () => {
    if (resettingCode) return;
    const ok = window.confirm(
      'Resetar o código de ativação deste totem?\n\nIsso vai invalidar o PWA já instalado/ativado e será necessário reativar no totem.',
    );
    if (!ok) return;
    try {
      setResettingCode(true);
      await onResetActivationCode(totem.id);
      setCopiedCode(false);
    } finally {
      setResettingCode(false);
    }
  };

  const isBound = !!String(totem.deviceId || '').trim();

  const handleUnbindDevice = async () => {
    if (unbinding) return;
    const ok = window.confirm(
      'Desvincular este totem do dispositivo atual?\n\nDepois disso, um novo dispositivo poderá vincular pelo link do totem.',
    );
    if (!ok) return;
    try {
      setUnbinding(true);
      await onUnbindDevice(totem.id);
    } finally {
      setUnbinding(false);
    }
  };

  return (
    <div className="group flex flex-col w-full bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-300 overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-50">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 min-w-0 pr-2">
            <div className="w-12 h-12 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Monitor className="w-6 h-6 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate" title={totem.name}>
                {totem.name}
              </h3>
              <div className="flex items-center gap-1 text-xs text-slate-500 truncate mt-0.5">
                <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{totem.location || 'Sem local'}</span>
              </div>
            </div>
          </div>
          <div className="flex-shrink-0">
            <StatusBadge status={totem.status} />
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-2 gap-3 mt-4">
           <div className="flex flex-col gap-1 bg-slate-50 rounded-xl p-3 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dispositivo</span>
              <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600 truncate" title={totem.deviceId || 'Não vinculado'}>
                 <Smartphone className="w-3.5 h-3.5 flex-shrink-0" />
                 <span className="truncate">{totem.deviceId ? 'Vinculado' : 'Pendente'}</span>
              </div>
           </div>
           <div className="flex flex-col gap-1 bg-slate-50 rounded-xl p-3 border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Último Ping</span>
              <div className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
                 <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                 <span className="truncate">{new Date(totem.lastUpdate).toLocaleDateString('pt-BR')}</span>
              </div>
           </div>
        </div>
      </div>

      {/* Content Body */}
      <div className="p-4 sm:p-5 space-y-4 flex-1 bg-white">
        <CopyField 
          label="Link de Acesso (PWA)" 
          value={totemLink} 
          isCopied={copiedLink} 
          onCopy={handleCopyLink} 
        />
        
        <div className="flex items-end gap-2 w-full">
          <div className="flex-1 min-w-0">
             <CopyField 
                label="Código de Ativação" 
                value={canSeeActivationCode ? activationCode : '••••••'} 
                isCopied={copiedCode} 
                onCopy={handleCopyActivationCode}
                masked={!canSeeActivationCode}
             />
          </div>
          {canSeeActivationCode && (
            <button
                onClick={handleResetActivationCode}
                disabled={resettingCode}
                className="w-11 h-11 sm:h-[44px] flex items-center justify-center bg-slate-50 hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 rounded-xl transition-colors flex-shrink-0"
                title="Resetar Código"
                aria-label="Resetar Código"
            >
                <RefreshCw className={`w-5 h-5 sm:w-4 sm:h-4 ${resettingCode ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Actions Footer */}
      <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-4 gap-2">
        <button
          onClick={() => navigate(`${totem.id}/pages`)}
          className="col-span-2 flex items-center justify-center gap-2 min-h-[44px] sm:h-10 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 hover:text-slate-900 transition-colors active:scale-95"
        >
          <LayoutGrid className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          Personalizar
        </button>

        <button
          onClick={() => navigate(`${totem.id}/idle`)}
          className="flex items-center justify-center min-h-[44px] sm:h-10 text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition-colors active:scale-95"
          title="Configurar Tela Ociosa"
          aria-label="Configurar Tela Ociosa"
        >
          <Image className="w-5 h-5 sm:w-4 sm:h-4" />
        </button>

        <div className="relative group/menu">
             <button className="w-full flex items-center justify-center min-h-[44px] sm:h-10 text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors active:scale-95">
                <span className="mb-2 text-xl leading-none">...</span>
             </button>
             {/* Dropdown Menu */}
             <div className="absolute bottom-full right-0 mb-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 p-1 hidden group-hover/menu:block z-10 animate-in fade-in zoom-in-95 duration-200">
                <button
                    onClick={() => onToggleStatus(totem.id, nextStatus)}
                    className="w-full text-left px-3 py-3 sm:py-2 text-sm sm:text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-lg flex items-center gap-2"
                >
                    <Power className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    {nextStatus === 'online' ? 'Ativar Totem' : 'Desativar Totem'}
                </button>
                {canUnbindDevice && (
                    <button
                        onClick={handleUnbindDevice}
                        disabled={!isBound || unbinding}
                        className="w-full text-left px-3 py-3 sm:py-2 text-sm sm:text-xs font-medium text-amber-600 hover:bg-amber-50 rounded-lg flex items-center gap-2 disabled:opacity-50"
                    >
                        <Unplug className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        Desvincular
                    </button>
                )}
                <div className="h-px bg-slate-100 my-1" />
                <button
                    onClick={() => onDelete(totem.id)}
                    className="w-full text-left px-3 py-3 sm:py-2 text-sm sm:text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg flex items-center gap-2"
                >
                    <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                    Excluir
                </button>
             </div>
        </div>
      </div>
    </div>
  );
};

// --- Página Principal ---

export function TotemsListPage() {
  const { currentUser } = useAuth();
  const { totems, loading, deleteTotem, setTotemStatus, getTotemStats, resetActivationCode, unbindDevice } = useTotems();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const canSeeActivationCode = String((currentUser as any)?.role || '') === 'master_admin';
  const canUnbindDevice = ['company_admin', 'master_admin', 'admin', 'church_admin', 'clinic_admin', 'superadmin', 'super_admin'].includes(
    String((currentUser as any)?.role || ''),
  );

  const handleResetActivationCode = async (id: string) => {
    try {
      await resetActivationCode(id);
    } catch (e: any) {
      const message = e?.message || 'Falha ao resetar código de ativação.';
      window.alert(message);
    }
  };

  const handleUnbindDevice = async (id: string) => {
    try {
      await unbindDevice(id);
    } catch (e: any) {
      const message = e?.message || 'Falha ao desvincular dispositivo.';
      window.alert(message);
    }
  };

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const deleteEx = useExitTransition(showDeleteModal);
  const [totemToDelete, setTotemToDelete] = useState<string | null>(null);

  const stats = getTotemStats();

  const filteredTotems = totems.filter((totem) => {
    const matchesSearch =
      totem.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      totem.location.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || totem.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleDelete = async () => {
    if (totemToDelete) {
      const success = await deleteTotem(totemToDelete);
      if (success) {
        setShowDeleteModal(false);
        setTotemToDelete(null);
      }
    }
  };

  const confirmDelete = (id: string) => {
    setTotemToDelete(id);
    setShowDeleteModal(true);
  };

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 pb-20 font-sans text-slate-600">
      <div className="max-w-[1600px] mx-auto px-4 md:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 w-full">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 w-full">
            <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight truncate">Totens de Autoatendimento</h1>
                <p className="text-sm sm:text-base text-slate-500 mt-1 sm:mt-2 max-w-2xl">
                    Gerencie seus dispositivos, configure páginas personalizadas e monitore o status.
                </p>
            </div>
            <div className="flex w-full md:w-auto">
                <Link
                    to="new"
                    className="min-h-[44px] w-full md:w-auto px-6 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-sm font-semibold shadow-md flex items-center justify-center gap-2 transition-all active:scale-95"
                >
                    <Plus className="w-5 h-5" />
                    Novo Totem
                </Link>
            </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
            <StatCard label="Total" value={stats.total} icon={<Monitor />} color="slate" />
            <StatCard label="Online" value={stats.online} icon={<Check />} color="emerald" />
            <StatCard label="Offline" value={stats.offline} icon={<AlertTriangle />} color="rose" />
            <StatCard label="Manutenção" value={stats.maintenance} icon={<RefreshCw />} color="amber" />
        </div>

        {/* Filters & Content */}
        <div className="space-y-4 sm:space-y-6 w-full">
            {/* Filter Bar */}
            <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 w-full">
                <div className="relative flex-1 w-full">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Buscar por nome ou localização..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-50 border-transparent focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all outline-none text-sm"
                    />
                </div>
                <div className="relative w-full md:w-64 flex-shrink-0">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full min-h-[44px] px-4 rounded-xl bg-slate-50 border-transparent focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 text-sm font-medium text-slate-700 outline-none appearance-none cursor-pointer pr-10"
                    >
                        <option value="all">Todos os Status</option>
                        <option value="online">Online</option>
                        <option value="offline">Offline</option>
                        <option value="maintenance">Manutenção</option>
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                    </div>
                </div>
            </div>

            {/* List */}
            {loading ? (
                <div className="py-20 flex flex-col items-center justify-center w-full">
                    <div className="animate-spin rounded-full h-10 w-10 border-4 border-slate-200 border-t-indigo-600 mb-4" />
                    <p className="text-slate-500 font-medium text-sm">Carregando dispositivos...</p>
                </div>
            ) : filteredTotems.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-8 sm:p-12 flex flex-col items-center justify-center text-center w-full">
                    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mb-4 text-slate-400">
                        <Monitor className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">Nenhum totem encontrado</h3>
                    <p className="text-sm text-slate-500 mt-1 max-w-sm">
                        {searchTerm || statusFilter !== 'all' 
                            ? 'Tente ajustar os filtros da sua busca.' 
                            : 'Comece adicionando seu primeiro dispositivo de autoatendimento.'}
                    </p>
                    {(searchTerm || statusFilter !== 'all') && (
                        <button 
                            onClick={() => { setSearchTerm(''); setStatusFilter('all'); }}
                            className="mt-6 min-h-[44px] px-6 bg-slate-100 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-200 transition-colors"
                        >
                            Limpar filtros
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 w-full">
                    {filteredTotems.map((totem) => (
                        <TotemCard
                            key={totem.id}
                            totem={totem}
                            onDelete={confirmDelete}
                            onToggleStatus={setTotemStatus}
                            canSeeActivationCode={canSeeActivationCode}
                            onResetActivationCode={handleResetActivationCode}
                            canUnbindDevice={canUnbindDevice}
                            onUnbindDevice={handleUnbindDevice}
                        />
                    ))}
                </div>
            )}
        </div>
      </div>

      {/* Delete Modal */}
      {deleteEx.mounted && (
        <div className={`fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 ${deleteEx.closing ? 'motion-fade-out' : 'animate-fade-in'}`}>
          <div className={`bg-white rounded-t-3xl sm:rounded-3xl p-6 w-full max-w-sm shadow-2xl ${deleteEx.closing ? 'motion-exit' : 'animate-sheet-in'}`}>
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mb-4 mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-center text-slate-900 mb-2">Excluir Totem?</h3>
            <p className="text-center text-slate-500 text-sm mb-6 leading-relaxed">
              Você tem certeza que deseja excluir este dispositivo? Essa ação é irreversível e removerá todas as configurações associadas.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => { setShowDeleteModal(false); setTotemToDelete(null); }}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                className="min-h-[44px] w-full rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-700 shadow-lg shadow-rose-600/20 transition-colors"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}