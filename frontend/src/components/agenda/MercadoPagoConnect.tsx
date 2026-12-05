import { PRODUCT } from '@/config/product';
import React, { useEffect, useState } from 'react';
import { agendaApi } from '@/agenda/services/api';
import { CheckCircle2, XCircle, ExternalLink, Loader2, Info, Unplug, ShieldCheck } from 'lucide-react';
import { appLogger } from '@/utils/logger';

interface MercadoPagoAccount {
  id: string;
  nickname: string;
  collectorId: string;
  liveMode: boolean;
  active: boolean;
  createdAt: string;
}

export default function MercadoPagoConnect() {
  const [accounts, setAccounts] = useState<MercadoPagoAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const popupRef = React.useRef<Window | null>(null);

  useEffect(() => {
    void loadAccounts();
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('success') === 'true') {
      setSuccess('Conta Mercado Pago conectada com sucesso!');
      void loadAccounts();
      window.history.replaceState({}, '', window.location.pathname);
    } else if (urlParams.get('error') === 'oauth_failed') {
      setError('Erro ao conectar conta Mercado Pago. Tente novamente.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as any;
      if (!data || data.type !== 'mp_oauth_result') return;

      setConnecting(false);

      if (data.success) {
        setError(null);
        setSuccess('Conta Mercado Pago conectada com sucesso!');
        void loadAccounts();
      } else {
        setSuccess(null);
        setError('Erro ao conectar conta Mercado Pago. Tente novamente.');
      }

      try { popupRef.current?.close(); } catch { /* ignore */ }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const openOAuthPopup = (url: string) => {
    const width = 520; const height = 720;
    const left = Math.max(0, Math.floor(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.floor(window.screenY + (window.outerHeight - height) / 2));
    const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},noopener=no,noreferrer=no`;
    return window.open(url, 'mp_oauth', features);
  };

  const loadAccounts = async () => {
    try {
      setLoading(true);
      const response = await agendaApi.get('/payments/accounts');
      setAccounts(response.data.accounts || []);
    } catch (err: any) {
      appLogger.error('Erro ao carregar contas:', err);
      setError('Erro ao carregar contas conectadas');
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    try {
      setConnecting(true); setError(null); setSuccess(null);

      const returnTo = `${PRODUCT.basePath}/pagamentos`;
      const response = await agendaApi.get('/payments/oauth/connect', { params: { returnTo } });
      const { authUrl } = response.data;

      const popup = openOAuthPopup(authUrl);
      if (!popup) {
        setError('Pop-up bloqueado pelo navegador. Permita pop-ups e tente novamente.');
        setConnecting(false); return;
      }

      popupRef.current = popup;

      const timer = window.setInterval(() => {
        if (!popupRef.current || popupRef.current.closed) {
          window.clearInterval(timer); popupRef.current = null; setConnecting(false);
        }
      }, 500);
    } catch (err: any) {
      appLogger.error('Erro ao iniciar conexão:', err);
      setError(err.response?.data?.error || 'Erro ao iniciar conexão com Mercado Pago');
      setConnecting(false);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    if (!confirm('Deseja realmente desconectar esta conta?')) return;
    try {
      await agendaApi.delete(`/payments/accounts/${accountId}`);
      setSuccess('Conta desconectada com sucesso');
      void loadAccounts();
    } catch (err: any) {
      appLogger.error('Erro ao desconectar:', err);
      setError('Erro ao desconectar conta');
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-[32px] border border-slate-200/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] w-full overflow-hidden animate-in fade-in duration-500 flex flex-col items-center justify-center p-20 min-h-[300px]">
        <Loader2 className="h-12 w-12 animate-spin text-[#009EE3] mb-4" />
        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Verificando Integração...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 w-full max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-700">
      
      {/* Card Principal: Gestão de Contas */}
      <section className="bg-white rounded-[32px] border border-slate-200/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden w-full transition-all hover:shadow-[0_16px_40px_rgb(0,0,0,0.06)]">
        <div className="px-6 md:px-8 py-6 border-b border-slate-100 flex items-center gap-4 bg-slate-50/50">
          <div className="w-14 h-14 bg-[#009EE3]/10 border border-[#009EE3]/20 rounded-[20px] flex items-center justify-center text-[#009EE3] shrink-0 shadow-sm">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M14.636 17.525c-1.397 0-2.529-.982-2.529-2.553V9.664H8.761V7.075h3.346v-3.79l3.585-1.074v4.864h2.529v2.589h-2.529v4.542c0 .647.411 1.058 1.042 1.058.463 0 .895-.145 1.258-.396l.732 2.378c-.732.441-1.637.669-2.553.669zM6.924 17.391c-1.677 0-3.003-1.058-3.003-2.613 0-1.616 1.132-2.589 2.898-2.589.658 0 1.263.156 1.779.431v-1.747c0-1.606-1.121-2.564-2.887-2.564-1.032 0-1.958.331-2.684.873l-1.011-2.317C3.069 6.012 4.416 5.5 6.037 5.5c3.274 0 5.179 1.835 5.179 4.79v6.942H8.387v-1.284c-.463.381-1.053.592-1.727.592l.264.851zm1.484-3.056c0-.982-.779-1.574-1.842-1.574-.958 0-1.547.531-1.547 1.344 0 .842.663 1.333 1.547 1.333.874 0 1.589-.481 1.842-1.103zm12.381-10.4v2.793h-1.968v8.618h-3.41V6.924h1.968V4.131c0-1.534 1.168-2.637 3.032-2.637.895 0 1.779.311 2.379.802l-.968 2.398c-.411-.321-1.011-.531-1.463-.531-.695 0-1.074.401-1.074 1.074h1.504z"/></svg>
          </div>
          <div className="min-w-0">
            <h2 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight leading-none truncate">Mercado Pago</h2>
            <p className="text-xs md:text-sm font-bold text-slate-400 uppercase tracking-widest mt-2 truncate">Gateway de Pagamentos Oficial</p>
          </div>
        </div>

        <div className="p-6 md:p-8 w-full space-y-6">
          {/* Alertas */}
          {error && (
            <div className="bg-rose-50 border border-rose-200/60 text-rose-800 p-5 rounded-[20px] flex items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-300 shadow-sm">
              <XCircle className="h-6 w-6 text-rose-500 shrink-0" />
              <p className="text-sm font-black tracking-tight">{error}</p>
            </div>
          )}

          {success && (
            <div className="bg-emerald-50 border border-emerald-200/60 text-emerald-800 p-5 rounded-[20px] flex items-center gap-4 animate-in fade-in slide-in-from-top-4 duration-300 shadow-sm">
              <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0" />
              <p className="text-sm font-black tracking-tight">{success}</p>
            </div>
          )}

          {accounts.length === 0 ? (
            /* Estado: Sem Contas */
            <div className="flex flex-col items-center justify-center py-12 md:py-16 text-center border-2 border-dashed border-slate-200 rounded-[28px] bg-slate-50/50">
              <div className="w-20 h-20 bg-white shadow-sm border border-slate-100 rounded-[24px] flex items-center justify-center text-slate-300 mb-6">
                <Unplug size={36} strokeWidth={1.5} />
              </div>
              <h4 className="text-lg font-black text-slate-900 tracking-tight mb-2">Nenhuma conta conectada</h4>
              <p className="text-sm font-bold text-slate-500 max-w-sm mb-8">Conecte sua conta do Mercado Pago para liberar pagamentos no totem e site de agendamentos.</p>
              
              <button
                onClick={handleConnect}
                disabled={connecting}
                className="w-full sm:w-auto h-14 px-8 rounded-2xl bg-[#009EE3] text-white text-sm font-black uppercase tracking-widest shadow-xl shadow-[#009EE3]/20 hover:bg-[#007BB8] active:scale-95 transition-all flex items-center justify-center gap-3 disabled:opacity-70"
              >
                {connecting ? (
                  <><Loader2 className="h-5 w-5 animate-spin" /> Conectando...</>
                ) : (
                  <><ExternalLink className="h-5 w-5" /> Conectar Mercado Pago</>
                )}
              </button>
            </div>
          ) : (
            /* Estado: Com Contas */
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Contas Integradas</h4>
                <button 
                  onClick={handleConnect} disabled={connecting}
                  className="text-xs font-black text-[#009EE3] uppercase tracking-widest hover:text-[#007BB8] transition-colors flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  {connecting ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />} 
                  {connecting ? 'Conectando...' : 'Adicionar Outra'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4">
                {accounts.map((account) => (
                  <div key={account.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-6 border border-slate-200/80 rounded-[24px] bg-slate-50/50 gap-6 transition-all hover:bg-white hover:border-slate-300 hover:shadow-sm">
                    <div className="flex items-start sm:items-center gap-5 min-w-0">
                      <div className={`w-12 h-12 rounded-[16px] border flex items-center justify-center shrink-0 shadow-sm transition-colors ${account.active ? 'bg-emerald-50 border-emerald-100 text-emerald-500' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                         <ShieldCheck size={24} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3 mb-1">
                          <p className="font-black text-slate-900 truncate text-lg tracking-tight">
                            {account.nickname || 'Conta Mercado Pago'}
                          </p>
                          {account.active && <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-widest">Ativa</span>}
                        </div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest truncate mb-2">
                          ID: <span className="text-slate-700">{account.collectorId}</span>
                        </p>
                        <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400 uppercase tracking-widest">
                          <span className="flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${account.liveMode ? 'bg-[#009EE3]' : 'bg-amber-400'}`} />
                            {account.liveMode ? 'Ambiente Prod.' : 'Ambiente Teste'}
                          </span>
                          <span>•</span>
                          <span>Vinculada em {new Date(account.createdAt).toLocaleDateString('pt-BR')}</span>
                        </div>
                      </div>
                    </div>

                    <button 
                      onClick={() => handleDisconnect(account.id)}
                      className="w-full sm:w-auto h-12 px-6 border-2 border-rose-100 bg-white text-rose-600 hover:bg-rose-50 hover:border-rose-200 text-xs font-black uppercase tracking-widest rounded-2xl transition-all active:scale-95 shrink-0 shadow-sm"
                    >
                      Desconectar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Card Info: Como Funciona */}
      <section className="bg-white rounded-[32px] border border-slate-200/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden w-full transition-all">
        <div className="px-6 md:px-8 py-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/50">
          <Info size={20} className="text-indigo-600" />
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">Como funciona a integração?</h3>
        </div>
        <div className="p-6 md:p-8 w-full">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
             <div className="p-6 rounded-[24px] bg-slate-50 border border-slate-100">
               <span className="w-8 h-8 rounded-xl bg-[#009EE3]/10 text-[#009EE3] flex items-center justify-center font-black mb-4">1</span>
               <h4 className="text-sm font-black text-slate-900 mb-2">Liquidação Direta</h4>
               <p className="text-xs font-bold text-slate-500 leading-relaxed">Os pagamentos realizados via site ou totem caem automaticamente na sua conta do Mercado Pago, sem intermediários.</p>
             </div>
             <div className="p-6 rounded-[24px] bg-slate-50 border border-slate-100">
               <span className="w-8 h-8 rounded-xl bg-[#009EE3]/10 text-[#009EE3] flex items-center justify-center font-black mb-4">2</span>
               <h4 className="text-sm font-black text-slate-900 mb-2">Taxas Oficiais</h4>
               <p className="text-xs font-bold text-slate-500 leading-relaxed">As taxas de processamento aplicadas (Cartão ou PIX) são as negociadas diretamente entre você e o Mercado Pago.</p>
             </div>
             <div className="p-6 rounded-[24px] bg-slate-50 border border-slate-100">
               <span className="w-8 h-8 rounded-xl bg-[#009EE3]/10 text-[#009EE3] flex items-center justify-center font-black mb-4">3</span>
               <h4 className="text-sm font-black text-slate-900 mb-2">Controle Total</h4>
               <p className="text-xs font-bold text-slate-500 leading-relaxed">Você pode desconectar sua conta a qualquer momento na plataforma. Os históricos de transações passadas são mantidos.</p>
             </div>
          </div>
        </div>
      </section>

    </div>
  );
}