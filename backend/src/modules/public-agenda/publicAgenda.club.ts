import { z } from 'zod';
import { prisma } from '../../infra/prisma';
import axios from 'axios';
import { randomUUID } from 'crypto';
import { safeAmountFromCents } from './publicAgenda.format';

export function getSubscriptionClubFromSiteConfig(raw: unknown) {
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as any) : {};
  const clubRaw = base?.subscriptionClub && typeof base.subscriptionClub === 'object' && !Array.isArray(base.subscriptionClub)
    ? (base.subscriptionClub as any)
    : {};

  const normalizeBenefits = (benefitsRaw: any) => {
    if (Array.isArray(benefitsRaw)) return benefitsRaw.map((x: any) => String(x || '').trim()).filter(Boolean);
    if (typeof benefitsRaw === 'string') {
      return String(benefitsRaw)
        .split(/\r?\n/)
        .map((x) => String(x || '').trim())
        .filter(Boolean);
    }
    return [] as string[];
  };

  const normalizePriceCents = (rawValue: any) => {
    const num = Number(rawValue);
    return Number.isFinite(num) ? Math.max(0, Math.round(num)) : null;
  };

  const legacyBenefits = normalizeBenefits(clubRaw?.benefits);
  const legacyPriceCents = normalizePriceCents(clubRaw?.priceCents ?? clubRaw?.price_centavos ?? clubRaw?.price);

  const plansRaw = Array.isArray(clubRaw?.plans) ? (clubRaw.plans as any[]) : [];
  const plans = plansRaw
    .map((p) => {
      const id = String(p?.id || '').trim();
      if (!id) return null;
      const benefits = normalizeBenefits(p?.benefits);
      const priceCents = normalizePriceCents(p?.priceCents ?? p?.price_centavos ?? p?.price);
      return {
        id,
        enabled: p?.enabled === undefined ? true : Boolean(p?.enabled),
        title: String(p?.title || p?.nome || '').trim() || null,
        description: String(p?.description || p?.descricao || '').trim() || null,
        benefits,
        priceCents,
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    enabled: boolean;
    title: string | null;
    description: string | null;
    benefits: string[];
    priceCents: number | null;
  }>;

  const normalizedPlans = plans.length
    ? plans
    : [
        {
          id: 'default',
          enabled: true,
          title: String(clubRaw?.title || clubRaw?.nome || '').trim() || null,
          description: String(clubRaw?.description || clubRaw?.descricao || '').trim() || null,
          benefits: legacyBenefits,
          priceCents: legacyPriceCents,
        },
      ];

  const subscribersRaw = Array.isArray(clubRaw?.subscribers) ? (clubRaw.subscribers as any[]) : [];
  const subscribers = subscribersRaw
    .map((s) => {
      const customerId = String(s?.customerId || s?.customer_id || '').trim();
      if (!customerId) return null;
      return {
        customerId,
        planId: String(s?.planId || s?.plan_id || '').trim() || null,
        active: s?.active === undefined ? true : Boolean(s?.active),
        subscribedAt: String(s?.subscribedAt || s?.subscribed_at || '').trim() || null,
        cancelledAt: String(s?.cancelledAt || s?.canceledAt || '').trim() || null,
        name: String(s?.name || '').trim() || null,
        phone: String(s?.phone || '').trim() || null,
        email: String(s?.email || '').trim() || null,
        mpPreapprovalId: String(s?.mpPreapprovalId || s?.mp_preapproval_id || '').trim() || null,
        mpStatus: String(s?.mpStatus || s?.mp_status || '').trim() || null,
      };
    })
    .filter(Boolean) as Array<{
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
  }>;

  const publicClub = {
    enabled: Boolean(clubRaw?.enabled),
    title: String(clubRaw?.title || clubRaw?.nome || '').trim() || null,
    description: String(clubRaw?.description || clubRaw?.descricao || '').trim() || null,
    benefits: legacyBenefits,
    priceCents: legacyPriceCents,
    plans: normalizedPlans,
  };

  const nextBase = {
    ...base,
    subscriptionClub: {
      ...clubRaw,
      enabled: Boolean(clubRaw?.enabled),
      title: publicClub.title,
      description: publicClub.description,
      benefits: legacyBenefits,
      priceCents: legacyPriceCents,
      plans: normalizedPlans,
      subscribers,
    },
  };

  return { base: nextBase, club: publicClub, subscribers, plans: normalizedPlans };
}
export const clubSubscribeSchema = z
  .object({
    planId: z.string().trim().min(1).max(64).optional(),
    cardToken: z.string().trim().min(8).optional(),
    payerEmail: z.string().trim().email().optional(),
  })
  .partial();
export async function getMercadoPagoAccountForCompany(companyId: string) {
  return prisma.mercadoPagoAccount.findFirst({
    where: { companyId, active: true },
    select: { accessToken: true, publicKey: true, collectorId: true },
  });
}
export async function createMercadoPagoPreapproval(params: {
  companyId: string;
  accessToken: string;
  cardToken: string;
  payerEmail: string;
  plan: { id: string; title: string | null; priceCents: number | null };
  clubTitle: string | null;
  customerId: string;
}) {
  const amount = safeAmountFromCents(params.plan.priceCents);
  const reason = String(params.plan.title || params.clubTitle || 'Assinatura').trim() || 'Assinatura';
  const nowIso = new Date().toISOString();

  const payload: any = {
    reason,
    external_reference: `agenda_club:${params.companyId}:${params.customerId}:${params.plan.id}`,
    payer_email: params.payerEmail,
    card_token_id: params.cardToken,
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: amount,
      currency_id: 'BRL',
      start_date: nowIso,
    },
    status: 'authorized',
    notification_url: `${process.env.MP_URL}/api/mp/webhook/${params.companyId}`,
    metadata: {
      kind: 'agenda_club_subscription',
      company_id: params.companyId,
      customer_id: params.customerId,
      plan_id: params.plan.id,
    },
  };

  const resp = await axios.post('https://api.mercadopago.com/preapproval', payload, {
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': randomUUID(),
    },
    timeout: 15000,
  });

  return resp.data as { id: string; status?: string };
}
export async function cancelMercadoPagoPreapproval(params: { accessToken: string; preapprovalId: string }) {
  const resp = await axios.put(
    `https://api.mercadopago.com/preapproval/${encodeURIComponent(params.preapprovalId)}`,
    { status: 'cancelled' },
    {
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': randomUUID(),
      },
      timeout: 15000,
    }
  );
  return resp.data as any;
}
