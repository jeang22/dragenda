import type { Router } from 'express';
import { ensureAgendaCompany, SITE_KEY } from './publicAgenda.catalog';
import { prisma } from '../../infra/prisma';
import { getSubscriptionClubFromSiteConfig, getMercadoPagoAccountForCompany, clubSubscribeSchema, createMercadoPagoPreapproval, cancelMercadoPagoPreapproval } from './publicAgenda.club';
import { getCustomerFromRequest } from './publicAgenda.customer';
import { publicAgendaWriteLimiter } from './publicAgenda.http';
import { safeAmountFromCents } from './publicAgenda.format';

export function registerClubRoutes(router: Router) {
// GET /api/public/agenda/:companyId/club
router.get('/agenda/:companyId/club', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const siteRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true, updatedAt: true },
    });

    const { club, plans } = getSubscriptionClubFromSiteConfig(siteRow?.configValue);

    return res.json({ success: true, club: { ...club, plans }, updatedAt: siteRow?.updatedAt ?? null });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/payment-public-key
router.get('/agenda/:companyId/payment-public-key', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const account = await getMercadoPagoAccountForCompany(companyId);
    if (!account?.publicKey) {
      return res.status(404).json({ success: false, message: 'Chave pública não configurada.' });
    }
    return res.json({ success: true, publicKey: account.publicKey });
  } catch (error) {
    next(error);
  }
});
// GET /api/public/agenda/:companyId/club/me
router.get('/agenda/:companyId/club/me', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const siteRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true },
    });
    const { club, subscribers, plans } = getSubscriptionClubFromSiteConfig(siteRow?.configValue);
    const me = subscribers.find((s) => s.customerId === customer.id && s.active !== false) || null;
    const planId = me?.planId || null;
    const plan = planId ? plans.find((p) => p.id === planId) || null : null;

    return res.json({
      success: true,
      enabled: Boolean(club.enabled),
      subscribed: Boolean(me),
      subscribedAt: me?.subscribedAt || null,
      planId,
      plan,
      mpStatus: me?.mpStatus || null,
    });
  } catch (error) {
    next(error);
  }
});
// POST /api/public/agenda/:companyId/club/subscribe
router.post('/agenda/:companyId/club/subscribe', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const siteRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true },
    });

    const { base, club, subscribers, plans } = getSubscriptionClubFromSiteConfig(siteRow?.configValue);
    if (!club.enabled) {
      return res.status(403).json({ success: false, message: 'Clube de assinatura indisponível.' });
    }

    const payload = clubSubscribeSchema.parse(req.body ?? {});
    const requestedPlanId = String(payload.planId || '').trim() || null;
    const plan = requestedPlanId
      ? plans.find((p) => p.id === requestedPlanId) || null
      : plans.find((p) => p.enabled) || plans[0] || null;
    if (!plan || plan.enabled === false) {
      return res.status(400).json({ success: false, message: 'Plano inválido.', code: 'INVALID_PLAN' });
    }

    const already = subscribers.find((s) => s.customerId === customer.id && s.active !== false) || null;
    if (already) {
      return res.status(400).json({ success: false, message: 'Você já possui uma assinatura ativa.' });
    }

    const amount = safeAmountFromCents(plan.priceCents);
    const payerEmail = String(payload.payerEmail || (customer as any)?.emailNorm || (customer as any)?.email || '').trim();
    const cardToken = String(payload.cardToken || '').trim();
    if (amount > 0) {
      if (!payerEmail) {
        return res.status(400).json({ success: false, message: 'Informe seu e-mail para assinar.', code: 'EMAIL_REQUIRED' });
      }
      if (!cardToken) {
        return res.status(400).json({ success: false, message: 'Informe os dados do cartão para assinar.', code: 'CARD_REQUIRED' });
      }
    }

    let mpPreapprovalId: string | null = null;
    let mpStatus: string | null = null;
    if (amount > 0) {
      const account = await getMercadoPagoAccountForCompany(companyId);
      if (!account?.accessToken) {
        return res.status(503).json({ success: false, message: 'Pagamento indisponível no momento.', code: 'MP_NOT_CONFIGURED' });
      }

      const pre = await createMercadoPagoPreapproval({
        companyId,
        accessToken: account.accessToken,
        cardToken,
        payerEmail,
        plan: { id: plan.id, title: plan.title, priceCents: plan.priceCents },
        clubTitle: club.title,
        customerId: customer.id,
      });
      mpPreapprovalId = String((pre as any)?.id || '').trim() || null;
      mpStatus = String((pre as any)?.status || '').trim() || null;
      if (!mpPreapprovalId) {
        return res.status(502).json({ success: false, message: 'Falha ao criar assinatura.', code: 'MP_PREAPPROVAL_FAILED' });
      }
    }

    const nowIso = new Date().toISOString();
    const nextSubscribers = subscribers.filter((s) => s.customerId !== customer.id);
    nextSubscribers.unshift({
      customerId: customer.id,
      planId: plan.id,
      active: true,
      subscribedAt: nowIso,
      cancelledAt: null,
      name: String((customer as any)?.name || '').trim() || null,
      phone: String((customer as any)?.phoneNorm || (customer as any)?.phone || '').trim() || null,
      email: String((customer as any)?.emailNorm || (customer as any)?.email || '').trim() || null,
      mpPreapprovalId,
      mpStatus,
    });

    const nextConfig = {
      ...(base as any),
      subscriptionClub: {
        ...((base as any)?.subscriptionClub || {}),
        enabled: true,
        subscribers: nextSubscribers,
      },
    };

    await prisma.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      create: { companyId, settingKey: SITE_KEY, configValue: nextConfig as any },
      update: { configValue: nextConfig as any },
      select: { companyId: true },
    });

    return res.json({ success: true, mpPreapprovalId, mpStatus, planId: plan.id });
  } catch (error) {
    next(error);
  }
});
// DELETE /api/public/agenda/:companyId/club/subscribe
router.delete('/agenda/:companyId/club/subscribe', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const siteRow = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true },
    });

    const { base, subscribers } = getSubscriptionClubFromSiteConfig(siteRow?.configValue);

    const me = subscribers.find((s) => s.customerId === customer.id && s.active !== false) || null;
    const mpPreapprovalId = String(me?.mpPreapprovalId || '').trim() || null;
    if (mpPreapprovalId) {
      const account = await getMercadoPagoAccountForCompany(companyId);
      if (account?.accessToken) {
        try {
          await cancelMercadoPagoPreapproval({ accessToken: account.accessToken, preapprovalId: mpPreapprovalId });
        } catch (_err) {
          // best-effort
        }
      }
    }

    const nowIso = new Date().toISOString();
    const nextSubscribers = subscribers.map((s) =>
      s.customerId === customer.id
        ? { ...s, active: false, cancelledAt: s.cancelledAt || nowIso }
        : s
    );

    const nextConfig = {
      ...(base as any),
      subscriptionClub: {
        ...((base as any)?.subscriptionClub || {}),
        subscribers: nextSubscribers,
      },
    };

    await prisma.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      create: { companyId, settingKey: SITE_KEY, configValue: nextConfig as any },
      update: { configValue: nextConfig as any },
      select: { companyId: true },
    });

    return res.json({ success: true });
  } catch (error) {
    next(error);
  }
});
}
