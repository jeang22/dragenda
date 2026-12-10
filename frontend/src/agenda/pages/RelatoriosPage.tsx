import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  Download,
  RefreshCw,
  Users,
  UserPlus,
  Repeat,
  DollarSign,
  CreditCard,
  XCircle,
  Ban,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Filter,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';

import {
  getAgendaAttendances,
  getAgendaBookingsRange,
  type AgendaAttendance,
  type AgendaBooking,
} from '@/agenda/services/agendaAttendance.service';
import { getAgendaServices, type AgendaService } from '@/agenda/services/agendaServices.service';
import { getAgendaProfessionals, type AgendaProfessional } from '@/agenda/services/agendaProfessionals.service';
import { getAgendaClients, type AgendaClient } from '@/agenda/services/agendaClients.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { DatePreset, ReportTab } from './RelatoriosPage.types';
import { pad2, toYYYYMMDD } from './RelatoriosPage.pad2';
import { clampDate, safeDateEnd, safeDateStart } from './RelatoriosPage.safeDateStart';
import { Card, KpiCard } from './RelatoriosPage.kpiCard';
import { ChartTooltip, WEEKDAYS, formatBRL, formatPct, isCancelledStatus, toCsv } from './RelatoriosPage.shared';

export function RelatoriosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<DatePreset>('month');

  const [services, setServices] = useState<AgendaService[]>([]);
  const [professionals, setProfessionals] = useState<AgendaProfessional[]>([]);
  const [clients, setClients] = useState<AgendaClient[]>([]);

  const [bookings, setBookings] = useState<AgendaBooking[]>([]);
  const [prevBookings, setPrevBookings] = useState<AgendaBooking[]>([]);
  const [attendances, setAttendances] = useState<AgendaAttendance[]>([]);

  const [filters, setFilters] = useState(() => {
    const now = new Date();
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    return {
      start: toYYYYMMDD(start),
      end: toYYYYMMDD(now),
      professionalKey: '' as string,
      serviceKey: '' as string,
      unit: '' as string,
      paymentMethod: '' as string,
    };
  });

  const exportedOnceRef = useRef(false);

  const activeTab: ReportTab = useMemo(() => {
    const tab = String(searchParams.get('tab') || '').trim();
    if (tab === 'overview' || tab === 'bookings' || tab === 'finance' || tab === 'clients' || tab === 'operations' || tab === 'marketing') {
      return tab;
    }
    return 'overview';
  }, [searchParams]);

  const setTab = (tab: ReportTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const serviceById = useMemo(() => new Map(services.map((s) => [s.id, s] as const)), [services]);
  const professionalById = useMemo(() => new Map(professionals.map((p) => [p.id, p] as const)), [professionals]);

  const startDate = useMemo(() => safeDateStart(filters.start), [filters.start]);
  const endDate = useMemo(() => safeDateEnd(filters.end), [filters.end]);
  const startMs = startDate?.getTime() ?? NaN;
  const endMs = endDate?.getTime() ?? NaN;
  const rangeDays = useMemo(() => {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return 0;
    return Math.max(1, Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1);
  }, [startMs, endMs]);

  const applyPreset = (next: DatePreset) => {
    const now = new Date();
    if (next === 'today') {
      const d = toYYYYMMDD(now);
      setFilters((s) => ({ ...s, start: d, end: d }));
    } else if (next === 'week') {
      const d = new Date(now);
      const dow = d.getDay();
      const mondayOffset = (dow + 6) % 7;
      const monday = new Date(d);
      monday.setDate(d.getDate() - mondayOffset);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      setFilters((s) => ({ ...s, start: toYYYYMMDD(monday), end: toYYYYMMDD(sunday) }));
    } else if (next === 'month') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      setFilters((s) => ({ ...s, start: toYYYYMMDD(first), end: toYYYYMMDD(last) }));
    }
  };

  const loadBase = async () => {
    const [srv, prof, cls] = await Promise.all([getAgendaServices(), getAgendaProfessionals(), getAgendaClients()]);
    setServices(Array.isArray(srv) ? srv.filter((s) => s?.active !== false) : []);
    setProfessionals(Array.isArray(prof) ? prof.filter((p) => p?.active !== false) : []);
    setClients(Array.isArray(cls) ? cls : []);
  };

  const loadRange = async () => {
    if (!filters.start || !filters.end) return;
    try {
      setLoading(true);
      const professionalKey = filters.professionalKey ? filters.professionalKey : null;
      const prevStart = safeDateStart(filters.start);
      const prevEnd = safeDateEnd(filters.end);
      const prevDays =
        prevStart && prevEnd && prevEnd.getTime() >= prevStart.getTime()
          ? Math.max(1, Math.round((prevEnd.getTime() - prevStart.getTime()) / (24 * 60 * 60 * 1000)) + 1)
          : 0;

      const prevEndDate = prevStart ? new Date(prevStart.getTime() - 1) : null;
      const prevStartDate = prevEndDate && prevDays ? new Date(prevEndDate.getTime() - (prevDays - 1) * 24 * 60 * 60 * 1000) : null;

      const prevStartStr = prevStartDate ? toYYYYMMDD(prevStartDate) : '';
      const prevEndStr = prevEndDate ? toYYYYMMDD(prevEndDate) : '';

      const [bookResp, attResp, prevBookResp] = await Promise.all([
        getAgendaBookingsRange({ start: filters.start, end: filters.end, professionalKey, includeCancelled: true }),
        getAgendaAttendances(),
        prevStartStr && prevEndStr
          ? getAgendaBookingsRange({ start: prevStartStr, end: prevEndStr, professionalKey, includeCancelled: true })
          : Promise.resolve({ bookings: [] } as any),
      ]);

      setBookings(Array.isArray((bookResp as any)?.bookings) ? ((bookResp as any).bookings as AgendaBooking[]) : []);
      setPrevBookings(Array.isArray((prevBookResp as any)?.bookings) ? ((prevBookResp as any).bookings as AgendaBooking[]) : []);
      setAttendances(Array.isArray((attResp as any)?.attendances) ? ((attResp as any).attendances as AgendaAttendance[]) : []);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao carregar relatórios'));
      setBookings([]);
      setPrevBookings([]);
      setAttendances([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadBase();
        if (!alive) return;
        await loadRange();
      } catch (e: any) {
        appLogger.error(e);
        toast.error(String(e?.message || 'Erro ao carregar base'));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadRange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.start, filters.end, filters.professionalKey]);

  useEffect(() => {
    if (!exportedOnceRef.current) {
      exportedOnceRef.current = true;
      setPreset('month');
      applyPreset('month');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredBookings = useMemo(() => {
    const serviceKey = String(filters.serviceKey || '').trim();
    const list = Array.isArray(bookings) ? bookings : [];
    return list.filter((b) => {
      if (serviceKey && String(b?.serviceKey || '').trim() !== serviceKey) return false;
      return true;
    });
  }, [bookings, filters.serviceKey]);

  const attendanceByBookingId = useMemo(() => {
    const map = new Map<string, AgendaAttendance>();
    for (const a of attendances || []) {
      if (!a?.bookingId) continue;
      map.set(String(a.bookingId), a);
    }
    return map;
  }, [attendances]);

  const closedAttendancesInRange = useMemo(() => {
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return [] as AgendaAttendance[];
    const prof = String(filters.professionalKey || '').trim();
    const serviceKey = String(filters.serviceKey || '').trim();
    const list = Array.isArray(attendances) ? attendances : [];
    return list.filter((a) => {
      if (a?.status !== 'closed') return false;
      const ended = a?.endedAt ? new Date(a.endedAt).getTime() : NaN;
      if (!Number.isFinite(ended) || ended < startMs || ended > endMs) return false;
      if (prof && String(a?.professionalKey || '').trim() !== prof) return false;
      if (serviceKey) {
        const base = String(a?.baseService?.serviceKey || '').trim();
        const extras = Array.isArray(a?.extraServices) ? a.extraServices : [];
        const has = base === serviceKey || extras.some((x) => String(x?.serviceKey || '').trim() === serviceKey);
        if (!has) return false;
      }
      return true;
    });
  }, [attendances, endMs, filters.professionalKey, filters.serviceKey, startMs]);

  const kpis = useMemo(() => {
    const all = filteredBookings;
    const totalBookings = all.length;
    const confirmed = all.filter((b) => String(b?.status || '').trim().toUpperCase() === 'CONFIRMED').length;
    const cancelled = all.filter((b) => isCancelledStatus(b?.status)).length;

    const nowMs = Date.now();
    const noShow = all.filter((b) => {
      if (isCancelledStatus(b?.status)) return false;
      const starts = new Date(String(b?.startsAt || '')).getTime();
      if (!Number.isFinite(starts) || starts >= nowMs) return false;
      return !attendanceByBookingId.has(String(b.id));
    }).length;

    let revenueNet = 0;
    let revenueGross = 0;
    let attendancesCount = 0;
    for (const a of closedAttendancesInRange) {
      attendancesCount += 1;
      const net = Number(a?.total || 0);
      revenueNet += Number.isFinite(net) ? net : 0;
      const before = Number((a as any)?.metadata?.discount?.totalBeforeDiscount);
      const gross = Number.isFinite(before) ? before : net;
      revenueGross += Number.isFinite(gross) ? gross : 0;
    }
    const ticketAvg = attendancesCount > 0 ? revenueNet / attendancesCount : 0;

    const startD = startDate;
    const endD = endDate;
    const newClients = clients.filter((c) => {
      const created = new Date(String(c?.createdAt || '')).getTime();
      if (!Number.isFinite(created)) return false;
      return startD && endD ? created >= startD.getTime() && created <= endD.getTime() : false;
    }).length;

    const recurring = clients.filter((c) => {
      const lastVisit = c?.lastVisitAt ? new Date(String(c.lastVisitAt)).getTime() : NaN;
      const created = new Date(String(c?.createdAt || '')).getTime();
      if (!Number.isFinite(lastVisit) || !Number.isFinite(created)) return false;
      if (!(startD && endD)) return false;
      const inRange = lastVisit >= startD.getTime() && lastVisit <= endD.getTime();
      const existedBefore = created < startD.getTime();
      return inRange && existedBefore;
    }).length;

    const prevTotal = prevBookings.length;
    const growthPct = prevTotal > 0 ? ((totalBookings - prevTotal) / prevTotal) * 100 : totalBookings > 0 ? 100 : 0;

    return {
      totalBookings,
      confirmed,
      cancelled,
      noShow,
      revenueNet,
      revenueGross,
      ticketAvg,
      newClients,
      recurring,
      growthPct,
    };
  }, [attendanceByBookingId, clients, closedAttendancesInRange, endDate, filteredBookings, prevBookings.length, startDate]);

  const bookingsByDay = useMemo(() => {
    if (!startDate || !endDate) return [] as Array<{ label: string; total: number }>;
    const buckets = new Map<string, number>();
    for (const b of filteredBookings) {
      const d = clampDate(new Date(String(b?.startsAt || '')));
      if (!d) continue;
      const key = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }

    const out: Array<{ label: string; total: number }> = [];
    const cur = new Date(startDate);
    while (cur.getTime() <= endDate.getTime()) {
      const key = `${pad2(cur.getDate())}/${pad2(cur.getMonth() + 1)}`;
      out.push({ label: key, total: buckets.get(key) || 0 });
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }, [endDate, filteredBookings, startDate]);

  const bookingsByService = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of filteredBookings) {
      const sid = String(b?.serviceKey || '').trim() || 'Sem serviço';
      if (isCancelledStatus(b?.status)) continue;
      counts.set(sid, (counts.get(sid) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([serviceKey, total]) => ({
        serviceKey,
        name: serviceById.get(serviceKey)?.name || serviceKey,
        total,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [filteredBookings, serviceById]);

  const bookingsByProfessional = useMemo(() => {
    const counts = new Map<string, { total: number; revenue: number; bookedMinutes: number }>();
    for (const b of filteredBookings) {
      if (isCancelledStatus(b?.status)) continue;
      const pid = String(b?.professionalKey || '').trim() || `Sem ${T.professionalLower}`;
      const sid = String(b?.serviceKey || '').trim();
      const duration = Number(b?.durationMinutes) || (sid ? Number(serviceById.get(sid)?.durationMinutes || 30) : 30);
      const item = counts.get(pid) || { total: 0, revenue: 0, bookedMinutes: 0 };
      item.total += 1;
      item.bookedMinutes += Math.max(5, Number.isFinite(duration) ? duration : 30);
      counts.set(pid, item);
    }
    for (const a of closedAttendancesInRange) {
      const pid = String(a?.professionalKey || '').trim() || `Sem ${T.professionalLower}`;
      const item = counts.get(pid) || { total: 0, revenue: 0, bookedMinutes: 0 };
      item.revenue += Number(a?.total || 0) || 0;
      counts.set(pid, item);
    }

    return Array.from(counts.entries())
      .map(([professionalKey, v]) => ({
        professionalKey,
        name: professionalById.get(professionalKey)?.name || professionalKey,
        total: v.total,
        revenue: v.revenue,
        bookedMinutes: v.bookedMinutes,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [closedAttendancesInRange, filteredBookings, professionalById, serviceById]);

  const revenueByDay = useMemo(() => {
    if (!startDate || !endDate) return [] as Array<{ label: string; total: number }>;
    const buckets = new Map<string, number>();
    for (const a of closedAttendancesInRange) {
      const d = clampDate(new Date(String(a?.endedAt || '')));
      if (!d) continue;
      const key = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`;
      buckets.set(key, (buckets.get(key) || 0) + Number(a?.total || 0));
    }
    const out: Array<{ label: string; total: number }> = [];
    const cur = new Date(startDate);
    while (cur.getTime() <= endDate.getTime()) {
      const key = `${pad2(cur.getDate())}/${pad2(cur.getMonth() + 1)}`;
      out.push({ label: key, total: Number((buckets.get(key) || 0).toFixed(2)) });
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  }, [closedAttendancesInRange, endDate, startDate]);

  const operational = useMemo(() => {
    let totalMinutes = 0;
    let totalCount = 0;
    for (const a of closedAttendancesInRange) {
      const s = clampDate(new Date(String(a?.startedAt || '')));
      const e = clampDate(new Date(String(a?.endedAt || '')));
      if (!s || !e) continue;
      const diff = (e.getTime() - s.getTime()) / 60000;
      if (!Number.isFinite(diff) || diff <= 0 || diff > 12 * 60) continue;
      totalMinutes += diff;
      totalCount += 1;
    }
    const avgMinutes = totalCount > 0 ? totalMinutes / totalCount : 0;

    const total = filteredBookings.length;
    const cancelled = filteredBookings.filter((b) => isCancelledStatus(b?.status)).length;
    const cancelRate = total > 0 ? (cancelled / total) * 100 : 0;
    const noShowRate = total > 0 ? (kpis.noShow / total) * 100 : 0;

    return {
      avgMinutes,
      cancelRate,
      noShowRate,
    };
  }, [closedAttendancesInRange, filteredBookings, kpis.noShow]);

  const heatmap = useMemo(() => {
    const hours = Array.from({ length: 13 }, (_, i) => i + 8); // 08..20
    const grid = new Map<string, number>();
    for (const b of filteredBookings) {
      if (isCancelledStatus(b?.status)) continue;
      const d = clampDate(new Date(String(b?.startsAt || '')));
      if (!d) continue;
      const dow = d.getDay();
      const hh = d.getHours();
      if (hh < 8 || hh > 20) continue;
      const key = `${dow}-${hh}`;
      grid.set(key, (grid.get(key) || 0) + 1);
    }
    let max = 0;
    for (const v of grid.values()) max = Math.max(max, v);
    return { hours, grid, max };
  }, [filteredBookings]);

  const exportCsv = () => {
    try {
      const rows: string[][] = [];
      rows.push(['Relatório Agenda']);
      rows.push(['Período', `${filters.start} → ${filters.end}`]);
      rows.push([`${T.professional}`, filters.professionalKey ? professionalById.get(filters.professionalKey)?.name || filters.professionalKey : 'Todos']);
      rows.push(['Serviço', filters.serviceKey ? serviceById.get(filters.serviceKey)?.name || filters.serviceKey : 'Todos']);
      rows.push([]);
      rows.push(['KPIs']);
      rows.push(['Total agendamentos', String(kpis.totalBookings)]);
      rows.push(['Confirmados', String(kpis.confirmed)]);
      rows.push(['Cancelamentos', String(kpis.cancelled)]);
      rows.push(['Faltas', String(kpis.noShow)]);
      rows.push(['Faturamento líquido', formatBRL(kpis.revenueNet)]);
      rows.push(['Faturamento bruto', formatBRL(kpis.revenueGross)]);
      rows.push(['Ticket médio (líquido)', formatBRL(kpis.ticketAvg)]);
      rows.push(['Novos clientes', String(kpis.newClients)]);
      rows.push(['Clientes recorrentes', String(kpis.recurring)]);
      rows.push([]);
      rows.push(['Agendamentos (detalhe)']);
      rows.push(['ID', 'Data/Hora', 'Cliente', 'Telefone', 'Serviço', `${T.professional}`, 'Status']);

      for (const b of filteredBookings) {
        const d = clampDate(new Date(String(b?.startsAt || '')));
        const dt = d ? `${toYYYYMMDD(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : String(b?.startsAt || '');
        const sName = b?.serviceKey ? serviceById.get(String(b.serviceKey))?.name || String(b.serviceKey) : '';
        const pName = b?.professionalKey ? professionalById.get(String(b.professionalKey))?.name || String(b.professionalKey) : '';
        rows.push([
          String(b.id),
          dt,
          String(b.customerName || ''),
          String(b.phone || ''),
          sName,
          pName,
          String(b.status || ''),
        ]);
      }

      rows.push([]);
      rows.push(['Atendimentos (fechados no período)']);
      rows.push(['ID', 'BookingID', 'Encerrado em', `${T.professional}`, 'Total líquido']);
      for (const a of closedAttendancesInRange) {
        rows.push([
          String(a.id),
          String(a.bookingId),
          String(a.endedAt || ''),
          a.professionalKey ? professionalById.get(String(a.professionalKey))?.name || String(a.professionalKey) : '',
          String(Number(a.total || 0)),
        ]);
      }

      const content = '\ufeff' + toCsv(rows);
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio-agenda-${filters.start}-${filters.end}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('CSV exportado');
    } catch (e) {
      appLogger.error(e);
      toast.error('Erro ao exportar CSV');
    }
  };

  const exportExcel = () => toast.message('Exportação Excel em breve');
  const exportPdf = () => toast.message('Exportação PDF em breve');

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 space-y-6 sm:space-y-8 font-sans text-slate-900 pb-20">
      <div className="mx-auto w-full max-w-7xl space-y-6 sm:space-y-8">
        
        {/* --- Header Section --- */}
        <div className="flex flex-col gap-4 w-full">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 w-full">
            <div className="w-full md:w-auto">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">Relatórios</h1>
              <p className="text-sm sm:text-base text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Visão executiva + agendamentos, financeiro, clientes e operação.
              </p>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto mt-2 md:mt-0">
              <button
                type="button"
                onClick={() => void loadRange()}
                disabled={loading}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                <RefreshCw size={16} className={`${loading ? 'animate-spin' : ''} shrink-0`} />
                <span className="hidden sm:inline">Atualizar</span>
              </button>

              <div className="flex flex-1 sm:flex-none relative w-full sm:w-auto">
                <button
                  type="button"
                  onClick={exportCsv}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-4 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-md shadow-indigo-200 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 active:scale-95 whitespace-nowrap"
                >
                  <Download size={16} className="shrink-0" />
                  <span className="hidden sm:inline">Exportar CSV</span>
                  <span className="sm:hidden">CSV</span>
                </button>
              </div>
            </div>
          </div>

          {/* Filtros Globais */}
          <Card className="p-4 sm:p-5 w-full overflow-visible">
            <div className="flex flex-col gap-4 sm:gap-5 w-full">
              
              {/* Tabs Scrollable */}
              <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0">
                <div className="flex items-center gap-2 min-w-max w-full">
                  {(
                    [
                      { id: 'overview', label: 'Visão geral' },
                      { id: 'bookings', label: 'Agendamentos' },
                      { id: 'finance', label: 'Financeiro' },
                      { id: 'clients', label: 'Clientes' },
                      { id: 'operations', label: 'Operação' },
                      { id: 'marketing', label: 'Marketing' },
                    ] as Array<{ id: ReportTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`min-h-[40px] sm:min-h-[36px] px-4 sm:px-3 rounded-lg sm:rounded-xl text-sm sm:text-xs font-semibold border transition-all whitespace-nowrap ${
                        activeTab === t.id
                          ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Períodos Presets */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0 pl-1 sm:pl-0">
                  <Filter size={14} className="text-indigo-500" />
                  Período
                </div>
                <div className="flex items-center gap-2 w-full overflow-x-auto custom-scrollbar pb-2 sm:pb-0 min-w-max sm:min-w-0">
                  {(
                    [
                      { id: 'today', label: 'Hoje' },
                      { id: 'week', label: 'Semana' },
                      { id: 'month', label: 'Mês' },
                      { id: 'custom', label: 'Custom' },
                    ] as Array<{ id: DatePreset; label: string }>
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPreset(p.id);
                        if (p.id !== 'custom') applyPreset(p.id);
                      }}
                      className={`min-h-[40px] sm:min-h-[32px] px-4 sm:px-3 rounded-lg sm:rounded-xl text-sm sm:text-xs font-semibold border transition-all whitespace-nowrap flex-1 sm:flex-none ${
                        preset === p.id
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Selects de Filtro */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4 w-full">
                <div className="w-full lg:col-span-1">
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">Início</label>
                  <div className="relative w-full">
                    <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="date"
                      value={filters.start}
                      onChange={(e) => {
                        setPreset('custom');
                        setFilters((s) => ({ ...s, start: e.target.value }));
                      }}
                      className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none"
                    />
                  </div>
                </div>
                <div className="w-full lg:col-span-1">
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">Fim</label>
                  <div className="relative w-full">
                    <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="date"
                      value={filters.end}
                      onChange={(e) => {
                        setPreset('custom');
                        setFilters((s) => ({ ...s, end: e.target.value }));
                      }}
                      className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none"
                    />
                  </div>
                </div>

                <div className="w-full lg:col-span-2">
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">{T.professional}</label>
                  <select
                    value={filters.professionalKey}
                    onChange={(e) => setFilters((s) => ({ ...s, professionalKey: e.target.value }))}
                    className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none pr-8 cursor-pointer bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%22%200%22%2020%22%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px] bg-no-repeat bg-[right_0.75rem_center]"
                  >
                    <option value="">Todos</option>
                    {professionals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-full lg:col-span-2">
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5 ml-1">Serviço</label>
                  <select
                    value={filters.serviceKey}
                    onChange={(e) => setFilters((s) => ({ ...s, serviceKey: e.target.value }))}
                    className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all appearance-none pr-8 cursor-pointer bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20width%3D%2220%22%20height%3D%2220%22%20viewBox%3D%220%22%200%22%2020%22%2020%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cpath%20d%3D%22M5%207.5L10%2012.5L15%207.5%22%20stroke%3D%22%2364748B%22%20stroke-width%3D%221.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E')] bg-[length:20px] bg-no-repeat bg-[right_0.75rem_center]"
                  >
                    <option value="">Todos</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* KPIs principais */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          <KpiCard title="Total de Agendamentos" value={loading ? '—' : String(kpis.totalBookings)} subtitle={`Δ vs período ant: ${formatPct(kpis.growthPct)}`} icon={CalendarIcon} tone="indigo" />
          <KpiCard title="Confirmados" value={loading ? '—' : String(kpis.confirmed)} icon={CheckCircle2} tone="green" />
          <KpiCard title="Cancelamentos" value={loading ? '—' : String(kpis.cancelled)} icon={XCircle} tone="red" />
          <KpiCard title="Faltas (No Show)" value={loading ? '—' : String(kpis.noShow)} icon={Ban} tone="amber" />
          <KpiCard title="Faturamento Líquido" value={loading ? '—' : formatBRL(kpis.revenueNet)} subtitle="Atendimentos finalizados" icon={DollarSign} tone="green" />
          <KpiCard title="Ticket Médio" value={loading ? '—' : formatBRL(kpis.ticketAvg)} icon={CreditCard} tone="slate" />
          <KpiCard title="Novos Clientes" value={loading ? '—' : String(kpis.newClients)} icon={UserPlus} tone="indigo" />
          <KpiCard title="Retenção (Recorrentes)" value={loading ? '—' : String(kpis.recurring)} icon={Repeat} tone="slate" />
        </div>

        {/* Visão geral (resumo) */}
        {activeTab === 'overview' ? (
          <div className="space-y-4 sm:space-y-6 w-full animate-in fade-in duration-300">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full">
              <Card className="p-4 sm:p-5 w-full">
                <div className="mb-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Agendamentos por período</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Evolução diária</p>
                </div>
                <div className="h-56 sm:h-64 w-full -ml-4 sm:ml-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={bookingsByDay} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} dy={10} interval={rangeDays > 20 ? 3 : 'preserveStartEnd'} />
                      <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip content={<ChartTooltip valueFormatter={(v: any) => `${v} agendamentos`} />} cursor={{ stroke: 'rgb(var(--n-200))', strokeWidth: 1, strokeDasharray: '4 4' }} />
                      <Line type="monotone" dataKey="total" stroke="rgb(var(--b-600))" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: 'rgb(var(--b-600))', stroke: '#fff', strokeWidth: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-4 sm:p-5 w-full">
                <div className="mb-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Faturamento por período</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Atendimentos finalizados</p>
                </div>
                <div className="h-56 sm:h-64 w-full -ml-4 sm:ml-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={revenueByDay} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} dy={10} interval={rangeDays > 20 ? 3 : 'preserveStartEnd'} />
                      <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} tickFormatter={(val) => `R$${val >= 1000 ? (val/1000).toFixed(0)+'k' : val}`} />
                      <Tooltip content={<ChartTooltip valueFormatter={(v: any) => formatBRL(Number(v || 0))} />} cursor={{ stroke: 'rgb(var(--n-200))', strokeWidth: 1, strokeDasharray: '4 4' }} />
                      <Line type="monotone" dataKey="total" stroke="rgb(var(--ok-500))" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: 'rgb(var(--ok-500))', stroke: '#fff', strokeWidth: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full">
              <Card className="w-full">
                <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Top Serviços</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Mais agendados no período</p>
                </div>
                <div className="p-0 sm:p-2 w-full overflow-x-auto custom-scrollbar">
                  <div className="min-w-[400px] w-full">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50/50 border-b border-slate-100">
                        <tr>
                          <th className="text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3">Serviço</th>
                          <th className="text-right text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3">Quantidade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {bookingsByService.map((s) => (
                          <tr key={s.serviceKey} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-semibold text-slate-700 truncate">{s.name}</td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-bold text-indigo-600 text-right">{s.total}</td>
                          </tr>
                        ))}
                        {bookingsByService.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="px-4 sm:px-6 py-8 text-center text-sm text-slate-500">
                              Sem dados para exibir no período.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card>

              <Card className="w-full">
                <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/50">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Top {T.professionals}</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Desempenho da equipe</p>
                </div>
                <div className="p-0 sm:p-2 w-full overflow-x-auto custom-scrollbar">
                  <div className="min-w-[500px] w-full">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50/50 border-b border-slate-100">
                        <tr>
                          <th className="text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3">{T.professional}</th>
                          <th className="text-right text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3">Agendamentos</th>
                          <th className="text-right text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3">Faturamento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {bookingsByProfessional.map((p) => (
                          <tr key={p.professionalKey} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-semibold text-slate-700 truncate">{p.name}</td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-bold text-slate-900 text-right">{p.total}</td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-bold text-emerald-600 text-right">{formatBRL(p.revenue)}</td>
                          </tr>
                        ))}
                        {bookingsByProfessional.length === 0 ? (
                          <tr>
                            <td colSpan={3} className="px-4 sm:px-6 py-8 text-center text-sm text-slate-500">
                              Sem dados para exibir no período.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        ) : null}

        {/* Relatórios de Agendamentos */}
        {activeTab === 'bookings' ? (
          <div className="space-y-4 sm:space-y-6 w-full animate-in fade-in duration-300">
            <Card className="p-4 sm:p-5 w-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Evolução de Agendamentos</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Volume diário na janela selecionada</p>
                </div>
                <div className="text-xs font-semibold shrink-0 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                  {kpis.growthPct >= 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-600">
                      <TrendingUp size={14} /> Crescimento: {formatPct(kpis.growthPct)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-rose-600">
                      <TrendingDown size={14} /> Queda: {formatPct(Math.abs(kpis.growthPct))}
                    </span>
                  )}
                </div>
              </div>
              <div className="h-56 sm:h-64 w-full -ml-4 sm:ml-0 mt-6">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={bookingsByDay} margin={{ top: 10, right: 10, bottom: 0, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} dy={10} interval={rangeDays > 20 ? 3 : 'preserveStartEnd'} />
                    <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<ChartTooltip valueFormatter={(v: any) => `${v} agendamentos`} />} cursor={{ stroke: 'rgb(var(--n-200))', strokeWidth: 1, strokeDasharray: '4 4' }} />
                    <Line type="monotone" dataKey="total" stroke="rgb(var(--b-600))" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: 'rgb(var(--b-600))', stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full">
              <Card className="p-4 sm:p-5 w-full">
                <div className="mb-6">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Agendamentos por serviço</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Ranking dos serviços mais vendidos</p>
                </div>
                <div className="h-64 sm:h-72 w-full -ml-4 sm:ml-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bookingsByService} margin={{ top: 10, right: 10, bottom: 40, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'rgb(var(--n-500))' }} interval={0} angle={-35} textAnchor="end" height={60} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip content={<ChartTooltip valueFormatter={(v: any) => `${v} agendamentos`} />} cursor={{ fill: 'rgb(var(--n-50))' }} />
                      <Bar dataKey="total" fill="rgb(var(--b-400))" radius={[6, 6, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-4 sm:p-5 w-full">
                <div className="mb-6">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Agendamentos por {T.professionalLower}</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Quem mais atendeu no período</p>
                </div>
                <div className="h-64 sm:h-72 w-full -ml-4 sm:ml-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bookingsByProfessional} margin={{ top: 10, right: 10, bottom: 40, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'rgb(var(--n-500))' }} interval={0} angle={-35} textAnchor="end" height={60} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip content={<ChartTooltip valueFormatter={(v: any) => `${v} agendamentos`} />} cursor={{ fill: 'rgb(var(--n-50))' }} />
                      <Bar dataKey="total" fill="rgb(var(--b-500))" radius={[6, 6, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <Card className="p-4 sm:p-5 w-full overflow-hidden">
              <div className="mb-4 sm:mb-6">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Mapa de Calor (Horários)</h2>
                <p className="text-[10px] sm:text-xs text-slate-500 truncate">Concentração de agendamentos por dia/hora</p>
              </div>

              <div className="w-full overflow-x-auto custom-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-2">
                <div className="min-w-[800px] w-full">
                  <table className="w-full border-separate border-spacing-1">
                    <thead>
                      <tr>
                        <th className="sticky left-0 bg-white z-10 text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 p-2 sm:p-3 w-16">Hora</th>
                        {WEEKDAYS.map((w) => (
                          <th key={w} className="text-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 p-2 sm:p-3">
                            {w}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {heatmap.hours.map((hh) => (
                        <tr key={hh}>
                          <td className="sticky left-0 bg-white z-10 text-xs sm:text-sm font-bold text-slate-600 p-2 sm:p-3 shadow-[1px_0_0_0_#f1f5f9]">{pad2(hh)}:00</td>
                          {WEEKDAYS.map((_, dow) => {
                            const v = heatmap.grid.get(`${dow}-${hh}`) || 0;
                            const intensity = heatmap.max > 0 ? v / heatmap.max : 0;
                            const bg =
                              intensity <= 0
                                ? 'bg-slate-50/50'
                                : intensity < 0.34
                                  ? 'bg-indigo-100/50 text-indigo-700'
                                  : intensity < 0.67
                                    ? 'bg-indigo-300 text-indigo-900'
                                    : 'bg-indigo-500 text-white shadow-sm';
                            return (
                              <td key={`${dow}-${hh}`} className="p-1">
                                 <div className={`w-full h-10 sm:h-12 rounded-lg flex items-center justify-center text-xs font-bold transition-colors ${bg}`}>
                                   {v > 0 ? v : ''}
                                 </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          </div>
        ) : null}

        {/* Relatórios Financeiros */}
        {activeTab === 'finance' ? (
          <div className="w-full animate-in fade-in duration-300">
            <Card className="p-4 sm:p-6 w-full">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 sm:mb-8">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Evolução do Faturamento</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Curva diária de receitas (Líquido)</p>
                </div>
                <div className="flex flex-col items-start sm:items-end bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 w-full sm:w-auto">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">Líquido Período</div>
                  <div className="text-xl sm:text-2xl font-black text-emerald-600">{loading ? '—' : formatBRL(kpis.revenueNet)}</div>
                  <div className="text-[10px] text-slate-400 font-medium mt-0.5">Bruto: {loading ? '—' : formatBRL(kpis.revenueGross)}</div>
                </div>
              </div>

              <div className="h-56 sm:h-72 w-full -ml-4 sm:ml-0 mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={revenueByDay} margin={{ top: 10, right: 10, bottom: 0, left: -10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--n-200))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} dy={10} interval={rangeDays > 20 ? 3 : 'preserveStartEnd'} />
                    <YAxis tick={{ fontSize: 10, fill: 'rgb(var(--n-500))' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v >= 1000 ? (v/1000).toFixed(0)+'k' : v}`} />
                    <Tooltip content={<ChartTooltip valueFormatter={(v: any) => formatBRL(Number(v || 0))} />} cursor={{ stroke: 'rgb(var(--n-200))', strokeWidth: 1, strokeDasharray: '4 4' }} />
                    <Line type="monotone" dataKey="total" stroke="rgb(var(--ok-500))" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: 'rgb(var(--ok-500))', stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg"><CreditCard size={14} /></div>
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">Ticket Médio</div>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-slate-900">{loading ? '—' : formatBRL(kpis.ticketAvg)}</div>
                </div>
                <div className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-1.5 bg-rose-100 text-rose-600 rounded-lg"><XCircle size={14} /></div>
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-rose-700">Perda: Cancelamentos</div>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-rose-700">
                    {loading
                      ? '—'
                      : formatBRL(
                          filteredBookings
                            .filter((b) => isCancelledStatus(b?.status))
                            .map((b) => serviceById.get(String(b?.serviceKey || '').trim())?.price || 0)
                            .reduce((a, b) => a + Number(b || 0), 0)
                        )}
                  </div>
                  <div className="text-[10px] text-rose-500 font-medium mt-1">Valor estimado</div>
                </div>
                <div className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4 sm:p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-1.5 bg-amber-100 text-amber-600 rounded-lg"><Ban size={14} /></div>
                    <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-amber-700">Perda: Faltas (No Show)</div>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-amber-700">
                    {loading
                      ? '—'
                      : formatBRL(
                          filteredBookings
                            .filter((b) => {
                              if (isCancelledStatus(b?.status)) return false;
                              const starts = new Date(String(b?.startsAt || '')).getTime();
                              if (!Number.isFinite(starts) || starts >= Date.now()) return false;
                              return !attendanceByBookingId.has(String(b.id));
                            })
                            .map((b) => serviceById.get(String(b?.serviceKey || '').trim())?.price || 0)
                            .reduce((a, b) => a + Number(b || 0), 0)
                        )}
                  </div>
                  <div className="text-[10px] text-amber-600 font-medium mt-1">Valor estimado</div>
                </div>
              </div>

              <div className="mt-6 text-[10px] sm:text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
                <strong className="text-slate-700">Nota:</strong> O módulo financeiro não considera ainda as formas de pagamento individuais neste report (PIX/Cartão/Dinheiro), os dados refletem os totais brutos e líquidos.
              </div>
            </Card>
          </div>
        ) : null}

        {/* Relatórios de Clientes */}
        {activeTab === 'clients' ? (
          <div className="space-y-4 sm:space-y-6 w-full animate-in fade-in duration-300">
            <Card className="p-4 sm:p-6 w-full">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 w-full">
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Desempenho da Carteira</h2>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Aquisição e retenção de clientes</p>
                </div>
                <div className="flex items-center gap-3 bg-slate-50 px-4 py-2 rounded-xl border border-slate-100 w-full sm:w-auto">
                  <Users size={20} className="text-indigo-500 shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">Total Cadastrados</span>
                    <span className="text-lg sm:text-xl font-black text-slate-900 leading-none">{clients.length}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm w-full">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Novos Cadastros</div>
                  <div className="mt-1 sm:mt-2 text-xl sm:text-3xl font-black text-indigo-600">{loading ? '—' : kpis.newClients}</div>
                  <div className="mt-1 text-[9px] sm:text-[10px] font-medium text-slate-400 truncate">No período filtrado</div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm w-full">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Retenção (Retorno)</div>
                  <div className="mt-1 sm:mt-2 text-xl sm:text-3xl font-black text-emerald-600">{loading ? '—' : kpis.recurring}</div>
                  <div className="mt-1 text-[9px] sm:text-[10px] font-medium text-slate-400 truncate">Já existiam e voltaram</div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-3 sm:p-5 shadow-sm w-full">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Base Ativa (90d)</div>
                  <div className="mt-1 sm:mt-2 text-xl sm:text-3xl font-black text-slate-900">
                    {clients.filter((c) => {
                      const last = new Date(String(c?.lastInteractionAt || '')).getTime();
                      return Number.isFinite(last) && last >= Date.now() - 90 * 24 * 60 * 60 * 1000;
                    }).length}
                  </div>
                  <div className="mt-1 text-[9px] sm:text-[10px] font-medium text-slate-400 truncate">Interagiram nos ult. 90d</div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-rose-100 bg-rose-50/50 p-3 sm:p-5 shadow-sm w-full">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-rose-700 truncate">Evasão (Inativos &gt;90d)</div>
                  <div className="mt-1 sm:mt-2 text-xl sm:text-3xl font-black text-rose-600">
                    {clients.filter((c) => {
                      const last = new Date(String(c?.lastInteractionAt || '')).getTime();
                      return !Number.isFinite(last) || last < Date.now() - 90 * 24 * 60 * 60 * 1000;
                    }).length}
                  </div>
                  <div className="mt-1 text-[9px] sm:text-[10px] font-medium text-rose-500 truncate">Sem interação &gt; 90d</div>
                </div>
              </div>
            </Card>

            <Card className="w-full overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">Alerta de Evasão (60 dias)</h3>
                  <p className="text-[10px] sm:text-xs text-slate-500 truncate">Clientes que não retornam há mais de 60 dias (Últimos 10)</p>
                </div>
                <button className="hidden sm:flex text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline">Ver Lista Completa</button>
              </div>
              
              <div className="w-full overflow-x-auto custom-scrollbar p-0 sm:p-2">
                <div className="min-w-[600px] w-full">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50/50 sm:bg-transparent">
                      <tr>
                        <th className="text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3 border-b border-slate-100">Cliente</th>
                        <th className="text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3 border-b border-slate-100">WhatsApp</th>
                        <th className="text-left text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 px-4 sm:px-6 py-3 border-b border-slate-100">Última visita</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {clients
                        .map((c) => ({
                          c,
                          last: c?.lastVisitAt ? new Date(String(c.lastVisitAt)).getTime() : NaN,
                        }))
                        .filter((x) => Number.isFinite(x.last) && x.last < Date.now() - 60 * 24 * 60 * 60 * 1000)
                        .sort((a, b) => a.last - b.last)
                        .slice(0, 10)
                        .map(({ c, last }) => (
                          <tr key={c.phone} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-semibold text-slate-900 truncate">{c.name || 'Sem nome'}</td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-mono text-slate-600">{String(c.phone || '').replace(/(\d{2})(\d{4,5})(\d{4})/, '$1*****$3')}</td>
                            <td className="px-4 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-medium text-rose-600">{new Date(last).toLocaleDateString('pt-BR')}</td>
                          </tr>
                        ))}
                      {clients.filter((c) => c?.lastVisitAt).length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-4 sm:px-6 py-8 text-center text-sm text-slate-500">
                            Não há dados históricos suficientes para gerar este relatório.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          </div>
        ) : null}

        {/* Relatórios Operacionais */}
        {activeTab === 'operations' ? (
          <div className="w-full animate-in fade-in duration-300">
            <Card className="p-4 sm:p-6 w-full">
              <div className="mb-4 sm:mb-6">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Eficiência Operacional</h2>
                <p className="text-[10px] sm:text-xs text-slate-500 truncate">Métricas de execução e ociosidade no período</p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm w-full flex flex-col justify-between">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Tempo Médio Atend.</div>
                  <div className="mt-2 text-xl sm:text-3xl font-black text-indigo-600">{loading ? '—' : `${operational.avgMinutes.toFixed(0)}`} <span className="text-sm font-semibold text-slate-400 lowercase">min</span></div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm w-full flex flex-col justify-between">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Taxa de Cancelamento</div>
                  <div className="mt-2 text-xl sm:text-3xl font-black text-rose-600">{loading ? '—' : formatPct(operational.cancelRate)}</div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm w-full flex flex-col justify-between">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Taxa de Faltas (No Show)</div>
                  <div className="mt-2 text-xl sm:text-3xl font-black text-amber-600">{loading ? '—' : formatPct(operational.noShowRate)}</div>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm w-full flex flex-col justify-between">
                  <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate">Atendimentos Concluídos</div>
                  <div className="mt-2 text-xl sm:text-3xl font-black text-emerald-600">{loading ? '—' : String(closedAttendancesInRange.length)}</div>
                </div>
              </div>

              <div className="mt-6 p-4 rounded-xl border border-indigo-100 bg-indigo-50/50 flex items-start gap-3 w-full">
                <span className="text-xl shrink-0 leading-none">💡</span>
                <p className="text-[10px] sm:text-xs text-indigo-800 leading-relaxed font-medium">
                  <strong>Ocupação da Agenda:</strong> Para um cálculo 100% preciso da taxa de ocupação, o sistema precisará correlacionar a jornada de trabalho padrão, bloqueios manuais e tempo dos serviços. Essa funcionalidade avançada será liberada no próximo update do motor de IA.
                </p>
              </div>
            </Card>
          </div>
        ) : null}

        {/* Marketing (origens) */}
        {activeTab === 'marketing' ? (
          <div className="w-full animate-in fade-in duration-300">
            <Card className="p-4 sm:p-6 w-full">
              <div className="mb-4 sm:mb-6">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Performance de Canais (Marketing)</h2>
                <p className="text-[10px] sm:text-xs text-slate-500 truncate">Distribuição da base de clientes por origem de entrada</p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                {Array.from(
                  clients.reduce((acc, c) => {
                    const key = String((c as any)?.originFirst || 'Desconhecida');
                    acc.set(key, (acc.get(key) || 0) + 1);
                    return acc;
                  }, new Map<string, number>()).entries()
                )
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([k, v]) => {
                    const formatOrigin = (orig: string) => {
                      if(orig === 'totem_checkin') return 'Totem Check-in';
                      if(orig === 'totem_booking') return 'Totem Agend.';
                      if(orig === 'site_booking') return 'Site Web';
                      if(orig === 'ai_booking') return 'IA WhatsApp';
                      if(orig === 'whatsapp') return 'WhatsApp Lnk';
                      if(orig === 'atendimento') return 'Painel (Manual)';
                      if(orig === 'importacao') return 'Importado CSV';
                      return orig;
                    }
                    return (
                      <div key={k} className="rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm w-full flex flex-col justify-between">
                        <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 truncate" title={formatOrigin(k)}>{formatOrigin(k)}</div>
                        <div className="mt-2 text-2xl sm:text-3xl font-black text-slate-900">{v}</div>
                        <div className="mt-1 text-[9px] sm:text-[10px] font-medium text-slate-400">
                          {clients.length > 0 ? ((v / clients.length) * 100).toFixed(1) : 0}% da base
                        </div>
                      </div>
                    )
                  })}
              </div>

              <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-start gap-3 w-full">
                <span className="text-xl shrink-0 leading-none">📊</span>
                <p className="text-[10px] sm:text-xs text-slate-600 leading-relaxed font-medium">
                  Deseja rastrear campanhas específicas (Instagram Ads, Google, Influenciadores)? Utilize os links com parâmetros UTM no Site de Agendamento. O sistema fará a leitura automática e atribuirá a origem correta.
                </p>
              </div>
            </Card>
          </div>
        ) : null}

      </div>
    </div>
  );
}