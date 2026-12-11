import { PRODUCT } from '@/config/product';
import { IconButton, KpiCard, PageHeader, Skeleton } from '@/design-system';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from 'recharts';

import { useAgendaUi } from '../ui/AgendaUiContext';
import { getAgendaBookings, getAgendaBookingsRange, getAgendaAttendances, type AgendaBooking, type AgendaAttendance } from '@/agenda/services/agendaAttendance.service';
import { getAgendaServices, type AgendaService } from '@/agenda/services/agendaServices.service';
import { appLogger } from '@/utils/logger';
import { WeakDaySuggestionsCard } from '@/agenda/components/WeakDaySuggestionsCard';
import { NeedsYouTodayCard } from '@/agenda/components/NeedsYouTodayCard';
import { buildMonthGrid, pad2, timeHHMM, toYYYYMMDD } from './DashboardPage.buildMonthGrid';
import { CustomTooltip, currencyBRL } from './DashboardPage.customTooltip';
import { DashboardCard, EmptyState, WEEKDAYS, monthLabel, weekOfMonthUTC } from './DashboardPage.shared';

// --- Componente Principal ---

export function DashboardPage() {
  const ui = useAgendaUi();

  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState<AgendaService[]>([]);
  const [todayBookings, setTodayBookings] = useState<AgendaBooking[]>([]);
  const [monthBookings, setMonthBookings] = useState<AgendaBooking[]>([]);
  const [attendances, setAttendances] = useState<AgendaAttendance[]>([]);

  const [monthAnchor, setMonthAnchor] = useState<Date>(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  });
  const month = useMemo(() => buildMonthGrid(monthAnchor), [monthAnchor]);

  const serviceById = useMemo(() => new Map(services.map((s) => [s.id, s] as const)), [services]);

  const todayKey = useMemo(() => {
    const now = new Date();
    return toYYYYMMDD(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [srv, todayResp] = await Promise.all([getAgendaServices(), getAgendaBookings(todayKey)]);
        if (!alive) return;
        setServices(Array.isArray(srv) ? srv.filter((s) => s?.active !== false) : []);
        setTodayBookings(Array.isArray((todayResp as any)?.bookings) ? ((todayResp as any).bookings as AgendaBooking[]) : []);
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar painel'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [todayKey]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rangeResp, attResp] = await Promise.all([
          getAgendaBookingsRange({ start: month.start, end: month.end }),
          getAgendaAttendances(),
        ]);
        if (!alive) return;
        setMonthBookings(Array.isArray((rangeResp as any)?.bookings) ? ((rangeResp as any).bookings as AgendaBooking[]) : []);
        setAttendances(Array.isArray((attResp as any)?.attendances) ? ((attResp as any).attendances as AgendaAttendance[]) : []);
      } catch (e: any) {
        appLogger.error(e);
        if (alive) {
          setMonthBookings([]);
          setAttendances([]);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [month.start, month.end]);

  const upcoming = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    return monthBookings
      .map((b) => ({ b, ms: new Date(b.startsAt).getTime() }))
      .filter((x) => Number.isFinite(x.ms) && x.ms >= nowMs)
      .sort((a, b) => a.ms - b.ms)
      .slice(0, 6)
      .map((x) => x.b);
  }, [monthBookings]);

  const bookingsByDayCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of monthBookings) {
      const d = new Date(b.startsAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = toYYYYMMDD(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())));
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [monthBookings]);

  const monthRevenue = useMemo(() => {
    const startMs = new Date(`${month.start}T00:00:00.000Z`).getTime();
    const endMs = new Date(`${month.end}T23:59:59.999Z`).getTime();
    let total = 0;

    for (const a of attendances) {
      if (a?.status !== 'closed') continue;
      const ended = a?.endedAt ? new Date(a.endedAt).getTime() : NaN;
      if (!Number.isFinite(ended) || ended < startMs || ended > endMs) continue;
      total += Number(a?.total || 0);
    }

    if (total <= 0) {
      for (const b of monthBookings) {
        const sid = String(b?.serviceKey || '').trim();
        if (!sid) continue;
        const s = serviceById.get(sid);
        if (s) total += Number(s.price || 0);
      }
    }

    return total;
  }, [attendances, month.start, month.end, monthBookings, serviceById]);

  const revenueByWeek = useMemo(() => {
    const buckets = new Map<number, number>();
    for (const a of attendances) {
      if (a?.status !== 'closed') continue;
      const endedAt = a?.endedAt ? new Date(a.endedAt) : null;
      if (!endedAt || Number.isNaN(endedAt.getTime())) continue;
      const ymd = toYYYYMMDD(new Date(Date.UTC(endedAt.getUTCFullYear(), endedAt.getUTCMonth(), endedAt.getUTCDate())));
      if (ymd < month.start || ymd > month.end) continue;
      const wk = weekOfMonthUTC(endedAt);
      buckets.set(wk, (buckets.get(wk) || 0) + Number(a?.total || 0));
    }

    if (buckets.size === 0) {
      for (const b of monthBookings) {
        const d = new Date(b.startsAt);
        if (Number.isNaN(d.getTime())) continue;
        const ymd = toYYYYMMDD(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())));
        if (ymd < month.start || ymd > month.end) continue;
        const sid = String(b?.serviceKey || '').trim();
        const s = sid ? serviceById.get(sid) : null;
        const amount = Number(s?.price || 0);
        const wk = weekOfMonthUTC(d);
        buckets.set(wk, (buckets.get(wk) || 0) + amount);
      }
    }

    const maxWeek = Math.max(4, ...Array.from(buckets.keys()));
    const items = [] as Array<{ name: string; total: number }>;
    for (let wk = 1; wk <= Math.min(5, maxWeek); wk++) {
      items.push({ name: `Sem ${wk}`, total: Math.max(0, buckets.get(wk) || 0) });
    }
    return items;
  }, [attendances, month.start, month.end, monthBookings, serviceById]);

  const topProcedures = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();

    const inc = (serviceKey: string, nameFallback: string, qty: number) => {
      const s = serviceById.get(serviceKey);
      const name = s?.name || nameFallback || '—';
      const prev = counts.get(serviceKey);
      counts.set(serviceKey, { name, count: (prev?.count || 0) + Math.max(0, qty) });
    };

    for (const a of attendances) {
      if (a?.status !== 'closed') continue;
      const endedAt = a?.endedAt ? new Date(a.endedAt) : null;
      if (!endedAt || Number.isNaN(endedAt.getTime())) continue;
      const ymd = toYYYYMMDD(new Date(Date.UTC(endedAt.getUTCFullYear(), endedAt.getUTCMonth(), endedAt.getUTCDate())));
      if (ymd < month.start || ymd > month.end) continue;

      if (a.baseService?.serviceKey) inc(a.baseService.serviceKey, a.baseService.name, a.baseService.quantity || 1);
      for (const s of a.extraServices || []) {
        if (s?.serviceKey) inc(s.serviceKey, s.name, s.quantity || 1);
      }
    }

    if (counts.size === 0) {
      for (const b of monthBookings) {
        const sid = String(b?.serviceKey || '').trim();
        if (!sid) continue;
        inc(sid, '', 1);
      }
    }

    const all = Array.from(counts.entries())
      .map(([id, v]) => ({ id, name: v.name, value: v.count }))
      .sort((a, b) => b.value - a.value);

    const top = all.slice(0, 4);
    const rest = all.slice(4).reduce((sum, x) => sum + x.value, 0);
    if (rest > 0) top.push({ id: 'outros', name: 'Outros', value: rest });
    return top;
  }, [attendances, month.start, month.end, monthBookings, serviceById]);

  const donutColors = useMemo(() => {
    return ['var(--primary-color)', 'color-mix(in srgb, var(--primary-color) 70%, white)', 'color-mix(in srgb, var(--primary-color) 45%, white)', 'color-mix(in srgb, var(--primary-color) 28%, white)', 'color-mix(in srgb, var(--primary-color) 15%, white)'];
  }, []);

  if (loading) {
    return (
      <div className="w-full max-w-full overflow-hidden">
        <div className="mx-auto max-w-7xl space-y-6">
          <div role="status" aria-label="Carregando painel" className="space-y-6">
            <Skeleton width={224} height={36} radius={8} />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Skeleton height={288} radius={12} className="lg:col-span-7" />
              <Skeleton height={288} radius={12} className="lg:col-span-5" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full overflow-hidden font-sans text-slate-900">
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-7">
        
        <PageHeader
          title="Visão geral"
          subtitle={`Acompanhe seus indicadores de ${monthLabel(monthAnchor)}`}
          actions={
            <div className="flex items-center gap-2 rounded-full bg-white p-1">
              <IconButton icon="chevron-left" label="Mês anterior" variant="ghost" onClick={() => setMonthAnchor((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)))} />
              <span className="px-2 text-center text-sm font-medium text-slate-900">{monthLabel(monthAnchor)}</span>
              <IconButton icon="chevron-right" label="Próximo mês" variant="ghost" onClick={() => setMonthAnchor((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)))} />
            </div>
          }
        />

        <NeedsYouTodayCard />

        <h2 className="sr-only">Indicadores e operação</h2>
        <section className="dashboard-kpis" aria-label="Resumo da agenda">
          <KpiCard label="Agendamentos hoje" value={todayBookings.length} icon="calendar-days" />
          <KpiCard label="Agendamentos no mês" value={monthBookings.length} icon="calendar-range" />
          <KpiCard label="Faturamento do mês" value={currencyBRL(monthRevenue)} icon="wallet" highlight />
          <KpiCard label="Serviços ativos" value={services.length} icon="briefcase" />
        </section>

        <WeakDaySuggestionsCard />

        {/* Top Grid: Daily & Upcoming */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 w-full">
          
          <DashboardCard title="Agenda de hoje" subtitle={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}>
            {todayBookings.length ? (
              <div className="flex flex-col">
                {todayBookings.slice(0, 5).map((b) => {
                  const sid = String(b?.serviceKey || '').trim();
                  const sname = sid ? serviceById.get(sid)?.name : '';
                  const label = b.customerName || b.phone || '—';
                  return (
                    <div key={b.id} className="flex items-center gap-4 border-b border-slate-200 py-3 first:pt-0 last:border-0 last:pb-0 min-h-14">
                      <div className="w-14 flex-shrink-0 text-base font-semibold text-slate-900">
                        {timeHHMM(b.startsAt)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">{label}</div>
                        <div className="truncate text-xs text-slate-500">{sname || ui.terms.serviceSingular}</div>
                      </div>
                    </div>
                  );
                })}
                {todayBookings.length > 5 && (
                  <div className="text-center text-xs font-medium text-slate-500 mt-2">
                    +{todayBookings.length - 5} outros agendamentos
                  </div>
                )}
              </div>
            ) : (
              <EmptyState message="Agenda livre para hoje." />
            )}
          </DashboardCard>

          <DashboardCard 
            title="Próximos atendimentos" 
            subtitle="Próximos dias"
            action={
              <div className="flex items-center gap-2">
                <Link to={`${PRODUCT.basePath}/agenda`} className="hidden sm:inline-flex min-h-11 sm:min-h-8 items-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors">
                  Ver completa
                </Link>
                <Link to={`${PRODUCT.basePath}/atendimento`} className="inline-flex min-h-11 sm:min-h-8 items-center justify-center rounded-lg bg-indigo-600 px-4 sm:px-3 text-xs font-medium text-white hover:bg-indigo-700 transition-colors">
                  Novo
                </Link>
              </div>
            }
          >
            {upcoming.length ? (
              <div className="flex flex-col">
                {upcoming.slice(0, 5).map((b) => {
                  const sid = String(b?.serviceKey || '').trim();
                  const sname = sid ? serviceById.get(sid)?.name : '';
                  const label = b.customerName || b.phone || '—';
                  const day = new Date(b.startsAt);
                  const dayKey = Number.isNaN(day.getTime()) ? '' : `${pad2(day.getDate())}/${pad2(day.getMonth() + 1)}`;
                  
                  return (
                      <div key={b.id} className="flex items-center justify-between gap-2 border-b border-slate-200 py-3 first:pt-0 last:border-0 last:pb-0 min-h-14">
                       <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="min-w-0 flex-1">
                             <div className="truncate text-sm font-medium text-slate-900">{label}</div>
                             <div className="truncate text-xs text-slate-500">{sname}</div>
                          </div>
                       </div>
                       <div className="text-right flex-shrink-0">
                          <div className="text-sm font-semibold text-slate-900">{timeHHMM(b.startsAt)}</div>
                          <div className="text-xs text-slate-500">{dayKey}</div>
                       </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState message="Sem agendamentos futuros." />
            )}
          </DashboardCard>

        </div>

        {/* Middle Grid: Financial & Top Services */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 w-full">
          
          <div className="lg:col-span-7 xl:col-span-8 w-full min-w-0">
            <DashboardCard 
              title="Faturamento mensal" 
              subtitle="Visão consolidada por semana"
              action={<div className="text-lg font-semibold text-slate-900 truncate">{currencyBRL(monthRevenue)}</div>}
              className="h-full min-h-80"
            >
               {revenueByWeek.some((x) => x.total > 0) ? (
                 <div className="h-full w-full pt-4 min-w-0 overflow-hidden">
                   <ResponsiveContainer width="100%" height={240}>
                     <BarChart data={revenueByWeek} barSize={40}>
                       <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgb(var(--n-200))" />
                       <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: 'rgb(var(--n-500))', fontSize: 11, fontWeight: 500 }} 
                          dy={10} 
                        />
                       <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          width={78}
                          tick={{ fill: 'rgb(var(--n-500))', fontSize: 11 }}
                          tickFormatter={(v) => {
                            const n = Number(v) || 0;
                            return n >= 1000 ? `R$ ${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${n.toLocaleString('pt-BR')}`;
                          }}
                        />
                       <Tooltip content={<CustomTooltip type="bar" />} cursor={{ fill: 'rgb(var(--n-100))', radius: 4 }} />
                       <Bar dataKey="total" fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
                     </BarChart>
                   </ResponsiveContainer>
                 </div>
               ) : (
                 <EmptyState message="Sem dados financeiros neste período." />
               )}
            </DashboardCard>
          </div>

          <div className="lg:col-span-5 xl:col-span-4 w-full min-w-0">
             <DashboardCard title="Populares" subtitle={`${ui.terms.servicesPlural} mais realizados`} className="h-full min-h-80">
                {topProcedures.length ? (
                  <div className="flex flex-col h-full justify-center w-full">
                    <div className="h-44 w-full relative min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie 
                            data={topProcedures} 
                            dataKey="value" 
                            nameKey="name" 
                            cx="50%" 
                            cy="50%" 
                            innerRadius={55} 
                            outerRadius={75} 
                            paddingAngle={5}
                            cornerRadius={4}
                            stroke="none"
                          >
                            {topProcedures.map((_, idx) => (
                              <Cell key={idx} fill={donutColors[idx % donutColors.length]} />
                            ))}
                          </Pie>
                          <Tooltip content={<CustomTooltip type="pie" />} />
                        </PieChart>
                      </ResponsiveContainer>
                      {/* Center Stats Overlay */}
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                         <div className="text-center">
                            <span className="block text-2xl font-bold text-slate-800">{topProcedures.reduce((acc, curr) => acc + curr.value, 0)}</span>
                            <span className="text-xs text-slate-500">Total</span>
                         </div>
                      </div>
                    </div>
                    
                    <div className="mt-4 space-y-2 w-full">
                       {topProcedures.slice(0, 3).map((p, idx) => (
                          <div key={p.id} className="flex items-center justify-between text-sm w-full gap-2">
                             <div className="flex items-center gap-2 min-w-0">
                                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: donutColors[idx % donutColors.length] }} />
                                <span className="text-slate-600 truncate">{p.name}</span>
                             </div>
                             <span className="font-semibold text-slate-900 flex-shrink-0">{p.value}</span>
                          </div>
                       ))}
                    </div>
                  </div>
                ) : (
                  <EmptyState message="Nenhum serviço registrado." />
                )}
             </DashboardCard>
          </div>
        </div>

        {/* Bottom: Calendar Grid */}
        <DashboardCard title="Visão geral do mês" subtitle="Distribuição de agendamentos">
          <div tabIndex={0} role="region" aria-label="Distribuição de agendamentos no mês" className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2">
            <div className="min-w-[38rem] w-full grid grid-cols-7 gap-px rounded-lg bg-slate-200 border border-slate-200 overflow-hidden">
              {WEEKDAYS.map((w) => (
                <div key={w} className="bg-slate-50 py-2 text-center text-xs font-medium text-slate-500">
                  {w}
                </div>
              ))}
              {month.days.map((d) => {
                const count = bookingsByDayCount.get(d.key) || 0;
                const isToday = d.key === todayKey;
                
                return (
                  <div
                    key={d.key}
                    className={`
                      relative min-h-20 p-2 transition-all hover:bg-slate-50
                      ${d.inMonth ? 'bg-white' : 'bg-slate-50/30'}
                      ${isToday ? 'bg-indigo-50 ring-inset ring-2 ring-indigo-600 z-10' : ''}
                    `}
                  >
                    <div className={`
                      text-xs font-medium mb-1
                      ${isToday ? 'text-indigo-600 font-bold' : d.inMonth ? 'text-slate-700' : 'text-slate-400'}
                    `}>
                      {d.date.getUTCDate()}
                    </div>
                    
                    {count > 0 && (
                      <div className="mt-2 flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 rounded-md bg-indigo-50 px-2 py-0.5 w-fit">
                          <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-indigo-500"></span>
                          <span className="text-xs font-medium text-indigo-600 truncate">{count} agend.</span>
                        </div>
                      </div>
                    )}
                    
                    {!d.inMonth && <div className="absolute inset-0 bg-slate-100/10 pointer-events-none" />}
                  </div>
                );
              })}
            </div>
          </div>
        </DashboardCard>

      </div>
    </div>
  );
}
