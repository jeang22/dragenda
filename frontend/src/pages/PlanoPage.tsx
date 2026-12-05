import { useEffect, useMemo, useState } from 'react';
import { apiCall } from '@/utils/api';
import { Menu, X, CheckCircle2, AlertCircle, RefreshCw, CreditCard, QrCode, ExternalLink, ShieldCheck, Clock, Copy, Ticket, Shield, Check, ChevronDown, Loader2 } from 'lucide-react';
import { ApplyCouponResponse, BillingStatusResponse, CheckoutResponse, MpPublicKeyResponse, PlansResponse } from './PlanoPage.types';
import { formatDate, formatMoney, resolvePlanAmount } from './PlanoPage.shared';

declare global {
  interface Window {
    MercadoPago?: any;
  }
}

export function PlanoPage() {
  const [status, setStatus] = useState<BillingStatusResponse | null>(null);
  const [plans, setPlans] = useState<PlansResponse | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [checkout, setCheckout] = useState<CheckoutResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [info, setInfo] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true); 
  const [isPaying, setIsPaying] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [isSubscribing, setIsSubscribing] = useState(false);

  const [mpPublicKey, setMpPublicKey] = useState<string>('');
  const [mpInstance, setMpInstance] = useState<any>(null);

  const [cardMode, setCardMode] = useState<'pix' | 'card'>('pix');
  const [cardType, setCardType] = useState<'credit_card' | 'debit_card'>('credit_card');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolderName, setCardHolderName] = useState('');
  const [cardExpirationMonth, setCardExpirationMonth] = useState('');
  const [cardExpirationYear, setCardExpirationYear] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardCpf, setCardCpf] = useState('');
  const [payerEmail, setPayerEmail] = useState('');

  const [couponCode, setCouponCode] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  const availablePlans = useMemo(() => (Array.isArray(plans?.plans) ? plans!.plans! : []), [plans]);

  const showStatusError = (msg: string) => {
    setError(msg);
    setInfo('');
    setTimeout(() => setError(''), 5000);
  };

  const showStatusInfo = (msg: string) => {
    setInfo(msg);
    setError('');
    setTimeout(() => setInfo(''), 5000);
  };

  const load = async () => {
    setIsLoading(true);
    try {
      const [s, p] = await Promise.all([
        apiCall<BillingStatusResponse>({ endpoint: '/billing/status', method: 'GET', retry: true }),
        apiCall<PlansResponse>({ endpoint: '/billing/plans', method: 'GET', retry: true }),
      ]);
      setStatus(s);
      setPlans(p);
      const current = s?.plan?.id;
      const pending = s?.billing?.pendingPlanId || undefined;
      const pick = pending || current || p?.plans?.[0]?.id || '';
      setSelectedPlanId(pick);
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao carregar informações de cobrança.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (isSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isSidebarOpen]);

  const selectedPlan = useMemo(
    () => availablePlans.find((pl) => pl.id === selectedPlanId) || null,
    [availablePlans, selectedPlanId]
  );

  const reservedCoupon = useMemo(() => {
    const c = status?.coupon;
    if (!c?.code || !Number.isFinite(Number(c.percent))) return null;
    return {
      code: String(c.code).toUpperCase(),
      percent: Number(c.percent),
      appliesTo: c.appliesTo ? String(c.appliesTo).toUpperCase() : null,
      reservedAt: c.reservedAt || null,
    };
  }, [status?.coupon]);

  const discountPreview = useMemo(() => {
    if (!selectedPlan) return null;
    if (!reservedCoupon) return null;
    const baseAmount = resolvePlanAmount(selectedPlan);
    const validity = String(selectedPlan.validity || 'MONTHLY').toUpperCase();
    const appliesTo = reservedCoupon.appliesTo || validity;
    if (appliesTo !== validity) return null;

    const pct = Math.max(0, Math.min(100, Math.floor(reservedCoupon.percent)));
    if (pct <= 0 || pct >= 100) return null;
    const finalAmount = Math.round((baseAmount * (1 - pct / 100)) * 100) / 100;
    const discountValue = Math.round((baseAmount - finalAmount) * 100) / 100;
    return { baseAmount, finalAmount, discountValue, percent: pct };
  }, [reservedCoupon, selectedPlan]);

  const onApplyCoupon = async () => {
    setCheckout(null);
    setIsApplyingCoupon(true);
    try {
      if (!selectedPlanId) throw new Error('Selecione um plano para aplicar o cupom.');
      const code = String(couponCode || '').trim();
      if (!code) throw new Error('Informe o código do cupom.');

      const resp = await apiCall<ApplyCouponResponse>({
        endpoint: '/billing/apply-coupon',
        method: 'POST',
        data: { code, planId: selectedPlanId },
      });
      if (!resp?.success) throw new Error(resp?.message || 'Falha ao aplicar cupom.');

      if (resp.activated) {
        showStatusInfo(`Cupom aplicado. Plano ativado até ${formatDate(resp.activeUntil)}.`);
      } else {
        const c = resp.coupon;
        showStatusInfo(`Cupom reservado: ${String(c?.code || code).toUpperCase()} (${Number(c?.percent || 0)}% no próximo ciclo).`);
      }

      setCouponCode('');
      await load();
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao aplicar cupom.'));
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const onGeneratePix = async () => {
    setCheckout(null);
    setIsPaying(true);
    try {
      const resp = await apiCall<CheckoutResponse>({ endpoint: '/billing/checkout', method: 'POST', data: { planId: selectedPlanId } });
      if (!resp?.success) throw new Error(resp?.message || 'Falha ao gerar cobrança.');
      setCheckout(resp);
      setCardMode('pix');
      load();
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao gerar cobrança.'));
    } finally {
      setIsPaying(false);
    }
  };

  const ensureMpSdk = async () => {
    if (mpInstance) return mpInstance;

    let pk = mpPublicKey;
    if (!pk) {
      const resp = await apiCall<MpPublicKeyResponse>({ endpoint: '/billing/mp/public-key', method: 'GET', retry: true });
      pk = String(resp?.publicKey || '').trim();
      setMpPublicKey(pk);
    }
    if (!pk) throw new Error('Mercado Pago não configurado (public_key).');

    const scriptId = 'mp-sdk-v2';
    if (!document.getElementById(scriptId)) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://sdk.mercadopago.com/js/v2';
        script.id = scriptId;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Falha ao carregar SDK do Mercado Pago.'));
        document.body.appendChild(script);
      });
    }

    if (!window.MercadoPago) throw new Error('SDK do Mercado Pago não disponível.');
    const mp = new window.MercadoPago(pk, { locale: 'pt-BR' });
    setMpInstance(mp);
    return mp;
  };

  const onPayWithCard = async () => {
    setIsPaying(true);
    try {
      if (!selectedPlanId) throw new Error('Selecione um plano.');
      const mp = await ensureMpSdk();

      const cleanNumber = cardNumber.replace(/\D/g, '');
      const bin = cleanNumber.slice(0, 6);
      if (bin.length < 6) throw new Error('Número do cartão incompleto.');

      const pmResult = await mp.getPaymentMethods({ bin });
      const pm = Array.isArray(pmResult) ? pmResult[0] : pmResult?.results?.[0];
      const paymentMethodId = pm?.id;
      const issuerId = pm?.issuer?.id || pm?.issuer_id;
      if (!paymentMethodId || !issuerId) throw new Error('Não foi possível identificar a bandeira/banco do cartão.');

      const tokenResult = await mp.createCardToken({
        cardNumber: cleanNumber,
        cardholderName: cardHolderName,
        cardExpirationMonth: String(cardExpirationMonth || '').padStart(2, '0'),
        cardExpirationYear: String(cardExpirationYear || '').padStart(2, '0'),
        securityCode: cardCvv,
        identification: {
          type: 'CPF',
          number: cardCpf.replace(/\D/g, ''),
        },
      });
      if (!tokenResult?.id) throw new Error('Falha ao tokenizar cartão. Confira os dados.');

      const resp = await apiCall<any>({
        endpoint: '/billing/checkout-card',
        method: 'POST',
        data: {
          planId: selectedPlanId,
          token: tokenResult.id,
          paymentMethodId,
          issuerId,
          installments: 1,
          paymentTypeId: cardType,
          payer: {
            email: payerEmail || undefined,
            identification: { type: 'CPF', number: cardCpf.replace(/\D/g, '') },
          },
        },
      });
      if (!resp?.success) throw new Error(resp?.message || 'Falha ao cobrar no cartão.');

      showStatusInfo('Pagamento processado com sucesso!');
      await load();
      
      setCardNumber('');
      setCardHolderName('');
      setCardExpirationMonth('');
      setCardExpirationYear('');
      setCardCvv('');
      setCardCpf('');
      
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao cobrar no cartão. Verifique os dados inseridos.'));
    } finally {
      setIsPaying(false);
    }
  };

  const onEnableAutoBilling = async () => {
    setIsSubscribing(true);
    try {
      if (!selectedPlanId) throw new Error('Selecione um plano.');
      const mp = await ensureMpSdk();

      const cleanNumber = cardNumber.replace(/\D/g, '');
      if (cleanNumber.length < 13) throw new Error('Número do cartão incompleto.');

      const tokenResult = await mp.createCardToken({
        cardNumber: cleanNumber,
        cardholderName: cardHolderName,
        cardExpirationMonth: String(cardExpirationMonth || '').padStart(2, '0'),
        cardExpirationYear: String(cardExpirationYear || '').padStart(2, '0'),
        securityCode: cardCvv,
        identification: {
          type: 'CPF',
          number: cardCpf.replace(/\D/g, ''),
        },
      });
      if (!tokenResult?.id) throw new Error('Falha ao tokenizar cartão. Confira os dados.');

      const resp = await apiCall<any>({
        endpoint: '/billing/subscribe-card',
        method: 'POST',
        data: {
          planId: selectedPlanId,
          token: tokenResult.id,
          payer: {
            email: payerEmail || undefined,
          },
        },
      });
      if (!resp?.success) throw new Error(resp?.message || 'Falha ao ativar cobrança automática.');
      showStatusInfo('Assinatura ativada com sucesso!');
      await load();
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao ativar cobrança automática. Verifique os dados do cartão.'));
    } finally {
      setIsSubscribing(false);
    }
  };

  const onCancelAutoBilling = async () => {
    if (!window.confirm('Tem certeza que deseja cancelar a cobrança automática?')) return;
    
    setIsSubscribing(true);
    try {
      const resp = await apiCall<any>({ endpoint: '/billing/cancel-subscription', method: 'POST' });
      if (!resp?.success) throw new Error(resp?.message || 'Falha ao cancelar assinatura.');
      showStatusInfo('Assinatura cancelada com sucesso.');
      await load();
    } catch (e: any) {
      showStatusError(String(e?.message || 'Falha ao cancelar assinatura.'));
    } finally {
      setIsSubscribing(false);
    }
  };

  const copyPix = async () => {
    const code = checkout?.payment?.pixCopyPaste || status?.pendingPayment?.pixCopyPaste;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 3000);
    } catch {
      showStatusError('Não foi possível copiar o código PIX.');
    }
  };

  const accessLabel = useMemo(() => {
    const b = status?.billing;
    if (!b) return 'Indisponível';
    if (b.activeOk) return 'Ativo (Pago)';
    if (b.trialOk) return 'Em Teste';
    return 'Pendente';
  }, [status?.billing]);

  const accessColor = useMemo(() => {
    const b = status?.billing;
    if (!b) return 'bg-slate-100 text-slate-700 border-slate-200/60';
    if (b.activeOk) return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    if (b.trialOk) return 'bg-blue-50 text-blue-700 border-blue-200/80';
    return 'bg-amber-50 text-amber-700 border-amber-200/80';
  }, [status?.billing]);

  const accessIcon = useMemo(() => {
    const b = status?.billing;
    if (!b) return <AlertCircle size={16} />;
    if (b.activeOk) return <CheckCircle2 size={16} />;
    if (b.trialOk) return <ShieldCheck size={16} />;
    return <Clock size={16} />;
  }, [status?.billing]);

  const daysInfo = useMemo(() => {
    const b = status?.billing;
    if (!b) return null;

    const overdue = Number(b.overdueDays || 0);
    if (overdue > 0) {
      return {
        kind: 'overdue' as const,
        label: `Vencido há ${overdue} dia${overdue === 1 ? '' : 's'}`,
        lockAt: b.willLockAt || null,
        color: 'text-rose-600 bg-rose-50 border border-rose-200/60'
      };
    }

    if (b.activeUntil && typeof b.daysToExpire === 'number') {
      const d = b.daysToExpire;
      if (d === 0) return { kind: 'due' as const, label: 'Vence hoje', lockAt: b.willLockAt || null, color: 'text-amber-600 bg-amber-50 border border-amber-200/60' };
      if (d === 1) return { kind: 'due' as const, label: 'Falta 1 dia', lockAt: b.willLockAt || null, color: 'text-amber-600 bg-amber-50 border border-amber-200/60' };
      if (d > 1) return { kind: 'due' as const, label: `Faltam ${d} dias`, lockAt: b.willLockAt || null, color: 'text-emerald-600 bg-emerald-50 border border-emerald-200/60' };
    }

    if (b.trialEndsAt && typeof b.daysToTrialEnd === 'number') {
      const d = b.daysToTrialEnd;
      if (d === 0) return { kind: 'trial' as const, label: 'Teste acaba hoje', lockAt: null, color: 'text-amber-600 bg-amber-50 border border-amber-200/60' };
      if (d === 1) return { kind: 'trial' as const, label: 'Teste acaba em 1 dia', lockAt: null, color: 'text-amber-600 bg-amber-50 border border-amber-200/60' };
      if (d > 1) return { kind: 'trial' as const, label: `Teste acaba em ${d} dias`, lockAt: null, color: 'text-blue-600 bg-blue-50 border border-blue-200/60' };
    }

    return null;
  }, [status?.billing]);

  const pixView = useMemo(() => {
    const p = checkout?.payment || status?.pendingPayment || null;
    if (!p) return null;
    return {
      qrCodeBase64: p.qrCodeBase64,
      pixCopyPaste: p.pixCopyPaste,
      pixExpiresAt: p.pixExpiresAt,
      checkoutUrl: p.checkoutUrl,
    };
  }, [checkout?.payment, status?.pendingPayment]);

  if (isLoading && !status) {
    return (
      <div className="flex flex-col min-h-screen items-center justify-center bg-slate-50/50 gap-4">
        <div className="relative">
          <div className="absolute inset-0 bg-indigo-500 blur-xl opacity-20 rounded-full animate-pulse"></div>
          <div className="relative bg-white p-4 rounded-2xl shadow-xl border border-slate-100">
            <RefreshCw className="h-8 w-8 animate-spin text-indigo-600" />
          </div>
        </div>
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Verificando Assinatura...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/30 w-full overflow-x-hidden pb-24 md:pb-12 font-sans text-slate-900 relative">
      
      {/* Header Fixo Mobile */}
      <div className="sticky top-0 z-40 flex w-full items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-2 backdrop-blur-md md:hidden shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100/50 flex items-center justify-center text-indigo-600">
            <CreditCard size={18} />
          </div>
          <span className="text-lg font-black tracking-tight text-slate-900 truncate">
            Meu Plano
          </span>
        </div>
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 active:bg-slate-100 transition-colors shadow-sm focus:outline-none"
          aria-label="Abrir menu"
        >
          <Menu size={20} />
        </button>
      </div>

      {/* Overlay Drawer Mobile */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Drawer Menu Mobile (Mock) */}
      <aside 
        className={`fixed inset-y-0 left-0 z-50 w-80 max-w-[85vw] bg-white shadow-2xl transition-transform duration-300 ease-in-out md:hidden flex flex-col ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[72px] items-center justify-between border-b border-slate-100 px-6 bg-slate-50/50 shrink-0">
          <span className="font-extrabold text-slate-900 text-lg tracking-tight">Navegação</span>
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-500 active:bg-slate-100 transition-colors shadow-sm focus:outline-none"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5 space-y-3 flex-1 overflow-y-auto">
           <div className="flex items-center gap-3 rounded-2xl bg-indigo-50 px-5 py-4 text-sm font-extrabold text-indigo-700 border border-indigo-100/50 shadow-sm">
              <CreditCard size={20} /> Assinatura & Faturamento
           </div>
        </div>
      </aside>

      <div className="mx-auto w-full max-w-[1400px] px-4 pt-6 md:px-6 md:pt-8 flex flex-col gap-6 md:gap-8">
        
        {/* Toast Notifications (Glassmorphism) */}
        {error && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-6 py-3.5 rounded-2xl shadow-2xl animate-in slide-in-from-top-4 fade-in duration-300 backdrop-blur-md border bg-rose-500/95 border-rose-400 text-white">
             <AlertCircle className="shrink-0" size={20} />
             <span className="text-sm font-bold tracking-wide">{error}</span>
          </div>
        )}

        {info && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-6 py-3.5 rounded-2xl shadow-2xl animate-in slide-in-from-top-4 fade-in duration-300 backdrop-blur-md border bg-emerald-500/95 border-emerald-400 text-white">
             <CheckCircle2 className="shrink-0" size={20} />
             <span className="text-sm font-bold tracking-wide">{info}</span>
          </div>
        )}

        {/* Cabeçalho Desktop Premium */}
        <div className="hidden md:flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-white p-8 rounded-3xl border border-slate-200/60 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-50 rounded-full mix-blend-multiply filter blur-3xl opacity-60 -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>

          <div className="relative z-10 flex items-center gap-5">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100/50 flex items-center justify-center shadow-inner shrink-0">
              <CreditCard className="w-7 h-7 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Assinatura e Faturamento</h1>
              <p className="text-sm font-medium text-slate-500 mt-1 max-w-xl">
                Gerencie seu plano, consulte o histórico de pagamentos e configure sua renovação automática.
              </p>
            </div>
          </div>
          
          <div className="relative z-10 flex items-center w-full lg:w-auto">
            <button
              onClick={load}
              disabled={isLoading}
              className="flex items-center justify-center gap-2.5 w-full px-6 py-3.5 bg-white border border-slate-200/80 text-slate-600 hover:text-indigo-600 hover:bg-slate-50 hover:border-indigo-200 rounded-2xl text-sm font-extrabold transition-all shadow-sm focus:outline-none focus:ring-4 focus:ring-slate-100 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
            >
              <RefreshCw size={18} className={isLoading ? "animate-spin text-indigo-600" : ""} />
              <span>Sincronizar Dados</span>
            </button>
          </div>
        </div>

        {/* Layout Principal em Grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-6 md:gap-8 w-full">
          
          {/* Coluna Principal (Esquerda - 8 colunas) */}
          <div className="flex flex-col gap-6 md:gap-8 lg:col-span-8 w-full">
            
            {/* Card de Status Atual */}
            <div className="rounded-3xl border border-slate-200/60 bg-white shadow-sm w-full overflow-hidden flex flex-col">
               <header className="px-6 sm:px-8 py-5 border-b border-slate-100 bg-white/50 flex items-center gap-4">
                 <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100/50 flex items-center justify-center shrink-0">
                   <ShieldCheck className="w-5 h-5 text-indigo-600" />
                 </div>
                 <div>
                   <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Situação da Conta</h2>
                 </div>
               </header>
               
               <div className="p-6 sm:p-8 space-y-6">
                 {/* Status Row */}
                 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 p-5 rounded-2xl bg-slate-50/80 border border-slate-200/60 shadow-sm">
                    <div className="space-y-2 min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 ml-1">Status de Acesso</div>
                      <div className="flex flex-wrap items-center gap-2">
                         <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-extrabold w-fit shadow-sm ${accessColor}`}>
                            {accessIcon}
                            {accessLabel}
                         </div>
                         {daysInfo?.label && (
                            <div className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold w-fit shadow-sm ${daysInfo.color}`}>
                              {daysInfo.label}
                            </div>
                         )}
                      </div>
                      {daysInfo?.lockAt && (
                        <div className="text-[11px] font-bold text-rose-500 mt-2 flex items-center gap-1.5 bg-rose-50 border border-rose-100 px-2.5 py-1 rounded-lg w-fit">
                          <AlertCircle size={14} />
                          Acesso será bloqueado em {formatDate(daysInfo.lockAt).split(' ')[0]}
                        </div>
                      )}
                    </div>
                    
                    <div className="flex flex-col sm:text-right gap-1 pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-l border-slate-200/80 sm:pl-5 shrink-0">
                      {status?.billing?.trialEndsAt && (
                        <div>
                          <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Período Grátis Até</div>
                          <div className="text-base font-black text-slate-900 mt-0.5">{formatDate(status.billing.trialEndsAt).split(' ')[0]}</div>
                        </div>
                      )}
                      {status?.billing?.activeUntil && (
                        <div>
                          <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">Vencimento Atual</div>
                          <div className="text-base font-black text-slate-900 mt-0.5">{formatDate(status.billing.activeUntil).split(' ')[0]}</div>
                        </div>
                      )}
                    </div>
                 </div>

                 {/* Plano Atual Detalhe */}
                 <div className="flex items-center justify-between p-5 rounded-2xl border border-indigo-100 bg-indigo-50/30">
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-400 mb-1 ml-1">Seu Plano Atual</div>
                      <div className="text-xl font-black text-indigo-900 tracking-tight">{status?.plan?.name || 'Nenhum plano ativo'}</div>
                    </div>
                    {status?.plan && (
                      <div className="text-right">
                         <div className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-400 mb-1">Ciclo</div>
                         <div className="text-sm font-black text-indigo-700 bg-indigo-100/50 px-2.5 py-1 rounded-lg border border-indigo-200/50 shadow-sm">
                           {String(status.plan.validity || 'MONTHLY') === 'ANNUAL' ? 'ANUAL' : 'MENSAL'}
                         </div>
                      </div>
                    )}
                 </div>
               </div>
            </div>

            {/* Configuração de Faturamento */}
            <div className="rounded-3xl border border-slate-200/60 bg-white shadow-sm w-full overflow-hidden flex flex-col">
               <header className="px-6 sm:px-8 py-5 border-b border-slate-100 bg-white/50 flex items-center gap-4">
                 <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100/50 flex items-center justify-center shrink-0">
                   <CreditCard className="w-5 h-5 text-indigo-600" />
                 </div>
                 <div>
                   <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Renovação e Faturamento</h2>
                 </div>
               </header>

               <div className="p-6 sm:p-8 space-y-8 bg-slate-50/30">
                 
                 {/* Seleção de Plano */}
                 <div className="space-y-2">
                   <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Opções de Plano Disponíveis</label>
                   <div className="relative group">
                     <select
                       value={selectedPlanId}
                       onChange={(e) => {
                          setSelectedPlanId(e.target.value);
                          setCheckout(null); 
                       }}
                       className="w-full h-[52px] appearance-none rounded-2xl border border-slate-200/80 bg-white px-5 py-3 text-sm font-bold text-slate-800 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all cursor-pointer shadow-sm hover:border-slate-300 outline-none"
                     >
                       <option value="" disabled>Selecione um plano...</option>
                       {availablePlans.map((pl) => {
                         const amount = resolvePlanAmount(pl);
                         const isAnnual = String(pl.validity || 'MONTHLY').toUpperCase() === 'ANNUAL';
                         return (
                           <option key={pl.id} value={pl.id}>
                             {pl.name} — R$ {formatMoney(amount)} ({isAnnual ? 'Por Ano' : 'Por Mês'})
                           </option>
                         );
                       })}
                     </select>
                     <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 group-hover:text-indigo-500 transition-colors">
                        <ChevronDown size={18} />
                     </div>
                   </div>
                 </div>

                 {/* Cupom de Desconto */}
                 <div className="rounded-2xl border border-slate-200/80 bg-white p-5 w-full shadow-sm">
                   <div className="flex flex-col sm:flex-row gap-3 w-full items-end">
                     <div className="flex-1 w-full space-y-1.5">
                       <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Código de Cupom Promocional</label>
                       <div className="relative">
                         <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                           <Ticket className="w-4 h-4 text-slate-400" />
                         </div>
                         <input
                           value={couponCode}
                           onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                           className="w-full h-12 rounded-xl border border-slate-200/80 bg-slate-50 pl-11 pr-4 text-sm font-mono font-bold text-slate-900 placeholder:text-slate-300 placeholder:font-sans focus:bg-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all uppercase outline-none"
                           placeholder="Ex: BEMVINDO20"
                         />
                       </div>
                     </div>
                     <button
                       onClick={onApplyCoupon}
                       disabled={!selectedPlanId || isApplyingCoupon || !couponCode.trim()}
                       className="w-full sm:w-auto h-12 rounded-xl bg-slate-900 px-6 text-sm font-extrabold text-white shadow-md hover:bg-slate-800 disabled:opacity-50 disabled:shadow-none active:scale-95 transition-all shrink-0 focus:outline-none focus:ring-4 focus:ring-slate-900/20"
                     >
                       {isApplyingCoupon ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Validar Cupom'}
                     </button>
                   </div>

                   {reservedCoupon && (
                     <div className="mt-5 rounded-xl border border-emerald-200/80 bg-emerald-50 p-4 w-full shadow-sm animate-in slide-in-from-top-2">
                       <div className="flex items-start gap-3">
                          <CheckCircle2 className="text-emerald-500 shrink-0 mt-0.5" size={20} />
                          <div className="min-w-0">
                             <p className="text-sm font-extrabold text-emerald-900 truncate tracking-tight">
                               Cupom Ativo: <span className="font-mono bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200">{reservedCoupon.code}</span> <span className="text-emerald-600 ml-1">(-{reservedCoupon.percent}%)</span>
                             </p>
                             {discountPreview ? (
                               <p className="mt-1.5 text-xs font-semibold text-emerald-700/80 leading-snug">
                                 Valor com desconto: <span className="font-black text-emerald-800 text-sm">R$ {formatMoney(discountPreview.finalAmount)}</span> 
                                 <br className="sm:hidden" />
                                 <span className="text-[10px] md:text-xs opacity-80 sm:ml-1.5">
                                   (Original: <span className="line-through">R$ {formatMoney(discountPreview.baseAmount)}</span>)
                                 </span>
                               </p>
                             ) : (
                               <p className="mt-1.5 text-xs font-bold text-rose-600 bg-rose-50 px-2 py-1 rounded w-fit border border-rose-100">
                                 O cupom não se aplica ao formato deste plano.
                               </p>
                             )}
                          </div>
                       </div>
                     </div>
                   )}
                 </div>

                 {/* Resumo e Ação de Gerar PIX / Abas */}
                 <div className="pt-6 border-t border-slate-200/60 w-full space-y-6">
                    {/* Exibição Hero do Preço */}
                    {selectedPlan && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400 ml-1">Total a Pagar Hoje</div>
                          <div className="flex items-end gap-3 mt-1">
                            <div className="text-4xl font-black text-slate-900 tracking-tighter">
                              R$ {formatMoney(discountPreview ? discountPreview.finalAmount : resolvePlanAmount(selectedPlan))}
                            </div>
                            {discountPreview && (
                              <div className="text-sm font-bold text-slate-400 line-through mb-1.5">
                                R$ {formatMoney(discountPreview.baseAmount)}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="mt-4 sm:mt-0 flex flex-col gap-2 w-full sm:w-auto">
                          <button
                            onClick={onGeneratePix}
                            disabled={!selectedPlanId || isPaying}
                            className="w-full sm:w-auto h-[52px] rounded-xl bg-indigo-600 px-8 text-sm font-extrabold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 disabled:shadow-none active:scale-[0.98] transition-all flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-indigo-500/30"
                          >
                            {isPaying && cardMode === 'pix' ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode size={18} />}
                            {isPaying && cardMode === 'pix' ? 'Gerando...' : 'Pagar Agora com PIX'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Abas de Pagamento Direto Segmented Control */}
                    <div className="bg-slate-100/80 p-1.5 rounded-2xl flex flex-col sm:flex-row w-full border border-slate-200/60">
                      <button
                        onClick={() => setCardMode('pix')}
                        className={`flex-1 h-12 flex items-center justify-center gap-2.5 rounded-xl text-sm font-extrabold transition-all duration-300 ${
                          cardMode === 'pix' 
                            ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80' 
                            : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
                        }`}
                      >
                        <QrCode size={16} className={cardMode === 'pix' ? 'text-indigo-600' : ''} /> Pagamento via PIX
                      </button>
                      <button
                        onClick={() => setCardMode('card')}
                        className={`flex-1 h-12 flex items-center justify-center gap-2.5 rounded-xl text-sm font-extrabold transition-all duration-300 ${
                          cardMode === 'card' 
                            ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/80' 
                            : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
                        }`}
                      >
                        <CreditCard size={16} className={cardMode === 'card' ? 'text-indigo-600' : ''} /> Cartão & Assinatura
                      </button>
                    </div>

                    <div className="w-full">
                      
                      {/* Aba PIX */}
                      {cardMode === 'pix' && (
                        <div className="w-full animate-in fade-in slide-in-from-bottom-2 duration-300 flex flex-col items-center bg-white border border-slate-200/60 rounded-3xl p-6 sm:p-10 shadow-sm">
                          {!pixView?.qrCodeBase64 && !pixView?.pixCopyPaste ? (
                            <div className="py-8 text-center space-y-4 w-full">
                               <div className="h-20 w-20 bg-slate-50 border border-slate-100 rounded-full flex items-center justify-center mx-auto text-slate-300 shadow-inner">
                                  <QrCode size={36} />
                               </div>
                               <p className="text-sm font-bold text-slate-500 max-w-[250px] mx-auto">
                                 Clique em "Pagar Agora com PIX" acima para gerar o seu QR Code.
                               </p>
                            </div>
                          ) : (
                            <div className="w-full max-w-md mx-auto space-y-8">
                              
                              {/* QR Code */}
                              {pixView?.qrCodeBase64 && (
                                <div className="bg-slate-50 p-8 rounded-3xl border border-slate-200/80 flex flex-col items-center gap-5 w-full shadow-inner">
                                   <div className="bg-indigo-600 text-white text-[10px] font-extrabold uppercase tracking-widest px-4 py-1.5 rounded-full shadow-sm">
                                     Escaneie para Pagar
                                   </div>
                                   <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-md w-56 h-56 md:w-64 md:h-64 transition-transform hover:scale-105 duration-300">
                                     <img
                                       className="w-full h-full object-contain mix-blend-multiply"
                                       src={`data:image/png;base64,${pixView.qrCodeBase64}`}
                                       alt="QR Code PIX"
                                     />
                                   </div>
                                   {pixView?.pixExpiresAt && (
                                     <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
                                       <Clock size={14} className="text-amber-500"/> Expira em: {formatDate(pixView.pixExpiresAt)}
                                     </div>
                                   )}
                                </div>
                              )}

                              {/* PIX Copia e Cola */}
                              {pixView?.pixCopyPaste && (
                                <div className="w-full space-y-2">
                                  <label className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">PIX Copia e Cola</label>
                                  <div className="relative w-full group">
                                    <textarea
                                      readOnly
                                      value={pixView.pixCopyPaste}
                                      className="h-28 w-full resize-none rounded-2xl border border-slate-200/80 bg-white p-4 text-xs font-mono font-bold text-slate-500 focus:outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 pr-16 shadow-sm transition-all"
                                    />
                                    <button
                                      onClick={copyPix}
                                      className="absolute right-3 bottom-3 p-3 rounded-xl bg-slate-900 text-white shadow-md hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-slate-900/20"
                                      title="Copiar PIX"
                                    >
                                      {copiedPix ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {checkout?.payment?.checkoutUrl && (
                                <div className="pt-4 border-t border-slate-100">
                                  <a
                                    href={checkout.payment.checkoutUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="w-full h-14 flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-6 text-sm font-extrabold text-slate-700 hover:bg-slate-50 hover:text-indigo-600 shadow-sm active:scale-[0.98] transition-all"
                                  >
                                    Abrir Link de Pagamento <ExternalLink size={16} />
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Aba Cartão */}
                      {cardMode === 'card' && (
                        <div className="space-y-8 w-full animate-in fade-in slide-in-from-bottom-2 duration-300 bg-white border border-slate-200/60 rounded-3xl p-6 sm:p-10 shadow-sm">
                          
                          {status?.subscription?.mpPreapprovalId && (
                            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-6 w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-sm">
                              <div>
                                <div className="flex items-center gap-2 mb-1.5">
                                   <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center border border-emerald-200/50">
                                     <ShieldCheck size={16} />
                                   </div>
                                   <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-800">Assinatura Ativa</span>
                                </div>
                                <p className="text-sm font-semibold text-emerald-700/80 leading-relaxed ml-10">
                                  Sua renovação automática está configurada via Mercado Pago. O valor será debitado no vencimento.
                                </p>
                              </div>
                              <button
                                onClick={onCancelAutoBilling}
                                disabled={isSubscribing}
                                className="w-full sm:w-auto min-h-[44px] rounded-xl border border-rose-200/80 bg-white px-5 py-2.5 text-xs font-extrabold text-rose-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 transition-all shadow-sm active:scale-95 shrink-0 focus:outline-none focus:ring-4 focus:ring-rose-500/10"
                              >
                                {isSubscribing ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Cancelar Assinatura'}
                              </button>
                            </div>
                          )}

                          {!status?.subscription?.mpPreapprovalId && (
                            <div className="flex items-start gap-4 p-5 bg-indigo-50/50 border border-indigo-100/50 rounded-2xl">
                              <Shield className="w-6 h-6 text-indigo-400 shrink-0" />
                              <p className="text-sm text-slate-600 font-medium leading-relaxed">
                                Pague de forma avulsa com seu cartão de crédito ou ative a <strong className="text-indigo-800">Renovação Automática</strong> para evitar bloqueios de sistema no vencimento. Seus dados são criptografados pelo Mercado Pago.
                              </p>
                            </div>
                          )}

                          <div className="grid gap-5 w-full">
                             <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full">
                               <div className="space-y-1.5">
                                 <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Função do Cartão</label>
                                 <div className="relative group">
                                   <select
                                     value={cardType}
                                     onChange={(e) => setCardType(e.target.value as any)}
                                     className="w-full h-14 appearance-none rounded-2xl border border-slate-200/80 bg-white hover:bg-slate-50 px-5 text-sm font-bold text-slate-800 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 transition-all shadow-sm cursor-pointer outline-none"
                                   >
                                     <option value="credit_card">Cartão de Crédito</option>
                                     <option value="debit_card">Cartão de Débito</option>
                                   </select>
                                   <div className="absolute inset-y-0 right-0 flex items-center pr-5 pointer-events-none text-slate-400 group-hover:text-indigo-500 transition-colors">
                                      <ChevronDown size={18} />
                                   </div>
                                 </div>
                               </div>
                               <div className="space-y-1.5">
                                 <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">E-mail do Pagador</label>
                                 <input
                                   type="email"
                                   value={payerEmail}
                                   onChange={(e) => setPayerEmail(e.target.value)}
                                   className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 placeholder:font-medium transition-all shadow-sm outline-none"
                                   placeholder="nome@email.com"
                                 />
                               </div>
                             </div>

                             {/* Visual Card grouping */}
                             <div className="bg-slate-50 p-6 rounded-3xl border border-slate-200/60 shadow-inner space-y-5">
                               <div className="space-y-1.5">
                                 <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Número do Cartão</label>
                                 <input
                                   type="tel"
                                   value={cardNumber}
                                   onChange={(e) => setCardNumber(e.target.value)}
                                   className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-lg tracking-widest font-mono font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 transition-all shadow-sm outline-none"
                                   placeholder="0000 0000 0000 0000"
                                   maxLength={19}
                                 />
                               </div>

                               <div className="space-y-1.5">
                                 <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Nome Impresso no Cartão</label>
                                 <input
                                   type="text"
                                   value={cardHolderName}
                                   onChange={(e) => setCardHolderName(e.target.value.toUpperCase())}
                                   className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm uppercase font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 placeholder:normal-case placeholder:font-medium transition-all shadow-sm outline-none"
                                   placeholder="NOME DO TITULAR"
                                 />
                               </div>

                               <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                 <div className="space-y-1.5">
                                   <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Mês (MM)</label>
                                   <input
                                     type="tel"
                                     value={cardExpirationMonth}
                                     onChange={(e) => setCardExpirationMonth(e.target.value)}
                                     className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm text-center font-mono font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 transition-all shadow-sm outline-none"
                                     placeholder="MM"
                                     maxLength={2}
                                   />
                                 </div>
                                 <div className="space-y-1.5">
                                   <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Ano (AA)</label>
                                   <input
                                     type="tel"
                                     value={cardExpirationYear}
                                     onChange={(e) => setCardExpirationYear(e.target.value)}
                                     className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm text-center font-mono font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 transition-all shadow-sm outline-none"
                                     placeholder="AA"
                                     maxLength={2}
                                   />
                                 </div>
                                 <div className="space-y-1.5">
                                   <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">Cód. (CVV)</label>
                                   <input
                                     type="tel"
                                     value={cardCvv}
                                     onChange={(e) => setCardCvv(e.target.value)}
                                     className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm text-center font-mono font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 transition-all shadow-sm outline-none"
                                     placeholder="123"
                                     maxLength={4}
                                   />
                                 </div>
                                 <div className="col-span-2 sm:col-span-1 space-y-1.5">
                                   <label className="block text-[11px] font-extrabold uppercase tracking-widest text-slate-500 ml-1">CPF do Titular</label>
                                   <input
                                     type="tel"
                                     value={cardCpf}
                                     onChange={(e) => setCardCpf(e.target.value)}
                                     className="w-full h-14 rounded-2xl border border-slate-200/80 bg-white px-5 text-sm font-mono font-bold text-slate-900 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 placeholder:text-slate-300 transition-all shadow-sm outline-none"
                                     placeholder="000.000.000-00"
                                     maxLength={14}
                                   />
                                 </div>
                               </div>
                             </div>
                          </div>

                          <div className="flex flex-col gap-4 pt-6 border-t border-slate-100 w-full">
                             <button
                               onClick={onPayWithCard}
                               disabled={isPaying || !selectedPlanId || !cardNumber || !cardCvv}
                               className="w-full h-14 rounded-2xl bg-indigo-600 px-6 text-sm md:text-base font-extrabold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 disabled:shadow-none active:scale-[0.98] transition-all flex items-center justify-center gap-2 focus:outline-none focus:ring-4 focus:ring-indigo-500/30"
                             >
                               {isPaying ? <Loader2 className="w-5 h-5 animate-spin" /> : <CreditCard size={20} />}
                               {isPaying ? 'Processando Pagamento...' : `Pagar R$ ${formatMoney(discountPreview ? discountPreview.finalAmount : resolvePlanAmount(selectedPlan))} via Cartão`}
                             </button>

                             <button
                               onClick={onEnableAutoBilling}
                               disabled={isSubscribing || !selectedPlanId || !!status?.subscription?.mpPreapprovalId || !cardNumber}
                               className="w-full h-14 flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-200/80 bg-white px-6 text-sm font-extrabold text-slate-600 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 disabled:opacity-50 active:scale-[0.98] transition-all shadow-sm focus:outline-none focus:ring-4 focus:ring-slate-100"
                             >
                               {status?.subscription?.mpPreapprovalId ? (
                                 <><CheckCircle2 size={18} className="text-emerald-500"/> Assinatura Ativa</>
                               ) : isSubscribing ? (
                                 <><Loader2 className="w-4 h-4 animate-spin text-slate-400" /> Ativando Assinatura...</>
                               ) : (
                                 <><RefreshCw size={18} className="text-slate-400"/> Ativar Renovação Automática</>
                               )}
                             </button>
                          </div>
                        </div>
                      )}
                    </div>
                 </div>
               </div>
            </div>
          </div>

          {/* Coluna Lateral (Direita - 4 colunas) */}
          <div className="flex flex-col gap-6 md:gap-8 lg:col-span-4 w-full">
            
            {/* Pagamento Seguro Box */}
            <div className="rounded-3xl border border-slate-200/60 bg-slate-50 p-6 md:p-8 shadow-sm w-full">
               <div className="flex items-center gap-3 mb-5">
                  <div className="h-12 w-12 bg-white border border-slate-200 rounded-2xl flex items-center justify-center text-emerald-600 shrink-0 shadow-sm">
                    <ShieldCheck size={24} />
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">Pagamento Seguro</h3>
               </div>
               <p className="text-sm font-medium text-slate-600 leading-relaxed mb-6">
                 Suas transações são processadas com criptografia de ponta a ponta pelo <strong>Mercado Pago</strong>. A VIA não armazena os dados do seu cartão.
               </p>
               <ul className="space-y-4 text-sm text-slate-700 font-bold">
                 <li className="flex items-center gap-3"><div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0"><Check size={14} /></div> Liberação imediata após PIX</li>
                 <li className="flex items-center gap-3"><div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0"><Check size={14} /></div> Cancelamento simples e rápido</li>
                 <li className="flex items-center gap-3"><div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0"><Check size={14} /></div> Transparência total, sem taxas ocultas</li>
               </ul>
            </div>

            {/* Renovação Automática Hint */}
            <div className="rounded-3xl border border-indigo-100 bg-indigo-50/50 p-6 md:p-8 w-full shadow-sm relative overflow-hidden">
               <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-indigo-200/30 rounded-full blur-2xl pointer-events-none" />
               <h3 className="text-base font-extrabold text-indigo-900 mb-2 relative z-10 flex items-center gap-2">
                 <RefreshCw className="w-5 h-5 text-indigo-500" />
                 Renovação Automática
               </h3>
               <p className="text-sm font-medium text-indigo-800/80 leading-relaxed relative z-10">
                 Evite suspensões ativando a cobrança no cartão de crédito. O valor será debitado todo ciclo automaticamente e você pode cancelar quando quiser diretamente por esta tela, com um clique.
               </p>
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
}

export default PlanoPage;