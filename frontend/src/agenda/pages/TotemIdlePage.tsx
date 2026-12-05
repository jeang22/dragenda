import { PRODUCT } from '@/config/product';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Monitor, ChevronRight, Loader2, Info } from 'lucide-react';

import { useTotems } from '@/agenda/hooks/useTotems';
import { IdleScreenTab } from '@/agenda/pages/totem-editor/tabs/IdleScreenTab';

export function TotemIdlePage() {
  const { totemId } = useParams<{ totemId: string }>();
  const navigate = useNavigate();
  const { fetchTotem } = useTotems();

  const [totem, setTotem] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!totemId) return;
      setLoading(true);
      const data = await fetchTotem(totemId);
      if (cancelled) return;
      setTotem(data);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totemId]);

  useEffect(() => {
    if (!totemId) return;
    const handler = () => {
      fetchTotem(totemId).then((data) => setTotem(data));
    };
    window.addEventListener('totem-config-updated', handler as any);
    return () => window.removeEventListener('totem-config-updated', handler as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totemId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] w-full bg-transparent">
        <div className="relative flex items-center justify-center">
          <Loader2 className="h-12 w-12 animate-spin text-indigo-600/20" strokeWidth={1.5} />
          <Loader2 className="absolute h-12 w-12 animate-spin text-indigo-600" strokeWidth={1.5} style={{ animationDuration: '3s' }} />
        </div>
        <p className="mt-4 text-sm font-medium text-slate-500 animate-pulse">Carregando configurações do totem...</p>
      </div>
    );
  }

  if (!totem) {
    return (
      <div className="flex flex-col items-center justify-center h-[70vh] w-full bg-transparent p-6 text-center">
        <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-200 mb-6">
          <Monitor className="h-10 w-10 text-slate-300" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Totem não encontrado</h2>
        <p className="text-slate-500 max-w-xs mb-8 leading-relaxed text-sm">
          Não conseguimos localizar as informações deste dispositivo. Verifique se o link está correto.
        </p>
        <button 
          onClick={() => navigate(`${PRODUCT.basePath}/totens`)} 
          className="inline-flex items-center gap-2 px-6 py-3 bg-slate-900 text-white rounded-2xl font-bold text-sm hover:bg-slate-800 transition-all active:scale-95 shadow-lg shadow-slate-200"
        >
          <ArrowLeft size={18} />
          Voltar para Lista
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-transparent font-sans">
      <div className="max-w-[1200px] mx-auto p-4 md:p-8 lg:p-10 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        
        {/* Header Section */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4 md:gap-6">
            <button
              onClick={() => navigate(`${PRODUCT.basePath}/totens`)}
              className="group p-3 rounded-2xl border border-slate-200 bg-white text-slate-500 hover:text-indigo-600 hover:border-indigo-100 hover:bg-indigo-50 transition-all shadow-sm active:scale-95"
              aria-label="Voltar para a listagem"
            >
              <ArrowLeft className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
            </button>

            <div className="min-w-0">
              <nav className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                <span>Gestão</span>
                <ChevronRight size={10} className="text-slate-300" />
                <span>Totens</span>
              </nav>
              <h1 className="text-2xl md:text-3xl font-black text-slate-900 truncate tracking-tight flex items-center gap-3">
                <div className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-lg shadow-indigo-100">
                  <Monitor className="w-4 h-4" />
                </div>
                {totem?.name || 'Configurações'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-100/50 p-3 rounded-2xl hidden lg:flex">
            <div className="p-2 bg-white rounded-xl text-indigo-600 shadow-sm">
              <Info size={16} />
            </div>
            <div className="text-xs">
              <p className="font-bold text-indigo-900">Modo de Edição</p>
              <p className="text-indigo-700/70">Ajustando a Tela Ociosa</p>
            </div>
          </div>
        </header>

        {/* Content Card */}
        <div className="relative">
          {/* Decorative backdrop behind the main component if needed for depth */}
          <div className="absolute inset-0 bg-indigo-600/5 blur-3xl rounded-full transform -translate-y-20 -z-10" />
          
          <div className="rounded-[24px] border border-slate-200/70 bg-white shadow-xl shadow-slate-200/40 overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">Editor de Conteúdo Visível</span>
              </div>
            </div>
            <div className="p-0">
              <IdleScreenTab totem={totem} />
            </div>
          </div>
        </div>

        {/* Footer info (Humanized tech touch) */}
        <footer className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] font-medium text-slate-400">
          <p>O totem será atualizado automaticamente após salvar as alterações.</p>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 italic">
              <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
              ID Interno: {totemId}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}