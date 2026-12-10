import type { Router } from 'express';
import { getGlobalMercadoPagoPublicKey, parseJsonSafe } from './billing.routes.getGlobalMercadoPagoAccessToken';
import { type AuthenticatedRequest } from '../middlewares/auth';
import { prisma } from '../infra/prisma';
import { resolveBillingSnapshot } from './billing.routes.billingActivateCompanyFromApprovedPayment';
import { addDays, diffDays, extractPixInfoFromGatewayResponse } from './billing.routes.shared';
import { getDbPool } from '../database';
import { appLogger } from '../infra/logger';
import { planSegmentsFor } from '../utils/segment';

export function registerMpRoutes(router: Router) {
/**
 * GET /api/billing/mp/public-key
 * Public key para tokenização de cartão no frontend.
 */
router.get('/mp/public-key', async (_req, res) => {
	const pk = await getGlobalMercadoPagoPublicKey();
	return res.json({ success: true, publicKey: pk });
});
/**
 * GET /api/billing/status
 */
router.get('/status', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const company = await prisma.company.findUnique({
			where: { id: companyId },
			select: { id: true, name: true, segment: true, saasPlanId: true, metadata: true },
		});
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const snapshot = resolveBillingSnapshot(company.metadata as any);
		const subscription = (company.metadata as any)?.billing?.subscription || null;

		const now = new Date();
		const trialOk = snapshot.trialEndsAt ? new Date(snapshot.trialEndsAt) > now : false;
		// Grace period: 3 dias após o vencimento ainda libera.
		const activeOk = snapshot.activeUntil ? addDays(new Date(snapshot.activeUntil), 3) > now : false;

		const activeUntilDate = snapshot.activeUntil ? new Date(snapshot.activeUntil) : null;
		const trialEndsAtDate = snapshot.trialEndsAt ? new Date(snapshot.trialEndsAt) : null;

		const daysToExpire = activeUntilDate ? diffDays(now, activeUntilDate) : null;
		const daysToTrialEnd = trialEndsAtDate ? diffDays(now, trialEndsAtDate) : null;
		const overdueDays = activeUntilDate && activeUntilDate < now ? diffDays(activeUntilDate, now) : 0;
		const willLockAt = activeUntilDate ? addDays(activeUntilDate, 3).toISOString() : null;

		const plan = company.saasPlanId
			? await prisma.plan.findUnique({ where: { id: company.saasPlanId }, select: { id: true, name: true, validity: true, monthlyPrice: true, annualPrice: true, validityPrice: true } })
			: null;

		// Find latest SaaS payment transaction (if any)
		const pool = getDbPool();
		let lastTx: any = null;
		let pendingTx: any = null;
		try {
			const r = await pool.query(
				`SELECT provider, status, payment_id, transaction_id, amount, created_at
				 FROM payment_transactions
				 WHERE company_id = $1 AND (metadata->>'kind') = 'saas_plan'
				 ORDER BY created_at DESC
				 LIMIT 1`,
				[companyId]
			);
			lastTx = r.rows[0] || null;

			const p = await pool.query(
				`SELECT provider, status, payment_id, transaction_id, amount, created_at, raw_response
				 FROM payment_transactions
				 WHERE company_id = $1 AND (metadata->>'kind') = 'saas_plan' AND status IN ('pending','processing')
				 ORDER BY created_at DESC
				 LIMIT 1`,
				[companyId]
			);
			pendingTx = p.rows[0] || null;
		} catch {
			lastTx = null;
			pendingTx = null;
		}

		let pendingPayment: any = null;
		if (pendingTx?.raw_response) {
			const parsed = parseJsonSafe<any>(pendingTx.raw_response, {});
			const pix = extractPixInfoFromGatewayResponse(parsed);
			pendingPayment = {
				provider: pendingTx.provider,
				status: pendingTx.status,
				paymentId: pendingTx.payment_id,
				transactionId: pendingTx.transaction_id,
				amount: pendingTx.amount,
				...pix,
			};
		}

		return res.json({
			success: true,
			company: { id: company.id, name: company.name, segment: company.segment },
			plan,
			billing: {
				...snapshot,
				trialOk,
				activeOk,
				accessOk: trialOk || activeOk,
				daysToExpire,
				daysToTrialEnd,
				overdueDays,
				willLockAt,
			},
			lastTransaction: lastTx,
			pendingPayment,
			subscription,
			coupon: (company.metadata as any)?.billing?.coupon || null,
		});
	} catch (error: any) {
		appLogger.error('[Billing] status error', error);
		return res.status(500).json({ success: false, message: error?.message || 'Erro ao buscar billing.' });
	}
});
/**
 * GET /api/billing/plans
 * Lista planos do segmento da empresa.
 */
router.get('/plans', async (req: AuthenticatedRequest, res) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Não autenticado.' });

		const company = await prisma.company.findUnique({ where: { id: companyId }, select: { segment: true } });
		if (!company) return res.status(404).json({ success: false, message: 'Empresa não encontrada.' });

		const plans = await prisma.plan.findMany({
			where: { segment: { in: planSegmentsFor(company.segment) }, active: true, visible: true },
			orderBy: [{ monthlyPrice: 'asc' }, { createdAt: 'desc' }],
		});
		return res.json({ success: true, segment: company.segment, plans });
	} catch (error: any) {
		appLogger.error('[Billing] plans error', error);
		return res.status(500).json({ success: false, message: error?.message || 'Erro ao listar planos.' });
	}
});
}
