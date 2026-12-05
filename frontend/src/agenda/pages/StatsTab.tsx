import { useState, useEffect } from 'react';
import { listAgendaCoupons, type AgendaCoupon } from '@/agenda/services/agendaCoupons.service';
import { apiCall } from '@/utils/api';
import { appLogger } from '@/utils/logger';
import { toast } from 'sonner';
import { Send, Tag, BarChart3, History, Layout, Undo2 } from 'lucide-react';
import { MarketingCampaign } from './MarketingPage.types';
import { Card, DateRangeControls } from './MarketingPage.dateRangeControls';

export function StatsTab() {
  const [loading, setLoading] = useState(true);
  const [couponStats, setCouponStats] = useState({
    total: 0,
    redeemedCoupons: 0,
    totalRedemptions: 0,
    conversion: 0,
    after_review: 0,
    manual: 0,
    campaign: 0,
    other: 0,
  });

  const [campaignStats, setCampaignStats] = useState({ totalCampaigns: 0, totalSends: 0, sent: 0, failed: 0, pending: 0 });

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [couponsResp, campaignsResp] = await Promise.all([
          listAgendaCoupons(),
          apiCall<{ ok: boolean; items: MarketingCampaign[]; total: number }>({
            endpoint: '/avaliacao/marketing/campaigns',
            method: 'GET',
            params: { limit: 50, offset: 0, includeStats: 1 },
            retry: true,
          }),
        ]);

        const coupons = Array.isArray((couponsResp as any)?.coupons) ? ((couponsResp as any).coupons as AgendaCoupon[]) : [];
        const total = coupons.length;
        const redeemedCoupons = coupons.filter((c) => (Number((c as any)?.used) || 0) > 0).length;
        const totalRedemptions = coupons.reduce((sum, c) => sum + (Number((c as any)?.used) || 0), 0);
        const conversion = total === 0 ? 0 : (redeemedCoupons / total) * 100;

        const bySource = coupons.reduce(
          (acc, c: any) => {
            const src = String(c?.source || 'manual').toLowerCase();
            const key = src === 'after_review' || src === 'manual' || src === 'campaign' ? src : 'other';
            acc[key] += 1;
            return acc;
          },
          { after_review: 0, manual: 0, campaign: 0, other: 0 } as any
        );

        const campaigns = Array.isArray((campaignsResp as any)?.items) ? ((campaignsResp as any).items as MarketingCampaign[]) : [];
        const totalCampaigns = Number((campaignsResp as any)?.total || campaigns.length) || campaigns.length;
        const totals = campaigns.reduce(
          (acc, c: any) => {
            const s = c?.stats;
            if (s) {
              acc.totalSends += Number(s.total || 0) || 0;
              acc.sent += Number(s.sent || 0) || 0;
              acc.failed += Number(s.failed || 0) || 0;
              acc.pending += (Number(s.pending || 0) || 0) + (Number(s.sending || 0) || 0);
            }
            return acc;
          },
          { totalSends: 0, sent: 0, failed: 0, pending: 0 }
        );

        if (!alive) return;
        setCouponStats({ total, redeemedCoupons, totalRedemptions, conversion, ...bySource });
        setCampaignStats({ totalCampaigns, ...totals });
      } catch (e: any) {
        appLogger.error(e);
        if (alive) toast.error(String(e?.message || 'Falha ao carregar estatísticas'));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="space-y-4 sm:space-y-6 w-full">
      <DateRangeControls />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
        <Card className="p-5 sm:p-6 relative overflow-hidden group w-full">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
              <Send className="h-5 w-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest">Total de Envios</span>
          </div>
           <div className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">{loading ? '…' : campaignStats.totalSends}</div>
           <div className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-slate-500">Envios WhatsApp (todas campanhas)</div>
          <div className="absolute -right-4 -bottom-4 text-indigo-50 opacity-10 group-hover:scale-110 transition-transform">
             <Send className="h-24 w-24" />
          </div>
        </Card>

        <Card className="p-5 sm:p-6 relative overflow-hidden group w-full">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Tag className="h-5 w-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest">Cupons Gerados</span>
          </div>
           <div className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">{loading ? '…' : couponStats.total}</div>
           <div className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-slate-500">Cupons criados no período</div>
          <div className="absolute -right-4 -bottom-4 text-emerald-50 opacity-10 group-hover:scale-110 transition-transform">
             <Tag className="h-24 w-24" />
          </div>
        </Card>

        <Card className="p-5 sm:p-6 relative overflow-hidden group border-indigo-100 bg-white sm:col-span-2 lg:col-span-1 w-full">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-white rounded-lg text-indigo-600 shadow-sm">
              <BarChart3 className="h-5 w-5" />
            </div>
            <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest">Conversão</span>
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">{loading ? '…' : `${couponStats.conversion.toFixed(1)}%`}</div>
          <div className="mt-1 sm:mt-2 text-[10px] sm:text-xs text-slate-500">Resgates / Total gerado</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 w-full">
        <Card className="overflow-hidden w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">Origem dos Cupons</h3>
            <Tag className="h-4 w-4 text-slate-400" />
          </div>
          <div className="p-0 sm:p-2 w-full">
            <div className="w-full overflow-x-auto custom-scrollbar">
              <table className="w-full text-sm">
                <thead className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-widest">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold border-b border-slate-100">Origem</th>
                    <th className="px-4 py-3 text-right font-bold border-b border-slate-100">Gerados</th>
                    <th className="px-4 py-3 text-right font-bold border-b border-slate-100">Resgates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    { label: 'Pós-avaliação', count: couponStats.after_review },
                    { label: 'Manual', count: couponStats.manual },
                    { label: 'Campanha', count: couponStats.campaign },
                    { label: 'Outros', count: couponStats.other },
                  ].map((row) => (
                    <tr key={row.label} className="group hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 text-slate-600 font-medium whitespace-nowrap">{row.label}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{loading ? '…' : row.count}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">{loading ? '…' : couponStats.totalRedemptions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">Status das Campanhas</h3>
            <History className="h-4 w-4 text-slate-400" />
          </div>
          <div className="p-4 sm:p-6 w-full">
            <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
              <div className="p-3 sm:p-4 bg-slate-50 rounded-xl sm:rounded-2xl border border-slate-100">
                <div className="text-xl sm:text-2xl font-bold text-slate-900">{loading ? '…' : campaignStats.totalCampaigns}</div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1 truncate">Criadas</div>
              </div>
              <div className="p-3 sm:p-4 bg-emerald-50 rounded-xl sm:rounded-2xl border border-emerald-100">
                <div className="text-xl sm:text-2xl font-bold text-emerald-700">{loading ? '…' : campaignStats.sent}</div>
                <div className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider mt-1 truncate">Enviadas</div>
              </div>
              <div className="p-3 sm:p-4 bg-amber-50 rounded-xl sm:rounded-2xl border border-amber-100">
                <div className="text-xl sm:text-2xl font-bold text-amber-700">{loading ? '…' : campaignStats.pending}</div>
                <div className="text-[10px] font-bold text-amber-600 uppercase tracking-wider mt-1 truncate">Fila</div>
              </div>
              <div className="p-3 sm:p-4 bg-rose-50 rounded-xl sm:rounded-2xl border border-rose-100">
                <div className="text-xl sm:text-2xl font-bold text-rose-700">{loading ? '…' : campaignStats.failed}</div>
                <div className="text-[10px] font-bold text-rose-600 uppercase tracking-wider mt-1 truncate">Erros</div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Tabela simplificada de distribuição (Apenas UI/Placeholders) */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2 w-full">
        <Card className="overflow-hidden w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">Top Segmentos</h3>
            <Layout className="h-4 w-4 text-slate-400" />
          </div>
          <div className="p-4 sm:p-6 w-full">
            <div className="space-y-4">
              {[
                { label: 'Recorrentes', value: 45, max: 100 },
                { label: 'Novatos', value: 30, max: 100 },
                { label: 'Fiéis', value: 15, max: 100 }
              ].map((row) => (
                <div key={row.label} className="w-full">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-bold text-slate-900">{row.value}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(row.value / row.max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden w-full">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">Risco de Evasão</h3>
            <Undo2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="p-4 sm:p-6 w-full">
            <div className="space-y-4">
              {[
                { label: 'Inativos (15-30 dias)', value: 12, max: 50 },
                { label: 'Inativos (>30 dias)', value: 8, max: 50 }
              ].map((row) => (
                <div key={row.label} className="w-full">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-bold text-slate-900">{row.value}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-400 rounded-full" style={{ width: `${(row.value / row.max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
