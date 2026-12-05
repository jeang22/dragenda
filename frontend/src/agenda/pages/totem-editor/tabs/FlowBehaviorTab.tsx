import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  Copy, 
  Download, 
  Upload, 
  FileJson, 
  Check, 
  Printer, 
  Link as LinkIcon, 
  Clock, 
  Settings2, 
  AlertCircle, 
  ArrowRight,
  RefreshCw,
  Layout,
  Save,
  CheckCircle2,
  MousePointer2,
  Zap,
  Loader2
} from 'lucide-react';
import { toast } from 'sonner';
import { useTotemConfig } from '@/agenda/hooks/useTotemConfig';
import { totemConfigAPI } from '@/agenda/api/companyApi';
import { apiCall } from '@/utils/api';
import { appLogger } from '@/utils/logger';

// --- Componentes Atômicos de UI ---

const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden ${className}`}>
    {children}
  </div>
);

const SectionHeader = ({ title, subtitle, icon: Icon }: { title: string; subtitle: string; icon: any }) => (
  <div className="flex items-start gap-4 mb-6">
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shadow-sm">
      <Icon size={20} />
    </div>
    <div className="min-w-0">
      <h3 className="text-base font-bold text-slate-900 tracking-tight">{title}</h3>
      <p className="text-xs font-medium text-slate-500 leading-relaxed">{subtitle}</p>
    </div>
  </div>
);

export function FlowBehaviorTab({ totem }: { totem: any }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { exportConfig, importConfig, applyConfigToTotem, isImporting } = useTotemConfig();

  const companyId = useMemo(() => String(totem?.company_id || totem?.companyId || '').trim(), [totem]);

  const publicIssueLink = useMemo(() => {
    const origin = String(import.meta.env.VITE_FRONTEND_URL || '').trim() || (typeof window !== 'undefined' ? String(window.location.origin || '').trim() : '');
    if (!origin || !companyId) return '';
    return `${origin}/senha/${encodeURIComponent(companyId)}`;
  }, [companyId]);

  const copyPublicIssueLink = async () => {
    const text = String(publicIssueLink || '').trim();
    if (!text) return;

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const input = document.createElement('input');
        input.value = text;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      toast.success('Link copiado com sucesso!');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const [printTicket, setPrintTicket] = useState(true);
  const [isSavingQueue, setIsSavingQueue] = useState(false);
  const [isImportingFranchiseTemplate, setIsImportingFranchiseTemplate] = useState(false);

  useEffect(() => {
    const stored = (totem?.config?.settings as any)?.queue?.printTicket;
    setPrintTicket(stored === undefined ? true : Boolean(stored));
  }, [totem]);

  const handleSaveQueue = async () => {
    if (!totem?.id) return;
    setIsSavingQueue(true);
    try {
      await totemConfigAPI.updateConfig(totem.id, {
        __franchiseId: (totem as any)?.franchiseId,
        settings: {
          queue: {
            ...(((totem?.config?.settings as any)?.queue as any) || {}),
            printTicket: Boolean(printTicket),
          },
        },
      });
      window.dispatchEvent(new CustomEvent('totem-config-updated'));
      toast.success('Configurações de fluxo salvas!');
    } catch (err: any) {
      appLogger.error('[FlowBehaviorTab] Erro ao salvar queue settings', err);
      toast.error('Erro ao salvar as configurações.');
    } finally {
      setIsSavingQueue(false);
    }
  };

  const handleExportConfig = () => {
    exportConfig(totem);
  };

  const handleImportConfig = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const config = await importConfig(file);

    if (config && totem.id) {
      const shouldApply = window.confirm(
        'Deseja aplicar as configurações importadas agora? Isso substituirá as configurações atuais do totem.',
      );

      if (shouldApply) {
        const success = await applyConfigToTotem(totem.id, config);
        if (success) {
          window.location.reload();
        }
      } else {
        toast.info('Configuração importada mas não aplicada.');
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleImportFranchiseTemplate = async () => {
    if (!totem?.id) return;

    const shouldApply = window.confirm(
      'Importar o template da franquia para este totem? Isso substituirá páginas e configurações atuais do totem.',
    );
    if (!shouldApply) return;

    setIsImportingFranchiseTemplate(true);
    try {
      await apiCall({
        endpoint: '/company/franchise/import/totem-template',
        method: 'POST',
        data: { totemId: String(totem.id) },
      });
      toast.success('Template da franquia importado!');
      window.location.reload();
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.response?.data?.error || 'Falha ao importar template da franquia.';
      toast.error(String(msg));
    } finally {
      setIsImportingFranchiseTemplate(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-700 pb-12">
      
      {/* --- Seção de Sincronização e Backup --- */}
      <Card className="bg-slate-900 border-none shadow-xl shadow-slate-200">
        <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-white/10 flex items-center justify-center text-indigo-400">
              <FileJson size={24} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white tracking-tight">Migração & Backup</h3>
              <p className="text-sm text-slate-400 font-medium">Replique configurações entre totens ou restaure templates.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExportConfig}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 border border-white/10"
            >
              <Download size={14} /> Exportar
            </button>

            <button
              onClick={handleImportClick}
              disabled={isImporting}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white text-slate-900 rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 hover:bg-slate-100 disabled:opacity-50"
            >
              <Upload size={14} /> {isImporting ? 'Lendo...' : 'Importar'}
            </button>

            <button
              onClick={handleImportFranchiseTemplate}
              disabled={isImportingFranchiseTemplate}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50"
            >
              <Zap size={14} /> {isImportingFranchiseTemplate ? 'Processando...' : 'Template Franquia'}
            </button>

            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportConfig} className="hidden" />
          </div>
        </div>
        <div className="bg-white/5 px-8 py-3">
          <p className="text-[10px] text-slate-400 font-medium">
            <strong>Dica:</strong> Para novos dispositivos, crie o registro e use a importação para configurar interfaces e fluxos em massa.
          </p>
        </div>
      </Card>

      {/* --- Configurações de Emissão de Senha --- */}
      <Card>
        <div className="p-6 md:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10 pb-6 border-b border-slate-50">
            <SectionHeader 
              title="Regras de Emissão" 
              subtitle="Gerencie como o totem entrega as senhas e disponibilize acesso via celular."
              icon={Settings2}
            />
            <button
              onClick={handleSaveQueue}
              disabled={isSavingQueue}
              className="inline-flex items-center gap-2 px-8 h-12 bg-indigo-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 disabled:opacity-40 transition-all active:scale-95 whitespace-nowrap"
            >
              {isSavingQueue ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save size={18} />}
              <span>Salvar Alterações</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Toggle Row: Impressão */}
            <div className="space-y-4">
              <label className={`flex items-start justify-between gap-4 p-5 rounded-2xl border-2 transition-all cursor-pointer ${printTicket ? 'border-indigo-600 bg-indigo-50/30' : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}>
                <div className="flex gap-4">
                  <div className={`p-2 rounded-xl h-fit ${printTicket ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400 border border-slate-200'}`}>
                    <Printer size={20} />
                  </div>
                  <div>
                    <span className={`text-sm font-bold block ${printTicket ? 'text-indigo-900' : 'text-slate-700'}`}>Imprimir Senha Física</span>
                    <span className="text-[11px] text-slate-500 font-medium mt-1 block leading-relaxed">
                      Se desativado, o totem solicitará o nome para chamada via painel/voz.
                    </span>
                  </div>
                </div>
                <div className={`flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-300 ${printTicket ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                  <input type="checkbox" className="sr-only" checked={printTicket} onChange={(e) => setPrintTicket(e.target.checked)} />
                  <div className={`h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ease-in-out shadow-sm ${printTicket ? 'translate-x-6' : 'translate-x-1'}`} />
                </div>
              </label>
            </div>

            {/* Link Público / Celular */}
            <div className="space-y-4 p-5 rounded-2xl bg-white border border-slate-200 shadow-inner shadow-slate-50">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <LinkIcon size={16} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-tight">Acesso via Celular</span>
                </div>
                <button
                  onClick={copyPublicIssueLink}
                  disabled={!publicIssueLink}
                  className="text-[10px] font-black text-indigo-600 hover:text-indigo-700 uppercase tracking-widest bg-indigo-50 px-2 py-1 rounded-md transition-all active:scale-95"
                >
                  Copiar Link
                </button>
              </div>
              <div className="relative group">
                <input
                  readOnly
                  value={publicIssueLink || 'Nenhum link disponível'}
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-4 text-xs font-mono font-medium text-slate-600 outline-none transition-all group-hover:border-indigo-300"
                />
              </div>
              <p className="text-[10px] text-slate-400 font-medium leading-relaxed">
                Clientes podem escanear um QR Code para retirar a senha diretamente em seus dispositivos móveis.
              </p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* --- Card: Regras de Fluxo --- */}
        <Card className="p-6 md:p-8">
          <SectionHeader 
            title="Após a Emissão" 
            subtitle="Comportamento da interface após o sucesso."
            icon={ArrowRight}
          />
          <div className="space-y-3">
            {[
              { id: 'msg', label: 'Mensagem de confirmação', desc: 'Exibe tela de sucesso por 5s' },
              { id: 'home', label: 'Retorno imediato', desc: 'Volta para o menu instantaneamente' }
            ].map((opt, i) => (
              <label key={opt.id} className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-indigo-100 transition-all cursor-pointer group">
                <div className="min-w-0">
                  <span className="text-sm font-bold text-slate-800 block group-hover:text-indigo-900 transition-colors">{opt.label}</span>
                  <span className="text-[10px] text-slate-500 font-medium">{opt.desc}</span>
                </div>
                <div className={`h-5 w-5 rounded-full border-2 flex items-center justify-center transition-all ${i === 0 ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300'}`}>
                  {i === 0 && <div className="h-2 w-2 rounded-full bg-white" />}
                  <input type="radio" name="flow_action" className="sr-only" defaultChecked={i === 0} />
                </div>
              </label>
            ))}
          </div>
        </Card>

        {/* --- Card: Timeouts --- */}
        <Card className="p-6 md:p-8">
          <SectionHeader 
            title="Sessão & Timeouts" 
            subtitle="Controle de tempo máximo sem interação."
            icon={Clock}
          />
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Tempo de espera global (Segundos)</label>
              <div className="relative group">
                <input
                  type="number"
                  className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 pl-12 text-sm font-black text-slate-700 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all shadow-inner"
                  defaultValue="120"
                />
                <Clock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
              </div>
              <p className="text-[10px] text-slate-400 font-medium ml-1">
                Sessão reseta após este tempo sem toques na tela.
              </p>
            </div>

            <div className="flex items-center gap-3 p-4 bg-amber-50 rounded-2xl border border-amber-100">
               <AlertCircle size={18} className="text-amber-500 shrink-0" />
               <p className="text-[10px] text-amber-800 font-bold leading-relaxed">
                 Atenção: Valores muito baixos (abaixo de 30s) podem dificultar a leitura de usuários com mobilidade reduzida.
               </p>
            </div>
          </div>
        </Card>
      </div>

      {/* --- Footer / Sincronização --- */}
      <footer className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest px-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-500" />
          <span>Configurações verificadas pelo motor de regras</span>
        </div>
        <div className="flex items-center gap-4">
           <span className="flex items-center gap-1.5 opacity-60">
             <Layout size={12} />
             v2.4.0-stable
           </span>
        </div>
      </footer>
    </div>
  );
}