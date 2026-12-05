import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiCall } from '@/utils/api';
import { AlertTriangle, Clock, X, ArrowRight } from 'lucide-react';

type BillingStatusResponse = {
  success: boolean;
  company?: { id: string; name: string; segment: string };
  billing?: {
    activeUntil: string | null;
    trialEndsAt: string | null;
    trialOk: boolean;
    activeOk: boolean;
    accessOk: boolean;
    daysToExpire?: number | null;
    daysToTrialEnd?: number | null;
    overdueDays?: number;
    willLockAt?: string | null;
  };
};

const BILLING_STATUS_TTL_MS = 60_000;
let billingStatusCache: { value: BillingStatusResponse | null; timestamp: number } = { value: null, timestamp: 0 };
let billingStatusPromise: Promise<BillingStatusResponse | null> | null = null;

async function getBillingStatusCached(): Promise<BillingStatusResponse | null> {
  const now = Date.now();
  if (billingStatusCache.value && now - billingStatusCache.timestamp < BILLING_STATUS_TTL_MS) {
    return billingStatusCache.value;
  }

  if (!billingStatusPromise) {
    billingStatusPromise = apiCall<BillingStatusResponse>({
      endpoint: '/billing/status',
      method: 'GET',
      retry: false,
      useCache: true,
      timeout: 30_000,
    })
      .then((s) => {
        billingStatusCache = { value: s ?? null, timestamp: Date.now() };
        return s ?? null;
      })
      .catch(() => {
        // Allow reattempt later
        return null;
      })
      .finally(() => {
        billingStatusPromise = null;
      });
  }

  return billingStatusPromise;
}

function formatDate(value: string | null | undefined) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR');
}

export function BillingNoticeBanner() {
  const [status, setStatus] = useState<BillingStatusResponse | null>(null);
  const [hidden, setHidden] = useState(false);
  const location = useLocation();

  const isPlanoRoute = useMemo(() => String(location.pathname || '').includes('/plano'), [location.pathname]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await getBillingStatusCached();
        if (!cancelled && s) setStatus(s);
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const banner = useMemo(() => {
    const b = status?.billing;
    if (!b) return null;

    const overdue = Number(b.overdueDays || 0);
    if (overdue > 0) {
      // Grace period está no backend (3 dias). Aqui só avisamos.
      return {
        kind: 'danger' as const,
        title: `Plano vencido há ${overdue} dia${overdue === 1 ? '' : 's'}`,
        detail: b.willLockAt ? `Bloqueio de sistema agendado para: ${formatDate(b.willLockAt).split(' ')[0]}` : 'Regularize sua assinatura para evitar a interrupção dos serviços.',
      };
    }

    const d = typeof b.daysToExpire === 'number' ? b.daysToExpire : null;
    if (d != null && d >= 0 && d <= 5) {
      return {
        kind: d <= 2 ? ('danger' as const) : ('warn' as const),
        title: d === 0 ? 'Seu plano vence hoje' : d === 1 ? 'Seu plano vence amanhã' : `Seu plano vence em ${d} dias`,
        detail: 'Não se esqueça de realizar o pagamento para continuar usando a plataforma.',
      };
    }

    const t = typeof b.daysToTrialEnd === 'number' ? b.daysToTrialEnd : null;
    if (t != null && t >= 0 && t <= 5) {
      return {
        kind: t <= 2 ? ('danger' as const) : ('warn' as const),
        title: t === 0 ? 'Seu período de teste termina hoje' : t === 1 ? 'Seu período de teste termina amanhã' : `Seu teste grátis termina em ${t} dias`,
        detail: 'Assine um plano agora para não perder o acesso às ferramentas.',
      };
    }

    return null;
  }, [status]);

  const planHref = useMemo(() => {
    const segment = String(status?.company?.segment || '').trim();
    if (segment) return `/admin/${segment}/plano`;
    return '/admin/plano';
  }, [status?.company?.segment]);

  if (isPlanoRoute || hidden || !banner) return null;

  const isDanger = banner.kind === 'danger';

  return (
    <div className={`mb-6 rounded-3xl border p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 animate-in fade-in slide-in-from-top-4 duration-500 shadow-sm relative overflow-hidden ${
      isDanger 
        ? 'border-rose-200 bg-rose-50 text-rose-900' 
        : 'border-amber-200/60 bg-amber-50 text-amber-900'
    }`}>
      <div className="flex items-start sm:items-center gap-4 relative z-10 w-full">
        <div className={`flex items-center justify-center w-12 h-12 rounded-2xl shrink-0 shadow-inner ${
          isDanger ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
        }`}>
          {isDanger ? <AlertTriangle className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base sm:text-lg font-semibold tracking-tight">{banner.title}</p>
          <p className={`text-sm font-medium mt-0.5 leading-snug ${isDanger ? 'text-rose-700' : 'text-amber-700'}`}>
            {banner.detail}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 w-full sm:w-auto relative z-10 shrink-0 mt-2 sm:mt-0">
        <Link
          to={planHref}
          className="ui-btn ui-btn-primary h-11 w-full px-5 sm:w-auto"
        >
          Ir para Assinatura <ArrowRight className="w-4 h-4" />
        </Link>
        <button
          onClick={() => setHidden(true)}
          className={`flex items-center justify-center w-12 h-12 rounded-2xl border transition-all focus:outline-none shrink-0 ${
            isDanger
              ? 'border-rose-200 bg-white/50 text-rose-600 hover:bg-rose-100 focus:ring-4 focus:ring-rose-500/20'
              : 'border-amber-200/60 bg-white/50 text-amber-600 hover:bg-amber-100 focus:ring-4 focus:ring-amber-500/20'
          }`}
          aria-label="Fechar aviso"
          title="Fechar aviso"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

export default BillingNoticeBanner;
