import { Router } from 'express';

import { prisma } from '../../infra/prisma';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';

const router = Router();

const SITE_KEY = 'agenda_site';

type ClubPlan = {
  id: string;
  enabled: boolean;
  title: string | null;
  priceCents: number | null;
};

type ClubSubscriber = {
  customerId: string;
  planId: string | null;
  active: boolean;
  subscribedAt: string | null;
  cancelledAt: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  mpPreapprovalId: string | null;
  mpStatus: string | null;
};

function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
}

async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  if (!isAgendaOrAvaliacaoSegment(company.segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}

function asObject(raw: unknown): Record<string, any> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as any) : {};
}

function normalizePriceCents(raw: any): number | null {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
}

function normalizePlans(raw: unknown): ClubPlan[] {
  const club = asObject(raw);
  const plansRaw = Array.isArray(club?.plans) ? (club.plans as any[]) : [];
  return plansRaw
    .map((p) => {
      const id = String(p?.id || '').trim();
      if (!id) return null;
      return {
        id,
        enabled: p?.enabled === undefined ? true : Boolean(p.enabled),
        title: String(p?.title || p?.nome || '').trim() || null,
        priceCents: normalizePriceCents(p?.priceCents ?? p?.price_centavos ?? p?.price),
      } satisfies ClubPlan;
    })
    .filter(Boolean) as ClubPlan[];
}

function normalizeSubscribers(raw: unknown): ClubSubscriber[] {
  const club = asObject(raw);
  const subsRaw = Array.isArray(club?.subscribers) ? (club.subscribers as any[]) : [];
  return subsRaw
    .map((s) => {
      const customerId = String(s?.customerId || s?.customer_id || '').trim();
      if (!customerId) return null;
      return {
        customerId,
        planId: String(s?.planId || s?.plan_id || '').trim() || null,
        active: s?.active === undefined ? true : Boolean(s.active),
        subscribedAt: String(s?.subscribedAt || s?.subscribed_at || '').trim() || null,
        cancelledAt: String(s?.cancelledAt || s?.canceledAt || '').trim() || null,
        name: String(s?.name || '').trim() || null,
        phone: String(s?.phone || '').trim() || null,
        email: String(s?.email || '').trim() || null,
        mpPreapprovalId: String(s?.mpPreapprovalId || s?.mp_preapproval_id || '').trim() || null,
        mpStatus: String(s?.mpStatus || s?.mp_status || '').trim() || null,
      } satisfies ClubSubscriber;
    })
    .filter(Boolean) as ClubSubscriber[];
}

function extractCpf(detailsRaw: unknown): string | null {
  const details = asObject(detailsRaw);
  const cpf =
    String(details?.cpf || details?.CPF || details?.document || details?.docNumber || details?.doc_number || details?.cpfCnpj || details?.cpf_cnpj || '')
      .trim() || null;
  return cpf;
}

function computePaymentStatus(params: {
  subscriber: ClubSubscriber;
  plan: ClubPlan | null;
}): 'paid' | 'late' | 'inactive' {
  const { subscriber, plan } = params;

  if (subscriber.active === false) return 'inactive';

  const planPriceCents = plan?.priceCents ?? null;
  if (planPriceCents !== null && planPriceCents <= 0) return 'paid';

  // Assinaturas com cobrança: usamos mpStatus como proxy.
  const mpStatus = String(subscriber.mpStatus || '').trim().toLowerCase();
  if (mpStatus === 'authorized' || mpStatus === 'active') return 'paid';

  // pending/paused/empty: tratamos como atrasado/pendente até confirmação.
  return 'late';
}

router.use(authenticateToken);

// GET /api/agenda/club/members
router.get('/club/members', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: SITE_KEY } },
      select: { configValue: true },
    });

    const config = asObject(row?.configValue);
    const club = asObject(config?.subscriptionClub);
    const plans = normalizePlans(club);
    const subscribers = normalizeSubscribers(club);

    const uniqueCustomerIds = Array.from(new Set(subscribers.map((s) => s.customerId)));

    const customers = uniqueCustomerIds.length
      ? await prisma.customer.findMany({
          where: { companyId, id: { in: uniqueCustomerIds } },
          select: { id: true, name: true, phone: true, phoneNorm: true, details: true, active: true },
        })
      : [];

    const customerById = new Map(customers.map((c) => [c.id, c] as const));

    const members = subscribers
      .map((s) => {
        const customer = customerById.get(s.customerId) || null;
        const cpf = extractCpf(customer?.details);

        const plan = s.planId ? plans.find((p) => p.id === s.planId) || null : null;
        const paymentStatus = computePaymentStatus({ subscriber: s, plan });

        const name = String(customer?.name || s.name || s.customerId).trim();
        const phone = String(customer?.phone || s.phone || '').trim() || null;

        return {
          customerId: s.customerId,
          name,
          cpf,
          whatsapp: phone,
          planId: s.planId,
          planTitle: plan?.title || null,
          subscribedAt: s.subscribedAt,
          cancelledAt: s.cancelledAt,
          active: s.active,
          mpStatus: s.mpStatus,
          paymentStatus,
        };
      })
      .sort((a, b) => {
        const pa = a.paymentStatus === 'paid' ? 0 : a.paymentStatus === 'late' ? 1 : 2;
        const pb = b.paymentStatus === 'paid' ? 0 : b.paymentStatus === 'late' ? 1 : 2;
        if (pa !== pb) return pa - pb;
        return String(a.name).localeCompare(String(b.name));
      });

    return res.json({ success: true, members });
  } catch (error) {
    next(error);
  }
});

export default router;
