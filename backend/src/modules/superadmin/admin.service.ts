import { z } from 'zod';

import { prisma } from '../../infra/prisma';
import { resolveBillingSnapshot } from '../../routes/billing.routes.billingActivateCompanyFromApprovedPayment';
import { PLAN_SEGMENTS, planSegmentsFor } from '../../utils/segment';

export class AdminError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const zodFail = (err: z.ZodError) => new AdminError(400, err.issues.map((i) => `${i.path.join('.') || 'dados'}: ${i.message}`).join('; '));
const parse = <T>(schema: z.ZodType<T>, data: unknown): T => {
  const r = schema.safeParse(data);
  if (!r.success) throw zodFail(r.error);
  return r.data;
};
const isUniqueViolation = (err: any) => err?.code === 'P2002';

// ---------- Empresas ----------

export type Situacao = 'teste' | 'ativa' | 'vencida' | 'bloqueada' | 'isenta';

export function computeSituacao(company: { active: boolean; metadata: unknown }, now = new Date()): Situacao {
  if (!company.active) return 'bloqueada';
  const b = resolveBillingSnapshot(company.metadata);
  if (b.activeUntil && new Date(b.activeUntil) > now) return 'ativa';
  if (b.trialEndsAt && new Date(b.trialEndsAt) > now) return 'teste';
  if (b.activeUntil || b.trialEndsAt) return 'vencida';
  return 'isenta'; // sem cobrança configurada (o middleware não bloqueia)
}

const PAGE_SIZE = 50;

export async function listCompanies(params: { q?: string; segment?: string; page?: number }, now = new Date()) {
  const page = Math.max(1, Math.floor(Number(params.page) || 1));
  const q = String(params.q || '').trim();
  const where: any = {};
  if (params.segment) where.segment = String(params.segment);
  if (q) where.OR = [{ name: { contains: q, mode: 'insensitive' } }, { id: { contains: q, mode: 'insensitive' } }];
  const [total, rows] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, segment: true, active: true, createdAt: true, metadata: true, saasPlan: { select: { id: true, name: true } } },
    }),
  ]);
  return {
    page,
    pageSize: PAGE_SIZE,
    total,
    companies: rows.map(({ metadata, saasPlan, ...c }) => ({
      ...c,
      plan: saasPlan,
      billing: resolveBillingSnapshot(metadata),
      situacao: computeSituacao({ active: c.active, metadata }, now),
    })),
  };
}

async function getCompanyOrThrow(id: string) {
  const company = await prisma.company.findUnique({ where: { id } });
  if (!company) throw new AdminError(404, 'Empresa não encontrada.');
  return company;
}

export async function setCompanyActive(id: string, active: boolean) {
  await getCompanyOrThrow(id);
  return prisma.company.update({ where: { id }, data: { active: Boolean(active) } });
}

export async function setCompanyPlan(id: string, planId: string) {
  const company = await getCompanyOrThrow(id);
  const plan = await prisma.plan.findUnique({ where: { id: String(planId || '') } });
  if (!plan) throw new AdminError(404, 'Plano não encontrado.');
  if (!planSegmentsFor(company.segment).includes(plan.segment)) {
    throw new AdminError(400, 'Este plano é de outro tipo de negócio.');
  }
  return prisma.company.update({ where: { id }, data: { saasPlanId: plan.id } });
}

/** Dá N dias: soma a partir do vencimento se ainda vale, senão a partir de agora. */
export async function extendCompany(id: string, days: number, now = new Date()) {
  const n = Math.floor(Number(days));
  if (!Number.isFinite(n) || n < 1 || n > 365) throw new AdminError(400, 'Dias deve ser entre 1 e 365.');
  const company = await getCompanyOrThrow(id);
  const meta: any = company.metadata && typeof company.metadata === 'object' ? { ...(company.metadata as any) } : {};
  const billing: any = meta.billing && typeof meta.billing === 'object' ? { ...meta.billing } : {};
  const current = billing.activeUntil ? new Date(billing.activeUntil) : null;
  const base = current && current > now ? current : now;
  billing.activeUntil = new Date(base.getTime() + n * 86_400_000).toISOString();
  billing.status = 'active';
  billing.updatedAt = now.toISOString();
  meta.billing = billing;
  return prisma.company.update({ where: { id }, data: { metadata: meta } });
}

// ---------- Planos ----------

const money = z.coerce.number().min(0).max(100000);
const planSchema = z.object({
  name: z.string().trim().min(1).max(80),
  segment: z.enum(PLAN_SEGMENTS),
  validity: z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']).default('MONTHLY'),
  monthlyPrice: money,
  annualPrice: money.nullable().optional(),
  validityPrice: money.nullable().optional(),
  userLimit: z.coerce.number().int().min(0).nullable().optional(),
  branchLimit: z.coerce.number().int().min(0).nullable().optional(),
  modules: z.record(z.string(), z.unknown()).nullable().optional(),
  visible: z.boolean().default(true),
  active: z.boolean().default(true),
});

export function listPlans(segment?: string) {
  return prisma.plan.findMany({
    where: segment ? { segment } : undefined,
    orderBy: [{ segment: 'asc' }, { monthlyPrice: 'asc' }],
    include: { _count: { select: { companies: true } } },
  });
}

export function createPlan(input: unknown) {
  return prisma.plan.create({ data: parse(planSchema, input) as any });
}

export async function updatePlan(id: string, input: unknown) {
  const data = parse(planSchema.partial(), input);
  if (!(await prisma.plan.findUnique({ where: { id } }))) throw new AdminError(404, 'Plano não encontrado.');
  return prisma.plan.update({ where: { id }, data: data as any });
}

// ---------- Cupons ----------

const dateOrNull = z.union([z.coerce.date(), z.null()]).optional();
const couponSchema = z.object({
  code: z.string().trim().min(3).max(40).regex(/^[a-z0-9_-]+$/i, 'use letras, números, _ ou -').transform((s) => s.toUpperCase()),
  percent: z.coerce.number().int().min(1).max(100),
  appliesTo: z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']).nullable().optional(),
  segment: z.enum(PLAN_SEGMENTS).nullable().optional(),
  maxRedemptions: z.coerce.number().int().min(1).nullable().optional(),
  startsAt: dateOrNull,
  endsAt: dateOrNull,
  active: z.boolean().default(true),
});

export async function listCoupons() {
  const coupons = await prisma.saasCoupon.findMany({ orderBy: { createdAt: 'desc' } });
  const used = await prisma.saasCouponRedemption.groupBy({
    by: ['couponId'],
    where: { status: { in: ['reserved', 'consumed'] } },
    _count: { _all: true },
  });
  const usedBy = new Map(used.map((u) => [u.couponId, u._count._all]));
  return coupons.map((c) => ({ ...c, used: usedBy.get(c.id) ?? 0 }));
}

export async function createCoupon(input: unknown) {
  const data = parse(couponSchema, input);
  try {
    return await prisma.saasCoupon.create({ data: { ...data, kind: 'PERCENT' } as any });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AdminError(409, 'Já existe um cupom com esse código.');
    throw err;
  }
}

export async function updateCoupon(id: string, input: unknown) {
  const data = parse(couponSchema.partial(), input);
  try {
    return await prisma.saasCoupon.update({ where: { id }, data: data as any });
  } catch (err: any) {
    if (isUniqueViolation(err)) throw new AdminError(409, 'Já existe um cupom com esse código.');
    if (err?.code === 'P2025') throw new AdminError(404, 'Cupom não encontrado.');
    throw err;
  }
}
