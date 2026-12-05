import { useMemo } from 'react';
import { BarChart3, Undo2, Send, Tag, History } from 'lucide-react';
import { CampaignTemplate, MarketingTabId } from './MarketingPage.types';

export const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  { label: 'Selecione um template...', value: '', message: '' },
  {
    label: 'Entrega Grátis em Itens',
    value: 'frete_gratis_itens',
    message:
      '🚚 Na compra de {itens}, a entrega é por nossa conta!\nPeça agora e receba no conforto de casa sem pagar a taxa de entrega. Promoção válida até {expiry}.\nCupom: {coupon} 🎟️'
  },
  {
    label: 'Desconto em Itens',
    value: 'desconto_itens',
    message:
      '🎉 Na compra de {itens}, você ganha {recompensa}!\nAproveite a promoção e economize agora mesmo. Válido até {expiry}.\nCupom: {coupon} 🤑'
  },
  {
    label: 'Cliente VIP',
    value: 'vip',
    message:
      '🌟 Olá VIP! Você faz parte do nosso grupo especial e ganhou {recompensa} em qualquer pedido!\nVálido até {expiry}.\nCupom: {coupon} 🎁'
  },
  {
    label: 'Aniversário',
    value: 'aniversario',
    message: '🎂 Feliz aniversário! Aproveite {recompensa} em seu pedido.\nVálido até {expiry}.\nCupom: {coupon} 🎈'
  }
];
export function InputLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5 ml-1">{children}</label>;
}
export const inputClasses = "w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 transition-all focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 appearance-none";
// --- Sub-components ---

export function MainTabs({ activeTab, onChange }: { activeTab: MarketingTabId; onChange: (tab: MarketingTabId) => void }) {
  const tabs = useMemo(
    () => [
      { id: 'stats' as const, label: 'Resumo', icon: BarChart3 },
      { id: 'reactivation' as const, label: 'Reativação', icon: Undo2 },
      { id: 'custom' as const, label: 'Campanhas', icon: Send },
      { id: 'coupons' as const, label: 'Cupons', icon: Tag },
      { id: 'history' as const, label: 'Histórico', icon: History },
    ],
    []
  );

  return (
    <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-1">
      <div className="bg-slate-100/50 p-1.5 rounded-xl sm:rounded-2xl flex gap-1 min-w-max w-full">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-lg sm:rounded-xl px-4 min-h-[44px] sm:min-h-[40px] text-sm font-semibold transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
