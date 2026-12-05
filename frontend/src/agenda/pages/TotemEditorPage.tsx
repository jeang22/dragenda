import { PRODUCT } from '@/config/product';
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Monitor, Home, Layers, GitMerge, Save, CheckSquare, Palette } from 'lucide-react';
import { useTotems } from '@/agenda/hooks/useTotems';

import { IdleScreenTab } from '@/agenda/pages/totem-editor/tabs/IdleScreenTab';
import { HomeScreenTab } from '@/agenda/pages/totem-editor/tabs/HomeScreenTab';
import { FlowBehaviorTab } from '@/agenda/pages/totem-editor/tabs/FlowBehaviorTab';
import { AgendaModulesTab } from '@/agenda/pages/totem-editor/tabs/AgendaModulesTab';
import { AgendaAppearanceTab } from '@/agenda/pages/totem-editor/tabs/AgendaAppearanceTab';
import { AgendaReviewTab } from '@/agenda/pages/totem-editor/tabs/AgendaReviewTab';

type TabId = 'idle' | 'appearance' | 'home' | 'agendaModules' | 'agendaReview' | 'flow';

export function TotemEditorPage() {
  const { totemId } = useParams<{ totemId: string }>();
  const navigate = useNavigate();
  const { fetchTotem } = useTotems();

  const [totem, setTotem] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<TabId>('idle');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!totemId) return;
    fetchTotem(totemId).then((data) => {
      setTotem(data);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totemId]);

  useEffect(() => {
    if (!totemId) return;
    const handler = () => {
      fetchTotem(totemId).then((data) => {
        setTotem(data);
      });
    };
    window.addEventListener('totem-config-updated', handler as any);
    return () => window.removeEventListener('totem-config-updated', handler as any);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totemId]);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-50 text-slate-900">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-slate-900" />
          <p className="text-sm font-medium text-slate-500">Carregando configurações...</p>
        </div>
      </div>
    );
  }

  if (!totem) {
    return (
      <div className="flex h-screen w-full flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-white shadow-sm">
          <Monitor className="h-8 w-8 text-slate-300" />
        </div>
        <h2 className="mb-2 text-xl font-bold text-slate-900">Totem não encontrado</h2>
        <p className="mb-6 max-w-md text-sm text-slate-500">
          Não conseguimos localizar as informações deste dispositivo. Ele pode ter sido removido ou você não tem permissão de acesso.
        </p>
        <button
          onClick={() => navigate(`${PRODUCT.basePath}/totens`)}
          className="rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-medium text-white transition-all hover:bg-slate-800 hover:shadow-lg active:scale-95"
        >
          Voltar para Lista
        </button>
      </div>
    );
  }

  const tabs = [
    { id: 'idle', label: 'Tela Ociosa', icon: Monitor, component: IdleScreenTab },
    { id: 'home', label: 'Tela Inicial', icon: Home, component: HomeScreenTab },
    { id: 'appearance', label: 'Aparência', icon: Palette, component: AgendaAppearanceTab },
    { id: 'agendaModules', label: 'Módulos', icon: CheckSquare, component: AgendaModulesTab },
    { id: 'agendaReview', label: 'Avaliação', icon: Layers, component: AgendaReviewTab },
    { id: 'flow', label: 'Fluxo', icon: GitMerge, component: FlowBehaviorTab },
  ];

  const ActiveComponent = tabs.find((t) => t.id === activeTab)?.component || IdleScreenTab;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 font-sans">
      {/* Topbar Fixa */}
      <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-slate-200 bg-white/80 px-6 backdrop-blur-md transition-all md:px-8">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(`${PRODUCT.basePath}/totens`)}
            className="group flex h-10 w-10 items-center justify-center rounded-xl border border-slate-100 bg-white text-slate-500 transition-all hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900 active:scale-95"
            title="Voltar"
          >
            <ArrowLeft className="h-5 w-5 transition-transform group-hover:-translate-x-0.5" />
          </button>
          
          <div className="flex flex-col">
            <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Monitor className="h-3.5 w-3.5" />
              </span>
              {totem.name}
            </h1>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <p className="text-xs font-medium text-slate-500">
                Editando: <span className="font-mono text-slate-700">{totem.slug}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            className="flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white shadow-sm shadow-slate-200 transition-all hover:bg-slate-800 hover:shadow-md active:scale-95"
            title="As abas salvam individualmente, este botão é para ação global se houver"
          >
            <Save className="h-4 w-4" />
            <span className="hidden sm:inline">Salvar Alterações</span>
          </button>
        </div>
      </header>

      {/* Navegação por Abas */}
      <div className="sticky top-20 z-10 border-b border-slate-200 bg-white px-6 md:px-8 shadow-sm">
        <div className="flex w-full gap-8 overflow-x-auto pb-px scrollbar-hide">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === (tab.id as TabId);
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabId)}
                className={`group flex items-center gap-2 whitespace-nowrap border-b-2 py-4 text-sm font-medium transition-all ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:border-slate-200 hover:text-slate-700'
                }`}
              >
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo Principal */}
      <main className="flex-1 overflow-y-auto p-6 md:p-8">
        <div className="mx-auto max-w-6xl animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <ActiveComponent totem={totem} />
          </div>
        </div>
      </main>
    </div>
  );
}