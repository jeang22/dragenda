import { Router } from 'express';
import { getDbPool } from '../database';
import { prisma } from '../infra/prisma';
import publicMediaRouter from '../modules/public-media/publicMedia.routes';
import publicAgendaRouter from '../modules/public-agenda/publicAgenda.routes';
import publicAgendaQueueRouter from '../modules/agenda-queue/agendaQueue.public.routes';
import { publicTotemAuthRouter } from '../modules/public-totem-auth/publicTotemAuth.routes';
import { planSegmentsFor } from '../utils/segment';
import { publicCompanyInfoRoutes } from '../modules/company-info/company-info.routes';
import { normalizeCompanyId } from '../utils/companyId';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { createManagedRateLimit } from '../infra/rateLimit';
import { appLogger } from '../infra/logger';

const publicRouter = Router();

// Mídias públicas (logos/anexos servidos via proxy do R2)
publicRouter.use('/media', publicMediaRouter);
publicRouter.use('/company-info', publicCompanyInfoRoutes);

// Totens (ativação/bind/sessão/bootstrap/check-in/reservas/avaliações do totem)
publicRouter.use('/totems', publicTotemAuthRouter);

// Site público de agendamento, clientes, avaliações e pagamentos de reservas
publicRouter.use('/', publicAgendaRouter);
publicRouter.use('/', publicAgendaQueueRouter); // Fila por ordem de chegada

const publicLookupLimiter = createManagedRateLimit({
	scope: 'public_lookup',
	windowMs: 10 * 60 * 1000,
	max: 120,
	message: { success: false, message: 'Muitas consultas. Aguarde alguns minutos e tente novamente.' },
});

