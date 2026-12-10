import type { Router } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth';
import { prisma } from '../infra/prisma';
import { planSegmentsFor } from '../utils/segment';
import { getGlobalMercadoPagoAccessToken, parseJsonSafe } from './billing.routes.getGlobalMercadoPagoAccessToken';
import { pickBillingCoupon, resolveBillingSnapshot } from './billing.routes.billingActivateCompanyFromApprovedPayment';
import { applyPercentDiscount, extractPixInfoFromGatewayResponse } from './billing.routes.shared';
import { getDbPool } from '../database';
import { randomUUID } from 'crypto';
import { MercadoPagoProvider } from '../modules/payments/providers/mercadoPago.provider';
import { appLogger } from '../infra/logger';

export function registerCheckoutRoutes(router: Router) {
/**
 * POST /api/billing/checkout
 * Cria cobrança (PIX) do plano escolhido.
 */
router.post('/checkout', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		const email = String(req.user?.email || req.user?.username || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const { planId } = req.body || {};
		const normalizedPlanId = String(planId || '').trim();
		if (!normalizedPlanId) return res.status(400).json({ success: false, message: 'planId é obrigatório.' });

		const company = await prisma.company.findUnique({
			where: { id: companyId },
			select: { id: true, name: true, segment: true, metadata: true },
		});
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const plan = await prisma.plan.findFirst({
			where: { id: normalizedPlanId, segment: { in: planSegmentsFor(company.segment) }, active: true, visible: true },
		});
		if (!plan) return res.status(404).json({ success: false, message: 'Plano não encontrado para este segmento.' });

		const token = await getGlobalMercadoPagoAccessToken();
		if (!token) {
			return res.status(409).json({
				success: false,
				message: 'Mercado Pago não configurado no SuperAdmin (access_token).',
			});
		}

		// Price selection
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
		const metaForCoupon: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const coupon = pickBillingCoupon(metaForCoupon);
		const validityUpper = String(validity).toUpperCase();
		if (coupon && Number.isFinite(coupon.percent) && coupon.percent > 0 && coupon.percent < 100) {
			const appliesTo = coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : validityUpper;
			if (appliesTo === validityUpper) {
				const d = applyPercentDiscount(baseAmount, coupon.percent);
				amount = d.discountedAmount;
				discount = {
					couponId: coupon.couponId,
					code: coupon.code,
					percent: d.percent,
					baseAmount,
					discountValue: d.discountValue,
					finalAmount: amount,
				};
			}
		}

		if (!Number.isFinite(amount) || amount <= 0) {
			return res.status(409).json({ success: false, message: 'Plano sem preço válido.' });
		}

		// Reuse latest pending tx for same plan (avoid duplicates)
		const pool = getDbPool();
		try {
			const existing = await pool.query(
				`SELECT transaction_id, payment_id, status, raw_response, amount
				 FROM payment_transactions
				 WHERE company_id = $1 AND (metadata->>'kind') = 'saas_plan' AND (metadata->>'planId') = $2
				   AND status IN ('pending','processing')
				 ORDER BY created_at DESC
				 LIMIT 1`,
				[companyId, plan.id]
			);
			if (existing.rows[0]) {
				const prevAmount = existing.rows[0].amount != null ? Number(existing.rows[0].amount) : NaN;
				if (Number.isFinite(prevAmount) && Math.abs(prevAmount - amount) > 0.009) {
					// Coupon/price changed; don't reuse.
				} else {
				const parsed = parseJsonSafe<any>(existing.rows[0].raw_response, {});
				const pix = extractPixInfoFromGatewayResponse(parsed);
				return res.json({
					success: true,
					reused: true,
					transactionId: existing.rows[0].transaction_id,
					plan: { id: plan.id, name: plan.name, validity: plan.validity, amount, baseAmount },
					discount,
					payment: {
						provider: 'mercado_pago',
						paymentId: existing.rows[0].payment_id,
						status: existing.rows[0].status,
						...pix,
					},
				});
				}
			}
		} catch {
			// ignore
		}

		const transactionId = `saas_plan:${companyId}:${randomUUID()}`;

		const provider = new MercadoPagoProvider();
		const result = await provider.createPayment(
			{
				companyId,
				transactionId,
				amount,
				type: 'pix',
				segment: 'other',
				description: `Plano ${plan.name} (${validity}) - ${company.name}`,
				items: [
					{
						id: plan.id,
						title: `Plano ${plan.name}`,
						description: `Assinatura ${validity}`,
						quantity: 1,
						unit_price: amount,
					},
				],
				customer: {
					name: company.name || 'Cliente',
					email: email || undefined,
				},
				metadata: {
					kind: 'saas_plan',
					planId: plan.id,
					company_id: companyId,
					company_segment: company.segment,
					validity,
					coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : undefined,
				},
			},
			{ active: true, access_token: token }
		);

		// Persist transaction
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
					'pix',
					amount,
					result.status,
					result.paymentId,
					company.name,
					email || null,
					JSON.stringify({ kind: 'saas_plan', planId: plan.id, validity, segment: company.segment, coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : null }),
					JSON.stringify(result.gatewayResponse || {}),
				]
			);
		} catch (e: any) {
			// If insert fails, still return payment result.
			appLogger.warn('[Billing] failed to insert payment_transactions', e?.message || e);
		}

		// Update company metadata.billing as pending
		const snapshot = resolveBillingSnapshot(company.metadata as any);
		const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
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
				updatedAt: new Date().toISOString(),
			},
		};
		await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });

		return res.json({
			success: true,
			transactionId,
			plan: { id: plan.id, name: plan.name, validity: plan.validity, amount, baseAmount },
			discount,
			payment: {
				provider: result.provider,
				paymentId: result.paymentId,
				status: result.status,
				qrCodeBase64: result.qrCodeBase64,
				pixCopyPaste: result.pixCopyPaste,
				pixExpiresAt: result.pixExpiresAt ? result.pixExpiresAt.toISOString?.() : undefined,
				checkoutUrl: result.checkoutUrl,
			},
		});
	} catch (error: any) {
		appLogger.error('[Billing] checkout error', error);
		return res.status(500).json({ success: false, message: error?.message || 'Erro ao criar cobrança.' });
	}
});
}
