import { prisma } from '../infra/prisma';
import { randomUUID } from 'crypto';

export function isIsoDateString(value: unknown) {
	const v = String(value || '').trim();
	if (!v) return false;
	const d = new Date(v);
	return !Number.isNaN(d.getTime());
}
export function computeActiveUntil(validity: string, from: Date) {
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
	// MONTHLY (default)
	d.setMonth(d.getMonth() + 1);
	return d;
}
export function pickBillingCoupon(meta: any): null | {
	couponId: string;
	code: string;
	percent: number;
	appliesTo?: string | null;
	reservedAt?: string | null;
} {
	try {
		const billing = meta?.billing && typeof meta.billing === 'object' ? meta.billing : null;
		const c = billing?.coupon && typeof billing.coupon === 'object' ? billing.coupon : null;
		if (!c) return null;
		const couponId = String(c.couponId || c.id || '').trim();
		const code = String(c.code || '').trim().toUpperCase();
		const percent = Number(c.percent);
		const appliesTo = c.appliesTo ? String(c.appliesTo).trim().toUpperCase() : null;
		const reservedAt = c.reservedAt ? String(c.reservedAt) : null;
		if (!couponId || !code || !Number.isFinite(percent)) return null;
		return { couponId, code, percent, appliesTo, reservedAt };
	} catch {
		return null;
	}
}
export function resolveBillingSnapshot(metadata: any) {
	const meta = metadata && typeof metadata === 'object' ? metadata : {};
	const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : null;
	const publicSignup = meta.public_signup && typeof meta.public_signup === 'object' ? meta.public_signup : null;

	const trialEndsAt =
		(billing && isIsoDateString((billing as any).trialEndsAt) && String((billing as any).trialEndsAt)) ||
		(publicSignup && isIsoDateString((publicSignup as any).trialEndsAt) && String((publicSignup as any).trialEndsAt)) ||
		null;
	const activeUntil = billing && isIsoDateString((billing as any).activeUntil) ? String((billing as any).activeUntil) : null;
	const status = billing && typeof (billing as any).status === 'string' ? String((billing as any).status) : null;
	const pendingPlanId = billing && typeof (billing as any).pendingPlanId === 'string' ? String((billing as any).pendingPlanId) : null;

	return { status, trialEndsAt, activeUntil, pendingPlanId };
}
/**
 * Internal helper for webhook: compute activeUntil for a plan.
 */
export async function billingActivateCompanyFromApprovedPayment(params: {
	companyId: string;
	planId: string;
	approvedAt?: Date;
	mpPaymentId?: string;
	amount?: number | null;
	transactionId?: string | null;
}) {
	const companyId = String(params.companyId || '').trim();
	const planId = String(params.planId || '').trim();
	if (!companyId || !planId) return;

	const company = await prisma.company.findUnique({ where: { id: companyId }, select: { metadata: true } });
	const plan = await prisma.plan.findUnique({ where: { id: planId }, select: { validity: true, segment: true } });
	if (!company || !plan) return;

	const approvedAt = params.approvedAt || new Date();
	const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
	const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
	const snapshot = resolveBillingSnapshot(meta);
	const currentActiveUntil = snapshot.activeUntil ? new Date(snapshot.activeUntil) : null;
	const base = currentActiveUntil && currentActiveUntil > approvedAt ? currentActiveUntil : approvedAt;
	const activeUntil = computeActiveUntil(String(plan.validity || 'MONTHLY'), base);

	const coupon = pickBillingCoupon(meta);
	if (coupon && coupon.couponId) {
		try {
			await prisma.saasCouponRedemption.updateMany({
				where: { couponId: coupon.couponId, companyId, status: 'reserved' },
				data: {
					status: 'consumed',
					consumedAt: new Date(),
					consumedTransactionId: String(params.transactionId || `saas_plan:${companyId}:${randomUUID()}`),
				},
			});
		} catch {
			// ignore
		}
	}

	const nextMeta = {
		...meta,
		billing: {
			...billing,
			status: 'active',
			trialEndsAt: snapshot.trialEndsAt || null,
			activeUntil: activeUntil.toISOString(),
			pendingPlanId: null,
			pendingTransactionId: null,
			coupon: null,
			lastPayment: {
				provider: 'mercado_pago',
				mpPaymentId: params.mpPaymentId || null,
				amount: params.amount ?? null,
				approvedAt: approvedAt.toISOString(),
				transactionId: params.transactionId || null,
				planId,
			},
			updatedAt: new Date().toISOString(),
		},
	};

	await prisma.company.update({ where: { id: companyId }, data: { saasPlanId: planId, metadata: nextMeta as any } });
}