const publicWriteLimiter = createManagedRateLimit({
	scope: 'public_write',
	windowMs: 15 * 60 * 1000,
	max: 30,
	message: { success: false, message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

const MODULE_LOGIN_BRANDING_TTL_MS = 1000 * 60; // 60s
let moduleLoginBrandingCache: { expiresAt: number; branding: Record<string, unknown> } | null = null;

const parseJsonSafe = <T>(val: unknown, fallback: T): T => {
	if (val === null || val === undefined) return fallback;
	if (typeof val === 'object') return val as T;
	if (typeof val === 'string') {
		try {
			return JSON.parse(val) as T;
		} catch (_) {
			return fallback;
		}
	}
	return fallback;
};

publicRouter.get('/module-login', async (_req, res) => {
	try {
		if (moduleLoginBrandingCache && moduleLoginBrandingCache.expiresAt > Date.now()) {
			return res.json({ success: true, branding: moduleLoginBrandingCache.branding });
		}

		const pool = getDbPool();
		const result = await pool.query("SELECT value FROM global_config WHERE key = 'module_login_branding'");
		const branding = result.rows.length > 0 ? parseJsonSafe(result.rows[0].value, {}) : {};
		moduleLoginBrandingCache = { expiresAt: Date.now() + MODULE_LOGIN_BRANDING_TTL_MS, branding };
		return res.json({ success: true, branding });
	} catch (error: any) {
		// UX: o branding do login é opcional. Em ambientes onde a tabela/key ainda não existe,
		// não devemos quebrar o fluxo de login com 500.
		const cached = moduleLoginBrandingCache?.branding;
		const message = String(error?.message || error || 'unknown_error');
		appLogger.error('[Public] Erro ao buscar branding de login (fallback):', message);
		return res.json({ success: true, branding: cached || {} });
	}
});

// O produto escolhido no cadastro define o perfil da empresa (Company.segment).
const PUBLIC_PRODUCTS: Record<
	string,
	{
		product: string;
		companySegment: string;
		loginModule: string;
		loginPath: string;
	}
> = {
	agenda: { product: 'agenda', companySegment: 'agenda', loginModule: 'agenda', loginPath: '/login' },
	barber: { product: 'barber', companySegment: 'barbearia', loginModule: 'agenda', loginPath: '/login' },
	barbearia: { product: 'barber', companySegment: 'barbearia', loginModule: 'agenda', loginPath: '/login' },
	tatuagem: { product: 'tatuagem', companySegment: 'tatuagem', loginModule: 'agenda', loginPath: '/login' },
	studio: { product: 'studio', companySegment: 'studio', loginModule: 'agenda', loginPath: '/login' },
};

function normalizePublicProduct(raw: unknown) {
	const key = String(raw || '').trim().toLowerCase();
	if (!key) return null;
	return PUBLIC_PRODUCTS[key] || null;
}

function isValidEmail(value: unknown) {
	const email = String(value || '').trim();
	if (!email) return false;
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeReferralCode(value: unknown) {
	const raw = String(value || '').trim();
	if (!raw) return { ok: true as const, value: null as string | null };
	if (raw.length < 2) return { ok: false as const, message: 'Código de indicação inválido.' };
	if (raw.length > 64) return { ok: false as const, message: 'Código de indicação inválido.' };
	if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(raw)) {
		return { ok: false as const, message: 'Código de indicação inválido.' };
	}
	return { ok: true as const, value: raw };
}

async function pickAvailableCompanyId(base: string) {
	const existsBase = await prisma.company.findUnique({ where: { id: base }, select: { id: true } });
	if (!existsBase) return base;

	for (let i = 2; i <= 99; i += 1) {
		const suffix = `-${i}`;
		const trimmedBase = base.length + suffix.length <= 64 ? base : base.slice(0, Math.max(1, 64 - suffix.length));
		const candidate = `${trimmedBase}${suffix}`;
		const exists = await prisma.company.findUnique({ where: { id: candidate }, select: { id: true } });
		if (!exists) return candidate;
	}

	return null;
}

publicRouter.get('/plans', publicLookupLimiter, async (req, res) => {
	try {
		const product = normalizePublicProduct((req.query || {}).product);
		if (!product) {
			return res.status(400).json({ success: false, message: 'Produto inválido.' });
		}

		const plans = await prisma.plan.findMany({
			where: {
				segment: { in: planSegmentsFor(product.companySegment) },
				active: true,
				visible: true,
			},
			orderBy: [{ monthlyPrice: 'asc' }, { createdAt: 'desc' }],
		});

		return res.json({ success: true, product: product.product, segment: product.companySegment, plans });
	} catch (error: any) {
		appLogger.error('[Public] Erro ao listar planos:', error);
		return res.status(500).json({ success: false, message: error.message || 'Erro ao listar planos.' });
	}
});

publicRouter.get('/company-id/availability', publicLookupLimiter, async (req, res) => {
	try {
		const raw = (req.query || {}).companyId ?? (req.query || {}).value;
		const normalized = normalizeCompanyId(raw);
		if (!normalized.ok) {
			return res.status(400).json({ success: false, available: false, message: normalized.message });
		}

		const exists = await prisma.company.findUnique({ where: { id: normalized.value }, select: { id: true } });
		return res.json({ success: true, companyId: normalized.value, available: !exists });
	} catch (error: any) {
		appLogger.error('[Public] Erro ao validar companyId:', error);
		return res.status(500).json({ success: false, available: false, message: 'Erro ao validar ID da empresa.' });
	}
});

publicRouter.post('/signup', publicWriteLimiter, async (req, res) => {
	try {
		const { product: rawProduct, companyName, companyId: rawCompanyId, document, email, password, planId, referralCode } =
			req.body || {};
		const product = normalizePublicProduct(rawProduct);
		if (!product) {
			return res.status(400).json({ success: false, message: 'Produto inválido.' });
		}

		const normalizedCompanyName = String(companyName || '').trim();
		const normalizedDocument = String(document || '').trim();
		const normalizedEmail = String(email || '').trim().toLowerCase();
		const normalizedPassword = String(password || '');

		if (!normalizedCompanyName || normalizedCompanyName.length < 2) {
			return res.status(400).json({ success: false, message: 'Nome da empresa é obrigatório.' });
		}
		if (!normalizedDocument || normalizedDocument.length < 8) {
			return res.status(400).json({ success: false, message: 'CPF ou CNPJ é obrigatório.' });
		}
		if (!isValidEmail(normalizedEmail)) {
			return res.status(400).json({ success: false, message: 'Email inválido.' });
		}
		if (!normalizedPassword || normalizedPassword.length < 6) {
			return res.status(400).json({ success: false, message: 'Senha deve ter no mínimo 6 caracteres.' });
		}
		let resolvedCompanyId: string;
		if (rawCompanyId !== null && rawCompanyId !== undefined && String(rawCompanyId).trim() !== '') {
			const normalized = normalizeCompanyId(rawCompanyId);
			if (!normalized.ok) {
				return res.status(400).json({ success: false, message: normalized.message });
			}
			const exists = await prisma.company.findUnique({ where: { id: normalized.value }, select: { id: true } });
			if (exists) {
				return res.status(409).json({ success: false, message: 'Este ID da empresa já existe. Escolha outro.' });
			}
			resolvedCompanyId = normalized.value;
		} else {
			const base = normalizeCompanyId(normalizedCompanyName);
			if (!base.ok) {
				return res.status(400).json({ success: false, message: base.message });
			}
			const candidate = await pickAvailableCompanyId(base.value);
			if (!candidate) {
				return res
					.status(409)
					.json({ success: false, message: 'Não foi possível gerar um ID único para a empresa. Edite e tente novamente.' });
			}
			resolvedCompanyId = candidate;
		}

		const referral = normalizeReferralCode(referralCode);
		if (!referral.ok) {
			return res.status(400).json({ success: false, message: referral.message });
		}

		const candidatePlanId = String(planId || '').trim() || null;
		const availablePlans = await prisma.plan.findMany({
			where: {
				segment: { in: planSegmentsFor(product.companySegment) },
				active: true,
				visible: true,
			},
			orderBy: [{ monthlyPrice: 'asc' }, { createdAt: 'desc' }],
		});

		const pickTrialPlan = () =>
			availablePlans.find((p) => {
				const m = p.modules as any;
				const days = Number(m?.trial?.days ?? m?.trialDays ?? NaN);
				if (Number.isFinite(days) && days > 0) return true;
				const name = String(p.name || '').toLowerCase();
				return name.includes('teste') && name.includes('gr');
			}) || null;

		const selectedPlan = candidatePlanId
			? availablePlans.find((p) => p.id === candidatePlanId) || null
			: pickTrialPlan() || availablePlans[0] || null;

		if (!selectedPlan) {
			return res.status(409).json({ success: false, message: 'Nenhum plano disponível para este produto.' });
		}

		const hashedPassword = await bcrypt.hash(normalizedPassword, 10);
		const companyId = resolvedCompanyId || randomUUID();

		const trialDaysRaw = (selectedPlan.modules as any)?.trial?.days ?? (selectedPlan.modules as any)?.trialDays;
		const trialDays = Number(trialDaysRaw);
		const trialEndsAt = Number.isFinite(trialDays) && trialDays > 0
			? new Date(Date.now() + Math.floor(trialDays) * 24 * 60 * 60 * 1000).toISOString()
			: null;

		await prisma.$transaction(async (tx) => {
			await tx.company.create({
				data: {
					id: companyId,
					name: normalizedCompanyName,
					document: normalizedDocument,
					segment: product.companySegment,
					active: true,
					saasPlanId: selectedPlan.id,
					metadata: {
						public_signup: {
							product: product.product,
							segment: product.companySegment,
							createdAt: new Date().toISOString(),
							planId: selectedPlan.id,
							trialEndsAt,
							referralCode: referral.value,
						},
						billing: {
							status: trialEndsAt ? 'trial' : 'pending',
							trialEndsAt,
							activeUntil: null,
							pendingPlanId: null,
							pendingTransactionId: null,
							updatedAt: new Date().toISOString(),
						},
						referral: referral.value
							? {
								code: referral.value,
								source: 'public_signup',
								createdAt: new Date().toISOString(),
								status: 'pending',
							}
							: undefined,
					},
				},
			});

			await tx.user.create({
				data: {
					email: normalizedEmail,
					passwordHash: hashedPassword,
					role: 'company_admin',
					module: product.loginModule,
					companyId: companyId,
					active: true,
				},
			});
		});

		return res.status(201).json({
			success: true,
			companyId,
			planId: selectedPlan.id,
			loginPath: product.loginPath,
			trialEndsAt,
		});
	} catch (error: any) {
		appLogger.error('[Public] Erro ao criar conta:', error);
		const statusCode = Number((error as any)?.statusCode || (error as any)?.status || 0);
		if (statusCode === 409) {
			return res.status(409).json({ success: false, message: String(error?.message || 'Conflito ao criar conta.') });
		}
		const code = String((error as any)?.code || '');
		if (code === 'P2002') {
			const target = (error as any)?.meta?.target;
			const targetStr = Array.isArray(target) ? target.join(',') : String(target || '');
			if (targetStr.includes('email')) {
				return res.status(409).json({ success: false, message: 'Email já cadastrado.' });
			}
			if (targetStr.toLowerCase().includes('company') || targetStr.toLowerCase().includes('id')) {
				return res.status(409).json({ success: false, message: 'Este ID da empresa já existe. Escolha outro.' });
			}
			return res.status(409).json({ success: false, message: 'Registro já existe.' });
		}
		const message = String(error?.message || 'Erro ao criar conta.');
		if (message.toLowerCase().includes('unique') || message.toLowerCase().includes('duplic')) {
			return res.status(409).json({ success: false, message: 'Conflito ao criar conta. Verifique email e ID da empresa.' });
		}
		return res.status(500).json({ success: false, message });
	}
});

export default publicRouter;
