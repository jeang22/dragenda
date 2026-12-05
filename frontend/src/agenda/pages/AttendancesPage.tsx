import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { getAgendaProfessionals } from '@/agenda/services/agendaProfessionals.service';
import { getAgendaServices } from '@/agenda/services/agendaServices.service';
import { getAgendaStockProducts } from '@/agenda/services/agendaStock.service';
import {
  finishAgendaAttendance,
  getAgendaAttendances,
  getAgendaBookings,
  startAgendaAttendance,
  type AgendaAttendance,
  validateAgendaCoupon,
  type AttendanceProductLineInput,
  type AttendanceServiceLineInput,
} from '@/agenda/services/agendaAttendance.service';
import { getAgendaLoyaltyCard, type AgendaLoyaltyCard } from '@/agenda/services/agendaLoyalty.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { Icons, SectionTitle, formatBRL, todayYYYYMMDD } from './AttendancesPage.shared';

// --- Página Principal ---

export function AttendancesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [date, setDate] = useState(todayYYYYMMDD());
  const [professionalFilter, setProfessionalFilter] = useState<string>('');
  const [forceCouponPhoneMismatch, setForceCouponPhoneMismatch] = useState(false);

  const [bookings, setBookings] = useState<any[]>([]);
  const [attendances, setAttendances] = useState<AgendaAttendance[]>([]);

  const [services, setServices] = useState<any[]>([]);
  const [professionals, setProfessionals] = useState<any[]>([]);
  const [sellableProducts, setSellableProducts] = useState<any[]>([]);

  const [finishingId, setFinishingId] = useState<string | null>(null);
  const [baseServiceKeyOverride, setBaseServiceKeyOverride] = useState<string>('');
  const [extraServices, setExtraServices] = useState<Record<string, number>>({});
  const [extraProducts, setExtraProducts] = useState<Record<string, number>>({});

  const [couponCode, setCouponCode] = useState('');
  const [couponState, setCouponState] = useState<
    | { status: 'idle' }
    | { status: 'checking' }
    | { status: 'valid'; code: string; percent: number; discountAmount: number }
    | { status: 'invalid'; message: string }
  >({ status: 'idle' });

  // Cartão fidelidade do cliente do atendimento em fechamento.
  const [loyalty, setLoyalty] = useState<{ card: AgendaLoyaltyCard; rewardServiceKey: string | null; allowCoupon: boolean } | null>(null);
  const [useReward, setUseReward] = useState(false);

  const serviceById = useMemo(() => {
    const m = new Map<string, any>();
    for (const s of services) m.set(String(s?.id || '').trim(), s);
    return m;
  }, [services]);

  const professionalById = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of professionals) m.set(String(p?.id || '').trim(), p);
    return m;
  }, [professionals]);

  const productById = useMemo(() => {
    const m = new Map<string, any>();
    for (const p of sellableProducts) m.set(String(p?.id || '').trim(), p);
    return m;
  }, [sellableProducts]);

  const openAttendances = useMemo(() => attendances.filter((a) => a.status === 'open'), [attendances]);

  const attendedBookingIds = useMemo(() => {
    const s = new Set<string>();
    for (const a of attendances) {
      const bookingId = String((a as any)?.bookingId || '').trim();
      if (bookingId) s.add(bookingId);
    }
    return s;
  }, [attendances]);

  const startedBookingIds = useMemo(() => {
    const s = new Set<string>();
    for (const a of openAttendances) s.add(a.bookingId);
    return s;
  }, [openAttendances]);

  const bookingsToStart = useMemo(() => {
    // Importante: depois de encerrar um atendimento (status=closed), ele não deve voltar para a fila.
    // Então excluímos qualquer bookingId que já tenha atendimento (open ou closed).
    const base = bookings.filter((b) => !attendedBookingIds.has(String((b as any)?.id)));
    if (!professionalFilter) return base;
    return base.filter((b: any) => String(b.professionalKey || '').trim() === professionalFilter);
  }, [bookings, attendedBookingIds, professionalFilter]);

  const openAttendancesFiltered = useMemo(() => {
    if (!professionalFilter) return openAttendances;
    return openAttendances.filter((a) => String(a.professionalKey || '').trim() === professionalFilter);
  }, [openAttendances, professionalFilter]);

  const finishingAttendance = useMemo(() => {
    return finishingId ? openAttendances.find((a) => a.id === finishingId) || null : null;
  }, [finishingId, openAttendances]);

  const preview = useMemo(() => {
    const a = finishingAttendance;
    if (!a) return { base: 0, total: 0 };

    const baseQty = a.baseService ? Number(a.baseService.quantity || 1) : 1;
    const overrideKey = String(baseServiceKeyOverride || '').trim();
    const fallbackKey = String((a as any)?.baseService?.serviceKey || '').trim();
    const key = overrideKey || fallbackKey;
    const fromSettings = key ? serviceById.get(key) : null;
    const baseUnit = fromSettings ? Number(fromSettings.price || 0) : a.baseService ? Number(a.baseService.unitPrice || 0) : 0;
    const base = a.baseService || key ? baseUnit * baseQty : 0;

    const servicesTotal = Object.entries(extraServices).reduce((sum, [serviceKey, qty]) => {
      const q = Number(qty);
      if (!Number.isFinite(q) || q <= 0) return sum;
      const s = serviceById.get(serviceKey);
      const unit = s ? Number(s.price || 0) : 0;
      return sum + unit * q;
    }, 0);
    const productsTotal = Object.entries(extraProducts).reduce((sum, [productId, qty]) => {
      const q = Number(qty);
      if (!Number.isFinite(q) || q <= 0) return sum;
      const p = productById.get(productId);
      const unit = p ? Number(p.salePrice ?? p.price ?? 0) : 0;
      return sum + unit * q;
    }, 0);
    return { base, total: Math.max(0, Number((base + servicesTotal + productsTotal).toFixed(2))) };
  }, [baseServiceKeyOverride, extraProducts, extraServices, finishingAttendance, productById, serviceById]);
  const previewTotal = preview.total;

  // Mesma conta do backend: recompensa até o valor do serviço base; % do cupom sobre o que sobrar.
  const rewardService = loyalty?.rewardServiceKey ? serviceById.get(loyalty.rewardServiceKey) : null;
  const rewardDiscount = useReward && rewardService ? Math.max(0, Math.min(Number(rewardService.price || 0), preview.base, previewTotal)) : 0;
  const couponDiscount =
    couponState.status !== 'valid' ? 0 : useReward ? Number((((previewTotal - rewardDiscount) * couponState.percent) / 100).toFixed(2)) : couponState.discountAmount;
  const finalTotal = Math.max(0, Number((previewTotal - rewardDiscount - couponDiscount).toFixed(2)));
  const couponBlockedByReward = useReward && !loyalty?.allowCoupon;

  const load = async () => {
    setLoading(true);
    try {
      const [bResp, aResp, s, p, stock] = await Promise.all([
        getAgendaBookings(date),
        getAgendaAttendances(),
        getAgendaServices(),
        getAgendaProfessionals(),
        getAgendaStockProducts(),
      ]);

      setBookings((bResp as any)?.bookings || []);
      setAttendances((aResp as any)?.attendances || []);
      setServices(Array.isArray(s) ? s : []);
      setProfessionals(Array.isArray(p) ? p : []);
      setSellableProducts(
        (Array.isArray(stock) ? stock : [])
          .filter((x: any) => x?.active !== false)
          .filter((x: any) => x?.soldToCustomer === true || String(x?.type || '') === 'sellable')
      );
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar atendimentos'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  useEffect(() => {
    if (couponState.status === 'valid') setCouponState({ status: 'idle' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewTotal]);

  const start = async (bookingId: string) => {
    setSaving(true);
    try {
      await startAgendaAttendance(bookingId);
      toast.success('Atendimento iniciado com sucesso.');
      await load();
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao iniciar atendimento'));
    } finally {
      setSaving(false);
    }
  };

  const openFinish = (attendanceId: string) => {
    const a = openAttendances.find((x) => x.id === attendanceId) || null;
    setFinishingId(attendanceId);
    setBaseServiceKeyOverride(String((a as any)?.baseService?.serviceKey || '').trim());
    setExtraServices({});
    setExtraProducts({});
    setCouponCode('');
    setCouponState({ status: 'idle' });
    setForceCouponPhoneMismatch(false);
    setUseReward(false);
    setLoyalty(null);
    const phone = String((a as any)?.phone || '').trim();
    if (phone) {
      getAgendaLoyaltyCard(phone)
        .then((r) => {
          if (r?.enabled && r.card) setLoyalty({ card: r.card, rewardServiceKey: r.rewardServiceKey ?? null, allowCoupon: !!r.allowCouponWithLoyalty });
        })
        .catch((e) => appLogger.error(e));
    }
  };

  const toggleReward = () => {
    const next = !useReward;
    setUseReward(next);
    if (next && !loyalty?.allowCoupon) {
      setCouponCode('');
      setCouponState({ status: 'idle' });
      setForceCouponPhoneMismatch(false);
    }
  };

  const validateCoupon = async () => {
    const code = String(couponCode || '').trim();
    if (!code) {
      setCouponState({ status: 'idle' });
      setForceCouponPhoneMismatch(false);
      return;
    }

    setCouponState({ status: 'checking' });
    try {
      const phone = String((finishingAttendance as any)?.phone || '').trim() || null;
      const resp = await validateAgendaCoupon({ code, total: previewTotal, phone });

      // Caso especial: cupom vinculado a outro telefone.
      if ((resp as any)?.success && (resp as any)?.reason === 'phone_mismatch' && (resp as any)?.coupon) {
        const msg = String((resp as any)?.message || 'Cupom vinculado a outro telefone. Deseja usar mesmo assim?');
        const ok = window.confirm(msg);
        if (!ok) {
          setForceCouponPhoneMismatch(false);
          setCouponState({ status: 'invalid', message: 'Cupom não aplicado.' });
          return;
        }
        setForceCouponPhoneMismatch(true);
        const percent = Number((resp as any).coupon.percent || 0);
        const discountAmount = Number((resp as any).discount || 0);
        setCouponState({ status: 'valid', code: String((resp as any).coupon.code || code), percent, discountAmount });
        return;
      }

      setForceCouponPhoneMismatch(false);

      if (!(resp as any)?.success || !(resp as any)?.valid || !(resp as any)?.coupon) {
        setCouponState({ status: 'invalid', message: String((resp as any)?.message || 'Cupom inválido.') });
        return;
      }

      const percent = Number((resp as any).coupon.percent || 0);
      const discountAmount = Number((resp as any).discount || 0);
      setCouponState({ status: 'valid', code: String((resp as any).coupon.code || code), percent, discountAmount });
    } catch (e: any) {
      appLogger.error(e);
      setForceCouponPhoneMismatch(false);
      setCouponState({ status: 'invalid', message: String(e?.message || 'Falha ao validar cupom.') });
    }
  };

  const finish = async () => {
    if (!finishingAttendance) return;
    const extraServicesPayload: AttendanceServiceLineInput[] = Object.entries(extraServices)
      .map(([serviceKey, qty]) => ({ serviceKey, quantity: Number(qty) }))
      .filter((x) => !!x.serviceKey && Number.isFinite(x.quantity) && x.quantity > 0)
      .map((x) => ({ serviceKey: x.serviceKey, quantity: Math.max(1, Math.round(x.quantity)) }));

    const extraProductsPayload: AttendanceProductLineInput[] = Object.entries(extraProducts)
      .map(([productId, qty]) => ({ productId, quantity: Number(qty) }))
      .filter((x) => !!x.productId && Number.isFinite(x.quantity) && x.quantity > 0)
      .map((x) => ({ productId: x.productId, quantity: Math.max(1, Math.round(x.quantity)) }));

    setSaving(true);
    try {
      await finishAgendaAttendance({
        attendanceId: finishingAttendance.id,
        baseServiceKey: String(baseServiceKeyOverride || '').trim() || undefined,
        couponCode: String(couponCode || '').trim() || undefined,
        forceCouponPhoneMismatch: !!forceCouponPhoneMismatch,
        useLoyaltyReward: useReward,
        extraServices: extraServicesPayload,
        extraProducts: extraProductsPayload,
      });
      toast.success('Atendimento encerrado com sucesso!');
      setFinishingId(null);
      setBaseServiceKeyOverride('');
      setExtraServices({});
      setExtraProducts({});
      setCouponCode('');
      setCouponState({ status: 'idle' });
      setForceCouponPhoneMismatch(false);
      await load();
    } catch (e: any) {
      appLogger.error(e);
      const msg = String(e?.message || 'Erro ao encerrar atendimento');
      if (msg.toLowerCase().includes('cupom vinculado a outro telefone')) {
        const ok = window.confirm('Este cupom está vinculado a outro telefone. Deseja usar mesmo assim?');
        if (ok) {
          try {
            await finishAgendaAttendance({
              attendanceId: finishingAttendance.id,
              baseServiceKey: String(baseServiceKeyOverride || '').trim() || undefined,
              couponCode: String(couponCode || '').trim() || undefined,
              forceCouponPhoneMismatch: true,
              useLoyaltyReward: useReward,
              extraServices: extraServicesPayload,
              extraProducts: extraProductsPayload,
            });
            toast.success('Atendimento encerrado com sucesso!');
            setFinishingId(null);
            setBaseServiceKeyOverride('');
            setExtraServices({});
            setExtraProducts({});
            setCouponCode('');
            setCouponState({ status: 'idle' });
            setForceCouponPhoneMismatch(false);
            await load();
            return;
          } catch (e2: any) {
            appLogger.error(e2);
            toast.error(String(e2?.message || 'Erro ao encerrar atendimento'));
            return;
          }
        }
      }
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  // --- Renderização ---

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 md:p-8 font-sans text-slate-900">
      <div className="mx-auto w-full max-w-5xl space-y-6 sm:space-y-8">
        
        {/* Header & Controls */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 w-full">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Controle de Atendimentos</h1>
            <p className="text-sm sm:text-base text-slate-500">Gerencie filas, adicione extras e feche comandas.</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto mt-2 md:mt-0">
            <div className="relative w-full sm:w-48">
              <label className="absolute -top-2 left-3 bg-white sm:bg-slate-50/50 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 z-10">
                {T.professional}
              </label>
              <select
                value={professionalFilter}
                onChange={(e) => setProfessionalFilter(e.target.value)}
                className="min-h-[44px] sm:min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all appearance-none cursor-pointer"
              >
                <option value="">Todos</option>
                {professionals
                  .filter((p: any) => p?.active !== false)
                  .map((p: any) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {String(p.name || p.id)}
                    </option>
                  ))}
              </select>
              <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
              </div>
            </div>

            <div className="relative w-full sm:w-40 flex-shrink-0">
              <label className="absolute -top-2 left-3 bg-white sm:bg-slate-50/50 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 z-10">
                Data
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] sm:min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all cursor-pointer"
              />
            </div>

            <button
              type="button"
              disabled={loading || saving}
              onClick={() => void load()}
              className="min-h-[44px] sm:min-h-[44px] w-full sm:w-auto rounded-xl bg-white border border-slate-200 px-6 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 transition-all flex items-center justify-center flex-shrink-0"
            >
              Atualizar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-start w-full">
          
          {/* Coluna 1: Agendados (Para Iniciar) */}
          <div className="space-y-4 w-full">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 text-xs">1</span>
                Aguardando Início
              </h2>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">{bookingsToStart.length}</span>
            </div>

            <div className="space-y-3 w-full">
              {loading ? (
                <div className="p-8 text-center text-sm text-slate-500 italic bg-white rounded-2xl border border-slate-100 w-full">Carregando agendamentos...</div>
              ) : bookingsToStart.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center w-full">
                  <div className="mb-2 rounded-full bg-slate-100 p-3 text-slate-400"><Icons.Clock /></div>
                  <p className="text-sm font-medium text-slate-900">Agenda livre</p>
                  <p className="text-xs text-slate-500 mt-1">Nenhum agendamento pendente para hoje.</p>
                </div>
              ) : (
                bookingsToStart.map((b: any) => {
                  const serviceKey = b.serviceKey ? String(b.serviceKey) : '';
                  const profKey = b.professionalKey ? String(b.professionalKey) : '';
                  const serviceName = serviceKey ? String(serviceById.get(serviceKey)?.name || serviceKey) : '—';
                  const profName = profKey ? String(professionalById.get(profKey)?.name || profKey) : '—';
                  const time = b.startsAt ? new Date(String(b.startsAt)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
                  
                  return (
                    <div key={b.id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-indigo-300 hover:shadow-md w-full">
                      <div className="flex items-center sm:items-start justify-between gap-4 w-full">
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 mb-2 sm:mb-1">
                            <span className="inline-block w-fit font-mono text-base sm:text-lg font-bold text-slate-900 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-100">{time}</span>
                            <span className="text-sm font-semibold text-slate-700 truncate">{b.customerName || b.phone}</span>
                          </div>
                          <div className="flex flex-col gap-1 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5 truncate"><span className="flex-shrink-0"><Icons.Scissors /></span> <span className="truncate">{serviceName}</span></div>
                            <div className="flex items-center gap-1.5 truncate"><span className="flex-shrink-0"><Icons.User /></span> <span className="truncate">{profName}</span></div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void start(String(b.id))}
                          className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-200 transition-all hover:bg-indigo-700 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-100"
                          title="Iniciar Atendimento"
                          aria-label={`Iniciar atendimento de ${b.customerName || b.phone}`}
                        >
                          <Icons.Play />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Coluna 2: Em Atendimento (Para Finalizar) */}
          <div className="space-y-4 w-full">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 text-xs">2</span>
                Em Andamento
              </h2>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">{openAttendancesFiltered.length}</span>
            </div>

            <div className="space-y-4 w-full">
              {loading ? (
                <div className="p-8 text-center text-sm text-slate-500 italic bg-white rounded-2xl border border-slate-100 w-full">Carregando atendimentos...</div>
              ) : openAttendancesFiltered.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 text-center w-full">
                  <div className="mb-2 rounded-full bg-slate-100 p-3 text-slate-400"><Icons.Play /></div>
                  <p className="text-sm font-medium text-slate-900">Tudo calmo</p>
                  <p className="text-xs text-slate-500 mt-1">Inicie um agendamento para vê-lo aqui.</p>
                </div>
              ) : (
                openAttendancesFiltered.map((a) => {
                  const base = a.baseService ? `${a.baseService.name}` : '—';
                  const basePrice = a.baseService ? formatBRL(a.baseService.unitPrice || 0) : '';
                  const profName = a.professionalKey ? String(professionalById.get(a.professionalKey)?.name || a.professionalKey) : '—';
                  const isFinishing = finishingId === a.id;

                  return (
                    <div 
                      key={a.id} 
                      className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border transition-all duration-300 w-full
                        ${isFinishing ? 'border-indigo-500 bg-white shadow-xl ring-4 ring-indigo-500/10' : 'border-slate-200 bg-white shadow-sm hover:shadow-md'}
                      `}
                    >
                      {/* Header do Card */}
                      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-50">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="inline-flex h-2.5 w-2.5 flex-shrink-0 rounded-full bg-emerald-500 animate-pulse"></span>
                            <h3 className="text-base font-bold text-slate-900 truncate">{a.customerName || a.phone || 'Cliente'}</h3>
                          </div>
                          <div className="text-xs text-slate-500 space-y-1 sm:space-y-0.5">
                            <p className="truncate">{base} <span className="font-semibold text-slate-700 ml-1">{basePrice}</span></p>
                            <p className="truncate">{T.professional}: {profName}</p>
                            <p className="text-[10px] opacity-70 mt-1">Início: {new Date(a.startedAt).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'})}</p>
                          </div>
                        </div>
                        
                        {!isFinishing && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => openFinish(a.id)}
                            className="min-h-[44px] sm:min-h-[36px] w-full sm:w-auto px-4 rounded-xl border border-slate-200 bg-white text-sm sm:text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-all active:scale-95 flex items-center justify-center flex-shrink-0"
                          >
                            Encerrar
                          </button>
                        )}
                      </div>

                      {/* Área de Finalização (Expandable) */}
                      {isFinishing && (
                        <div className="bg-slate-50/50 p-4 sm:p-5 animate-in fade-in slide-in-from-top-4 duration-300 w-full">
                          <div className="space-y-4 sm:space-y-6 w-full">

                            {/* Serviço Base (Pode trocar) */}
                            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm w-full">
                              <SectionTitle title="Serviço Principal" subtitle="Altere se necessário." />
                              <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full">
                                <div className="min-w-0 flex-1 w-full">
                                  <select
                                    value={baseServiceKeyOverride}
                                    onChange={(e) => {
                                      setBaseServiceKeyOverride(e.target.value);
                                      setCouponState({ status: 'idle' });
                                    }}
                                    className="min-h-[44px] sm:min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all truncate"
                                  >
                                    <option value="">Selecionar serviço</option>
                                    {services
                                      .filter((s: any) => s?.active !== false)
                                      .map((s: any) => (
                                        <option key={String(s.id)} value={String(s.id)}>
                                          {String(s.name || s.id)}
                                        </option>
                                      ))}
                                  </select>
                                  <div className="mt-1.5 sm:mt-1 text-[10px] text-slate-500 truncate">
                                    Original: {a.baseService?.name || '—'} {a.baseService ? `(${formatBRL(Number(a.baseService.unitPrice || 0))})` : ''}
                                  </div>
                                </div>

                                <div className="shrink-0 text-left sm:text-right bg-slate-50 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none w-full sm:w-auto flex flex-row sm:flex-col justify-between sm:justify-start items-center sm:items-end">
                                  <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Valor</div>
                                  <div className="text-base sm:text-sm font-bold text-slate-900">
                                    {(() => {
                                      const key = String(baseServiceKeyOverride || '').trim();
                                      const s = key ? serviceById.get(key) : null;
                                      const unit = s ? Number(s.price || 0) : a.baseService ? Number(a.baseService.unitPrice || 0) : 0;
                                      return formatBRL(unit);
                                    })()}
                                  </div>
                                </div>
                              </div>
                            </div>
                            
                            {/* Extras Grid */}
                            <div className="grid grid-cols-1 gap-4 w-full">
                              {/* Serviços Extras */}
                              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm w-full">
                                <SectionTitle title="Adicionais" subtitle="O cliente fez algo a mais?" />
                                <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar w-full">
                                  {services
                                    .filter((s: any) => s?.active !== false)
                                    .map((s: any) => {
                                      const id = String(s.id);
                                      const qty = extraServices[id] ?? 0;
                                      return (
                                        <div key={id} className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors w-full border border-transparent hover:border-slate-100">
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate text-xs sm:text-sm font-medium text-slate-900">{s.name}</div>
                                            <div className="text-[10px] sm:text-xs text-slate-500">{formatBRL(Number(s.price || 0))}</div>
                                          </div>
                                          <input
                                            value={qty ? String(qty) : ''}
                                            onChange={(e) => {
                                              const v = Number(e.target.value);
                                              setExtraServices((prev) => ({ ...prev, [id]: Number.isFinite(v) ? v : 0 }));
                                            }}
                                            className="min-h-[44px] sm:min-h-[36px] w-14 rounded-lg border border-slate-200 bg-white px-1 text-center text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-200 flex-shrink-0"
                                            placeholder="0"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                          />
                                        </div>
                                      );
                                    })}
                                </div>
                              </div>

                              {/* Produtos Extras */}
                              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm w-full">
                                <SectionTitle title="Produtos" subtitle="Vendeu algum item?" />
                                {sellableProducts.length === 0 ? (
                                  <div className="py-4 text-center text-xs text-slate-400">Nenhum produto cadastrado para venda.</div>
                                ) : (
                                  <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar w-full">
                                    {sellableProducts.map((p: any) => {
                                      const id = String(p.id);
                                      const qty = extraProducts[id] ?? 0;
                                      return (
                                        <div key={id} className="flex items-center justify-between gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors w-full border border-transparent hover:border-slate-100">
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate text-xs sm:text-sm font-medium text-slate-900">{p.name}</div>
                                              <div className="text-[10px] sm:text-xs text-slate-500">{formatBRL(Number(p.salePrice ?? p.price ?? 0))}</div>
                                          </div>
                                          <input
                                            value={qty ? String(qty) : ''}
                                            onChange={(e) => {
                                              const v = Number(e.target.value);
                                              setExtraProducts((prev) => ({ ...prev, [id]: Number.isFinite(v) ? v : 0 }));
                                            }}
                                            className="min-h-[44px] sm:min-h-[36px] w-14 rounded-lg border border-slate-200 bg-white px-1 text-center text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-200 flex-shrink-0"
                                            placeholder="0"
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                          />
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Cupom e Resumo */}
                            <div className="bg-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-lg w-full">
                              <div className="flex flex-col gap-4 sm:gap-6 w-full">
                                {loyalty && (
                                  <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 rounded-xl bg-white/10 px-3 py-2.5">
                                    <span className="text-xs sm:text-sm text-slate-300">
                                      Cartão fidelidade:{' '}
                                      <strong className="text-white tabular-nums">
                                        {Math.min(loyalty.card.balance, loyalty.card.stampsRequired)}/{loyalty.card.stampsRequired}
                                      </strong>
                                    </span>
                                    {loyalty.card.available && rewardService && (
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={toggleReward}
                                        aria-pressed={useReward}
                                        className={`min-h-[44px] sm:min-h-[36px] rounded-lg px-4 text-xs font-bold transition-colors ${
                                          useReward ? 'bg-emerald-500 text-white hover:bg-emerald-400' : 'bg-white text-slate-900 hover:bg-slate-100'
                                        }`}
                                      >
                                        {useReward ? `✓ ${rewardService.name} grátis (-${formatBRL(rewardDiscount)})` : `Usar ${rewardService.name} grátis`}
                                      </button>
                                    )}
                                  </div>
                                )}
                                <div className="w-full">
                                  <label className="block text-[10px] sm:text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Cupom de Desconto</label>
                                  {couponBlockedByReward && <p className="mb-2 text-[11px] text-slate-400">Cupom não vale junto com o cartão fidelidade.</p>}
                                  <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 w-full">
                                    <div className="relative w-full">
                                       <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><Icons.Tag /></div>
                                       <input
                                        value={couponCode}
                                        onChange={(e) => {
                                          setCouponCode(e.target.value);
                                          setCouponState({ status: 'idle' });
                                        }}
                                        onBlur={() => void validateCoupon()}
                                        disabled={couponBlockedByReward}
                                        className="min-h-[44px] sm:min-h-[40px] w-full rounded-xl border-0 bg-slate-800 disabled:opacity-50 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:ring-2 focus:ring-indigo-500 transition-all uppercase"
                                        placeholder="CÓDIGO"
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      disabled={saving || couponBlockedByReward || couponState.status === 'checking' || !String(couponCode || '').trim()}
                                      onClick={() => void validateCoupon()}
                                      className="min-h-[44px] sm:min-h-[40px] w-full sm:w-auto rounded-xl bg-indigo-600 px-6 text-sm sm:text-xs font-bold uppercase tracking-wide text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors flex-shrink-0"
                                    >
                                      {couponState.status === 'checking' ? '...' : 'Aplicar'}
                                    </button>
                                  </div>
                                  {couponState.status === 'valid' && (
                                    <p className="mt-2 text-[11px] sm:text-xs text-emerald-400 flex items-center gap-1">
                                      <Icons.Check /> Cupom ativo: -{formatBRL(couponDiscount)} ({couponState.percent}%)
                                    </p>
                                  )}
                                  {couponState.status === 'invalid' && (
                                    <p className="mt-2 text-[11px] sm:text-xs text-rose-400">{couponState.message}</p>
                                  )}
                                </div>

                                <div className="w-full flex flex-row items-center justify-between border-t border-slate-700 pt-4">
                                  <span className="text-xs sm:text-sm text-slate-400 uppercase font-bold tracking-wider">Total</span>
                                  <div className="flex flex-col items-end">
                                    <span className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                                      {formatBRL(finalTotal)}
                                    </span>
                                    {previewTotal !== finalTotal && (
                                       <span className="text-xs sm:text-sm text-slate-500 line-through decoration-slate-500">{formatBRL(previewTotal)}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Actions Footer */}
                            <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2 w-full">
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => setFinishingId(null)}
                                className="min-h-[44px] w-full sm:w-auto rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-all active:scale-95"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void finish()}
                                className="min-h-[44px] w-full sm:w-auto rounded-xl bg-emerald-600 px-8 text-sm font-bold text-white shadow-lg shadow-emerald-200 hover:bg-emerald-700 hover:-translate-y-0.5 active:translate-y-0 transition-all disabled:opacity-60"
                              >
                                {saving ? 'Finalizando...' : 'Confirmar e Encerrar'}
                              </button>
                            </div>

                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}