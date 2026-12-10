import type { Router } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth';
import { prisma } from '../infra/prisma';
import { planSegmentsFor } from '../utils/segment';
import { getGlobalMercadoPagoAccessToken } from './billing.routes.getGlobalMercadoPagoAccessToken';
import { pickBillingCoupon, resolveBillingSnapshot } from './billing.routes.billingActivateCompanyFromApprovedPayment';
import { applyPercentDiscount, resolveMpRecurringFromValidity } from './billing.routes.shared';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { appLogger } from '../infra/logger';

export function registerSubscribecardRoutes(router: Router) {
/**
 * POST /api/billing/subscribe-card
 * Cria uma assinatura (preapproval) para cobrança automática no cartão.
 */
router.post('/subscribe-card', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		const email = String(req.user?.email || req.user?.username || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const { planId, token, payer } = req.body || {};
		const normalizedPlanId = String(planId || '').trim();
		const cardToken = String(token || '').trim();
		if (!normalizedPlanId) return res.status(400).json({ success: false, message: 'planId é obrigatório.' });
		if (!cardToken) return res.status(400).json({ success: false, message: 'token do cartão é obrigatório.' });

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
		if (!tokenMp) return res.status(409).json({ success: false, message: 'Mercado Pago não configurado no SuperAdmin (access_token).' });

		const validity = String(plan.validity || 'MONTHLY');
		const baseAmount = (() => {
			const vp = plan.validityPrice != null ? Number(plan.validityPrice as any) : NaN;
			const mp = plan.monthlyPrice != null ? Number(plan.monthlyPrice as any) : NaN;
			const ap = plan.annualPrice != null ? Number(plan.annualPrice as any) : NaN;
			if (Number.isFinite(vp) && vp > 0) return vp;
			if (String(validity).toUpperCase() === 'ANNUAL' && Number.isFinite(ap) && ap > 0) return ap;
			return Number.isFinite(mp) ? mp : 0;
		})();

		let amount = baseAmount;
		let discount: any = null;
		const metaForCoupon: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const coupon = pickBillingCoupon(metaForCoupon);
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

		const recurring = resolveMpRecurringFromValidity(validity);
		const transactionId = `saas_plan:${companyId}:${plan.id}:${randomUUID()}`;
		const start = new Date();

		const payload: any = {
			reason: `Assinatura - Plano ${plan.name} (${validity}) - ${company.name}`,
			external_reference: transactionId,
			payer_email: String(payer?.email || email || 'cliente@exemplo.com').trim(),
			card_token_id: cardToken,
			auto_recurring: {
				frequency: recurring.frequency,
				frequency_type: recurring.frequency_type,
				transaction_amount: Math.round(amount * 100) / 100,
				currency_id: 'BRL',
				start_date: start.toISOString(),
			},
			notification_url: `${process.env.MP_URL}/api/mp/webhook/${companyId}`,
			metadata: {
				kind: 'saas_plan',
				planId: plan.id,
				company_id: companyId,
				company_segment: company.segment,
				validity,
				source: 'subscription_preapproval',
				coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : undefined,
			},
		};

		const resp = await axios.post('https://api.mercadopago.com/preapproval', payload, {
			headers: {
				Authorization: `Bearer ${tokenMp}`,
				'Content-Type': 'application/json',
				'X-Idempotency-Key': transactionId.slice(0, 240),
			},
		});
		const pre = resp.data as any;
		const preId = String(pre?.id || '').trim();
		const preStatus = String(pre?.status || '').trim().toLowerCase();
		if (!preId) return res.status(500).json({ success: false, message: 'Falha ao criar assinatura no Mercado Pago.' });

		const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const snapshot = resolveBillingSnapshot(meta);
		const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
		const nextMeta = {
			...meta,
			billing: {
				...billing,
				status: snapshot.status || (snapshot.trialEndsAt ? 'trial' : 'pending'),
				trialEndsAt: snapshot.trialEndsAt || null,
				activeUntil: snapshot.activeUntil || null,
				pendingPlanId: plan.id,
				pendingTransactionId: transactionId,
				subscription: {
					provider: 'mercado_pago',
					mpPreapprovalId: preId,
					status: preStatus,
					planId: plan.id,
					createdAt: new Date().toISOString(),
					transactionId,
					coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent, baseAmount, firstCycleAmount: amount } : null,
				},
				updatedAt: new Date().toISOString(),
			},
		};
		await prisma.company.update({ where: { id: companyId }, data: { saasPlanId: plan.id, metadata: nextMeta as any } });

		return res.json({
			success: true,
			subscription: { provider: 'mercado_pago', mpPreapprovalId: preId, status: preStatus, planId: plan.id },
		});
	} catch (error: any) {
		appLogger.error('[Billing] subscribe-card error', error?.response?.data || error);
		return res.status(500).json({ success: false, message: error?.response?.data?.message || error?.message || 'Erro ao criar assinatura no cartão.' });
	}
});
/**
 * POST /api/billing/cancel-subscription
 * Cancela assinatura (preapproval) no Mercado Pago.
 */
router.post('/cancel-subscription', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const tokenMp = await getGlobalMercadoPagoAccessToken();
		if (!tokenMp) return res.status(409).json({ success: false, message: 'Mercado Pago não configurado no SuperAdmin (access_token).' });

		const company = await prisma.company.findUnique({ where: { id: companyId }, select: { metadata: true } });
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const subId = String(meta?.billing?.subscription?.mpPreapprovalId || '').trim();
		if (!subId) return res.status(404).json({ success: false, message: 'Nenhuma assinatura encontrada.' });

		await axios.put(
			`https://api.mercadopago.com/preapproval/${subId}`,
			{ status: 'cancelled' },
			{ headers: { Authorization: `Bearer ${tokenMp}`, 'Content-Type': 'application/json' } }
		);

		const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
		const nextMeta = {
			...meta,
			billing: {
				...billing,
				subscription: {
					...((billing as any).subscription || {}),
					status: 'cancelled',
					cancelledAt: new Date().toISOString(),
				},
				updatedAt: new Date().toISOString(),
			},
		};

		await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });
		return res.json({ success: true });
	} catch (error: any) {
		appLogger.error('[Billing] cancel-subscription error', error?.response?.data || error);
		return res.status(500).json({ success: false, message: error?.response?.data?.message || error?.message || 'Erro ao cancelar assinatura.' });
	}
});
}
