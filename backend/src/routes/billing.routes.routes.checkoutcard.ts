import type { Router } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth';
import { prisma } from '../infra/prisma';
import { planSegmentsFor } from '../utils/segment';
import { getGlobalMercadoPagoAccessToken } from './billing.routes.getGlobalMercadoPagoAccessToken';
import { pickBillingCoupon, resolveBillingSnapshot, billingActivateCompanyFromApprovedPayment } from './billing.routes.billingActivateCompanyFromApprovedPayment';
import { applyPercentDiscount } from './billing.routes.shared';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { getDbPool } from '../database';
import { appLogger } from '../infra/logger';

export function registerCheckoutcardRoutes(router: Router) {
/**
 * POST /api/billing/checkout-card
 * Cria pagamento por cartão (crédito/débito) com token gerado no frontend.
 */
router.post('/checkout-card', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		const email = String(req.user?.email || req.user?.username || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const { planId, token, paymentMethodId, issuerId, installments, payer, paymentTypeId } = req.body || {};
		const normalizedPlanId = String(planId || '').trim();
		const cardToken = String(token || '').trim();
		const pmId = String(paymentMethodId || '').trim();
		const issuer = issuerId != null && String(issuerId).trim() ? String(issuerId).trim() : undefined;
		const inst = Number(installments || 1);
		const pt = String(paymentTypeId || '').trim();
		const normalizedPaymentTypeId = pt === 'credit_card' || pt === 'debit_card' ? pt : undefined;

		if (!normalizedPlanId) return res.status(400).json({ success: false, message: 'planId é obrigatório.' });
		if (!cardToken) return res.status(400).json({ success: false, message: 'token do cartão é obrigatório.' });
		if (!pmId) return res.status(400).json({ success: false, message: 'paymentMethodId é obrigatório.' });
		if (!Number.isFinite(inst) || inst < 1 || inst > 12) return res.status(400).json({ success: false, message: 'installments inválido.' });

		const company = await prisma.company.findUnique({
			where: { id: companyId },
			select: { id: true, name: true, segment: true, metadata: true },
		});
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const plan = await prisma.plan.findFirst({
			where: { id: normalizedPlanId, segment: { in: planSegmentsFor(company.segment) }, active: true, visible: true },
		});
		if (!plan) return res.status(404).json({ success: false, message: 'Plano não encontrado para este segmento.' });

		const tokenMp = await getGlobalMercadoPagoAccessToken();
		if (!tokenMp) {
			return res.status(409).json({ success: false, message: 'Mercado Pago não configurado no SuperAdmin (access_token).' });
		}

		const validity = String(plan.validity || 'MONTHLY');
		let baseAmount = (() => {
			const vp = plan.validityPrice != null ? Number(plan.validityPrice as any) : NaN;
			const mp = plan.monthlyPrice != null ? Number(plan.monthlyPrice as any) : NaN;
			const ap = plan.annualPrice != null ? Number(plan.annualPrice as any) : NaN;
			if (Number.isFinite(vp) && vp > 0) return vp;
			if (validity === 'ANNUAL' && Number.isFinite(ap) && ap > 0) return ap;
			return Number.isFinite(mp) ? mp : 0;
		})();


		let amount = baseAmount;
		let discount: any = null;
		const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const coupon = pickBillingCoupon(meta);
		const validityUpper = String(validity).toUpperCase();
		if (coupon && Number.isFinite(coupon.percent) && coupon.percent > 0 && coupon.percent < 100) {
			const appliesTo = coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : validityUpper;
			if (appliesTo === validityUpper) {
				const d = applyPercentDiscount(baseAmount, coupon.percent);
				amount = d.discountedAmount;
				discount = { couponId: coupon.couponId, code: coupon.code, percent: d.percent, baseAmount, discountValue: d.discountValue, finalAmount: amount };
			}
		}

		if (!Number.isFinite(amount) || amount <= 0) {
			return res.status(409).json({ success: false, message: 'Plano sem preço válido.' });
		}

		const transactionId = `saas_plan:${companyId}:${randomUUID()}`;

		// MP API: /v1/payments
		const payload: any = {
			transaction_amount: Math.round(amount * 100) / 100,
			token: cardToken,
			description: `Plano ${plan.name} (${validity}) - ${company.name}`,
			installments: inst,
			payment_method_id: pmId,
			external_reference: transactionId,
			notification_url: `${process.env.MP_URL}/api/mp/webhook/${companyId}`,
			payer: {
				email: String(payer?.email || email || 'cliente@exemplo.com').trim(),
				identification: payer?.identification?.type && payer?.identification?.number ? {
					type: String(payer.identification.type),
					number: String(payer.identification.number).replace(/\D/g, ''),
				} : undefined,
			},
			metadata: {
				kind: 'saas_plan',
				planId: plan.id,
				company_id: companyId,
				company_segment: company.segment,
				validity,
				coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : undefined,
			},
		};
		if (issuer) payload.issuer_id = issuer;
		if (normalizedPaymentTypeId) payload.payment_type_id = normalizedPaymentTypeId;

		const resp = await axios.post('https://api.mercadopago.com/v1/payments', payload, {
			headers: {
				Authorization: `Bearer ${tokenMp}`,
				'Content-Type': 'application/json',
				'X-Idempotency-Key': transactionId.slice(0, 240),
			},
		});
		const payment = resp.data;
		const status = String(payment?.status || '').toLowerCase();
		const mapped = status === 'approved' || status === 'authorized'
			? 'approved'
			: status === 'in_process' || status === 'in_mediation'
				? 'processing'
				: status === 'pending'
					? 'pending'
					: status === 'rejected'
						? 'rejected'
						: status === 'cancelled'
							? 'cancelled'
							: 'error';

		const pool = getDbPool();
		try {
			await pool.query(
				`INSERT INTO payment_transactions (
					company_id, transaction_id, provider, payment_type, amount, status, payment_id,
					customer_name, customer_email, metadata, raw_response, created_at, updated_at
				) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW())`,
				[
					companyId,
					transactionId,
					'mercado_pago',
					normalizedPaymentTypeId || 'credit_card',
					amount,
					mapped,
					String(payment?.id || ''),
					company.name,
					email || null,
					JSON.stringify({ kind: 'saas_plan', planId: plan.id, validity, segment: company.segment, paymentMethodId: pmId, paymentTypeId: normalizedPaymentTypeId || null, coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : null }),
					JSON.stringify(payment || {}),
				]
			);
		} catch (e: any) {
			appLogger.warn('[Billing] failed to insert card payment_transactions', e?.message || e);
		}

		// Marca como pending (se não aprovou instantaneamente)
		const snapshot = resolveBillingSnapshot(company.metadata as any);
		const metaPending: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const billingPending = metaPending.billing && typeof metaPending.billing === 'object' ? metaPending.billing : {};
		const nextMeta = {
			...metaPending,
			billing: {
				...billingPending,
				status: snapshot.status || (snapshot.trialEndsAt ? 'trial' : 'pending'),
				trialEndsAt: snapshot.trialEndsAt || null,
				activeUntil: snapshot.activeUntil || null,
				pendingPlanId: plan.id,
				pendingTransactionId: transactionId,
				updatedAt: new Date().toISOString(),
			},
		};
		await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });

		// Se aprovou, ativa já (webhook também vai chegar, mas isso melhora UX)
		if (mapped === 'approved') {
			await billingActivateCompanyFromApprovedPayment({
				companyId,
				planId: plan.id,
				approvedAt: payment?.date_approved ? new Date(payment.date_approved) : new Date(),
				mpPaymentId: String(payment?.id || ''),
				amount,
				transactionId,
			});
		}

		return res.json({
			success: true,
			transactionId,
			plan: { id: plan.id, name: plan.name, validity: plan.validity, amount },
			payment: {
				provider: 'mercado_pago',
				paymentId: String(payment?.id || ''),
				status: mapped,
			},
		});
	} catch (error: any) {
		appLogger.error('[Billing] checkout-card error', error?.response?.data || error);
		return res.status(500).json({ success: false, message: error?.response?.data?.message || error?.message || 'Erro ao cobrar no cartão.' });
	}
});
}
