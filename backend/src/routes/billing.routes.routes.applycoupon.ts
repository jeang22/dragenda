import type { Router } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth';
import { normalizeCouponCode } from './billing.routes.shared';
import { prisma } from '../infra/prisma';
import { couponAppliesToSegment, planSegmentsFor } from '../utils/segment';
import { resolveBillingSnapshot, computeActiveUntil } from './billing.routes.billingActivateCompanyFromApprovedPayment';
import { randomUUID } from 'crypto';
import { appLogger } from '../infra/logger';

export function registerApplycouponRoutes(router: Router) {
/**
 * POST /api/billing/apply-coupon
 * Aplica/reserva um cupom (criado no SuperAdmin) para o plano selecionado.
 * - percent=100: ativa imediatamente por 1 ciclo (sem pagamento)
 * - percent<100: reserva e aplica no próximo checkout (PIX/cartão/assinatura)
 */
router.post('/apply-coupon', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const { code, planId } = req.body || {};
		const normalizedCode = normalizeCouponCode(code);
		const normalizedPlanId = String(planId || '').trim();
		if (!normalizedCode) return res.status(400).json({ success: false, message: 'Código do cupom é obrigatório.' });
		if (!normalizedPlanId) return res.status(400).json({ success: false, message: 'planId é obrigatório.' });

		const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, metadata: true } });
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const plan = await prisma.plan.findFirst({ where: { id: normalizedPlanId, segment: { in: planSegmentsFor(company.segment) }, active: true, visible: true } });
		if (!plan) return res.status(404).json({ success: false, message: 'Plano não encontrado para este segmento.' });

		const coupon = await prisma.saasCoupon.findUnique({ where: { code: normalizedCode } });
		if (!coupon || !coupon.active) return res.status(404).json({ success: false, message: 'Cupom inválido ou inativo.' });

		const now = new Date();
		if (coupon.startsAt && coupon.startsAt > now) return res.status(409).json({ success: false, message: 'Cupom ainda não está ativo.' });
		if (coupon.endsAt && coupon.endsAt < now) return res.status(409).json({ success: false, message: 'Cupom expirado.' });

		const pct = Math.floor(Number(coupon.percent));
		if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
			return res.status(409).json({ success: false, message: 'Cupom mal configurado (percentual inválido).' });
		}

		const planValidity = String(plan.validity || 'MONTHLY').toUpperCase();
		// Requisito: cupom só para 1 mês ou 1 ano.
		if (planValidity !== 'MONTHLY' && planValidity !== 'ANNUAL') {
			return res.status(409).json({ success: false, message: 'Cupom disponível apenas para planos Mensal ou Anual.' });
		}

		if (coupon.appliesTo && String(coupon.appliesTo).toUpperCase() !== planValidity) {
			return res.status(409).json({ success: false, message: `Cupom não se aplica a este plano (${planValidity}).` });
		}

		if (!couponAppliesToSegment(coupon.segment, company.segment)) {
			return res.status(409).json({ success: false, message: 'Cupom não vale para este tipo de negócio.' });
		}

		if (coupon.maxRedemptions != null) {
			const used = await prisma.saasCouponRedemption.count({
				where: { couponId: coupon.id, status: { in: ['reserved', 'consumed'] } },
			});
			if (used >= Number(coupon.maxRedemptions)) {
				return res.status(409).json({ success: false, message: 'Cupom esgotado (limite de usos atingido).' });
			}
		}

		const existing = await prisma.saasCouponRedemption.findFirst({ where: { couponId: coupon.id, companyId } });
		if (existing && existing.status === 'consumed') {
			return res.status(409).json({ success: false, message: 'Este cupom já foi usado por esta empresa.' });
		}

		// Cancela qualquer cupom reservado anterior (1 por vez)
		await prisma.saasCouponRedemption.updateMany({
			where: { companyId, status: 'reserved', couponId: { not: coupon.id } },
			data: { status: 'cancelled' },
		});

		const redemption = existing
			? await prisma.saasCouponRedemption.update({ where: { id: existing.id }, data: { status: 'reserved', consumedAt: null, consumedTransactionId: null } })
			: await prisma.saasCouponRedemption.create({ data: { couponId: coupon.id, companyId, status: 'reserved' } });

		const meta: any = company.metadata && typeof company.metadata === 'object' ? (company.metadata as any) : {};
		const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
		const snapshot = resolveBillingSnapshot(meta);

		const baseFrom = (() => {
			const nowDate = new Date();
			const activeUntil = snapshot.activeUntil ? new Date(snapshot.activeUntil) : null;
			if (activeUntil && activeUntil > nowDate) return activeUntil;
			const trialEndsAt = snapshot.trialEndsAt ? new Date(snapshot.trialEndsAt) : null;
			if (trialEndsAt && trialEndsAt > nowDate) return trialEndsAt;
			return nowDate;
		})();

		if (pct === 100) {
			const nextActiveUntil = computeActiveUntil(planValidity, baseFrom);
			await prisma.saasCouponRedemption.update({
				where: { id: redemption.id },
				data: { status: 'consumed', consumedAt: new Date(), consumedTransactionId: `coupon:${coupon.code}:${randomUUID()}` },
			});

			const nextMeta = {
				...meta,
				billing: {
					...billing,
					status: 'active',
					trialEndsAt: snapshot.trialEndsAt || null,
					activeUntil: nextActiveUntil.toISOString(),
					pendingPlanId: null,
					pendingTransactionId: null,
					coupon: null,
					lastPayment: {
						provider: 'coupon',
						code: coupon.code,
						percent: 100,
						approvedAt: new Date().toISOString(),
						planId: plan.id,
					},
					updatedAt: new Date().toISOString(),
				},
			};
			await prisma.company.update({ where: { id: companyId }, data: { saasPlanId: plan.id, metadata: nextMeta as any } });
			return res.json({ success: true, applied: true, activated: true, activeUntil: nextActiveUntil.toISOString() });
		}

		const nextMeta = {
			...meta,
			billing: {
				...billing,
				coupon: {
					couponId: coupon.id,
					code: coupon.code,
					percent: pct,
					appliesTo: coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : planValidity,
					reservedAt: new Date().toISOString(),
				},
				updatedAt: new Date().toISOString(),
			},
		};
		await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });

		return res.json({ success: true, applied: true, activated: false, coupon: { code: coupon.code, percent: pct, appliesTo: coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : planValidity } });
	} catch (error: any) {
		appLogger.error('[Billing] apply-coupon error', error);
		return res.status(500).json({ success: false, message: error?.message || 'Erro ao aplicar cupom.' });
	}
});
}
