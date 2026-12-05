import axios from 'axios';
import { appLogger } from '../infra/logger';
import { prisma } from '../infra/prisma';

export function computeSaasActiveUntil(validity: string, from: Date) {
  const v = String(validity || '').toUpperCase();
  const d = new Date(from);
  if (v === 'ANNUAL') {
    d.setFullYear(d.getFullYear() + 1);
    return d;
  }
  if (v === 'SEMIANNUAL') {
    d.setMonth(d.getMonth() + 6);
    return d;
  }
  if (v === 'QUARTERLY') {
    d.setMonth(d.getMonth() + 3);
    return d;
  }
  d.setMonth(d.getMonth() + 1);
  return d;
}
export function resolvePlanAmount(plan: any) {
  const validity = String(plan?.validity || 'MONTHLY').toUpperCase();
  const vp = plan?.validityPrice != null ? Number(plan.validityPrice) : NaN;
  const mp = plan?.monthlyPrice != null ? Number(plan.monthlyPrice) : NaN;
  const ap = plan?.annualPrice != null ? Number(plan.annualPrice) : NaN;

  if (Number.isFinite(vp) && vp > 0) return vp;
  if (validity === 'ANNUAL' && Number.isFinite(ap) && ap > 0) return ap;
  return Number.isFinite(mp) ? mp : 0;
}
export async function tryUpdatePreapprovalAmount(params: { preapprovalId: string; token: string; amount: number }) {
  const preapprovalId = String(params.preapprovalId || '').trim();
  const token = String(params.token || '').trim();
  const amount = Number(params.amount);
  if (!preapprovalId || !token || !Number.isFinite(amount) || amount <= 0) return false;

  try {
    await axios.put(
      `https://api.mercadopago.com/preapproval/${preapprovalId}`,
      { auto_recurring: { transaction_amount: Math.round(amount * 100) / 100 } },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, timeout: 8000 }
    );
    return true;
  } catch (err: any) {
    appLogger.warn('[MP-WEBHOOK] Falha ao atualizar valor da assinatura (preapproval):', err?.response?.data || err?.message || err);
    return false;
  }
}
export async function activateCompanyBillingFromSaasPayment(params: {
  companyId: string;
  planId: string;
  mpPaymentId: string;
  transactionId: string;
  amount: number | null;
  approvedAt: Date;
  mpAccessToken?: string | null;
}) {
  const companyId = String(params.companyId || '').trim();
  const planId = String(params.planId || '').trim();
  if (!companyId || !planId) return;

  const [company, plan] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { metadata: true } }),
    prisma.plan.findUnique({ where: { id: planId }, select: { validity: true, monthlyPrice: true, annualPrice: true, validityPrice: true } }),
  ]);
  if (!company || !plan) return;

  const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
  const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
  const trialEndsAt = typeof billing.trialEndsAt === 'string' ? billing.trialEndsAt : (meta.public_signup?.trialEndsAt || null);

  const currentActiveUntil = typeof billing.activeUntil === 'string' ? new Date(billing.activeUntil) : null;
  const baseFrom = currentActiveUntil && !Number.isNaN(currentActiveUntil.getTime()) && currentActiveUntil > params.approvedAt ? currentActiveUntil : params.approvedAt;
  const activeUntil = computeSaasActiveUntil(String(plan.validity || 'MONTHLY'), baseFrom);

  const coupon = billing.coupon && typeof billing.coupon === 'object' ? billing.coupon : null;
  const couponId = coupon ? String((coupon as any).couponId || (coupon as any).id || '').trim() : '';
  if (couponId) {
    try {
      await prisma.saasCouponRedemption.updateMany({
        where: { couponId, companyId, status: 'reserved' },
        data: { status: 'consumed', consumedAt: new Date(), consumedTransactionId: String(params.transactionId || '') || null },
      });
    } catch {
      // ignore
    }
  }

  // Se a assinatura (preapproval) foi criada com valor descontado, volta para o valor cheio após o 1º pagamento aprovado.
  const sub = billing.subscription && typeof billing.subscription === 'object' ? billing.subscription : null;
  const mpPreapprovalId = sub ? String((sub as any).mpPreapprovalId || (sub as any).mp_preapproval_id || '').trim() : '';
  const subCoupon = sub && (sub as any).coupon && typeof (sub as any).coupon === 'object' ? (sub as any).coupon : null;
  const alreadyConsumed = subCoupon && Boolean((subCoupon as any).consumedAt);
  const baseAmount = resolvePlanAmount(plan);
  if (mpPreapprovalId && subCoupon && !alreadyConsumed && params.mpAccessToken && Number.isFinite(baseAmount) && baseAmount > 0) {
    await tryUpdatePreapprovalAmount({ preapprovalId: mpPreapprovalId, token: String(params.mpAccessToken), amount: baseAmount });
  }

  const nextMeta = {
    ...meta,
    billing: {
      ...billing,
      status: 'active',
      trialEndsAt: trialEndsAt || null,
      activeUntil: activeUntil.toISOString(),
      pendingPlanId: null,
      pendingTransactionId: null,
      coupon: null,
      subscription: sub
        ? {
            ...sub,
            coupon: subCoupon
              ? {
                  ...subCoupon,
                  consumedAt: (subCoupon as any).consumedAt || new Date().toISOString(),
                  baseAmount: (subCoupon as any).baseAmount ?? baseAmount,
                }
              : null,
          }
        : sub,
      lastPayment: {
        provider: 'mercado_pago',
        mpPaymentId: params.mpPaymentId,
        amount: params.amount,
        approvedAt: params.approvedAt.toISOString(),
        transactionId: params.transactionId,
        planId,
      },
      updatedAt: new Date().toISOString(),
    },
  };

  await prisma.company.update({ where: { id: companyId }, data: { saasPlanId: planId, metadata: nextMeta as any } });
}
