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

export type Situacao = 'teste' | 'ativa' | 'carencia' | 'vencida' | 'bloqueada' | 'isenta';

const GRACE_MS = 3 * 86_400_000; // mesma carência do middleware de cobrança
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Cobrança só é exigida (pelo middleware) quando há metadata de billing ou de cadastro público. */
function billingEnforced(metadata: unknown) {
  return isObj(metadata) && (isObj(metadata.billing) || isObj(metadata.public_signup));
}

export function computeSituacao(company: { active: boolean; metadata: unknown }, now = new Date()): Situacao {
  if (!company.active) return 'bloqueada';
  if (!billingEnforced(company.metadata)) return 'isenta';
  const b = resolveBillingSnapshot(company.metadata);
  const activeUntil = b.activeUntil ? new Date(b.activeUntil) : null;
  const trialEndsAt = b.trialEndsAt ? new Date(b.trialEndsAt) : null;
  if (activeUntil && activeUntil > now) return 'ativa';
  if (trialEndsAt && trialEndsAt > now) return 'teste';
  const last = Math.max(activeUntil?.getTime() ?? 0, trialEndsAt?.getTime() ?? 0);
  if (last && last + GRACE_MS > now.getTime()) return 'carencia';
  return 'vencida';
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
  // Renovação só cobra planos ativos: plano desativado deixaria a empresa sem cobrança.
  if (!plan.active) throw new AdminError(400, 'Este plano está desativado.');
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
  // Sem cobrança configurada a empresa não é cobrada; criar billing aqui passaria a bloqueá-la no vencimento.
  if (!billingEnforced(company.metadata)) throw new AdminError(400, 'Empresa sem cobrança configurada: não há vencimento para estender.');
  const meta: any = { ...(company.metadata as any) };
  const billing: any = isObj(meta.billing) ? { ...meta.billing } : {};
  const snap = resolveBillingSnapshot(meta);
  // Soma a partir do que vence por último (assinatura ou teste); se tudo já venceu, a partir de agora.
  const base = new Date(Math.max(now.getTime(), snap.activeUntil ? Date.parse(snap.activeUntil) : 0, snap.trialEndsAt ? Date.parse(snap.trialEndsAt) : 0));
  billing.activeUntil = new Date(base.getTime() + n * 86_400_000).toISOString();
  billing.status = 'active';
  billing.updatedAt = now.toISOString();
  meta.billing = billing;
  return prisma.company.update({ where: { id }, data: { metadata: meta } });
}

// ---------- Planos ----------

// Sem coerção: null ou texto não podem virar R$ 0.
const money = z.number().finite().min(0).max(100000);
const validityEnum = z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']);
// Base sem defaults: em update parcial, campo ausente fica como está (zod 4 aplica default dentro de .partial()).
const planBase = z.object({
  name: z.string().trim().min(1).max(80),
  segment: z.enum(PLAN_SEGMENTS),
  validity: validityEnum,
  monthlyPrice: money,
  annualPrice: money.nullable(),
  validityPrice: money.nullable(),
  userLimit: z.number().int().min(0).nullable(),
  branchLimit: z.number().int().min(0).nullable(),
  modules: z.record(z.string(), z.unknown()),
  visible: z.boolean(),
  active: z.boolean(),
});
const planCreateSchema = planBase.partial().required({ name: true, segment: true, monthlyPrice: true });
const planCreateDefaults = { validity: 'MONTHLY', visible: true, active: true } as const;

export function listPlans(segment?: string) {
  return prisma.plan.findMany({
    where: segment ? { segment } : undefined,
    orderBy: [{ segment: 'asc' }, { monthlyPrice: 'asc' }],
    include: { _count: { select: { companies: true } } },
  });
}

export async function createPlan(input: unknown) {
  return prisma.plan.create({ data: { ...planCreateDefaults, ...parse(planCreateSchema, input) } as any });
}

export async function updatePlan(id: string, input: unknown) {
  const data = parse(planBase.partial(), input);
  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) throw new AdminError(404, 'Plano não encontrado.');
  // Mudar o tipo deixaria empresas de outro tipo presas num plano que a renovação ignora.
  if (data.segment && data.segment !== plan.segment && data.segment !== 'todos') {
    const others = await prisma.company.count({ where: { saasPlanId: id, segment: { not: data.segment } } });
    if (others > 0) throw new AdminError(409, `${others} empresa(s) de outro tipo usam este plano. Mude o plano delas antes.`);
  }
  return prisma.plan.update({ where: { id }, data: data as any });
}

// ---------- Cupons ----------

const dateOrNull = z.union([z.coerce.date(), z.null()]);
const couponBase = z.object({
  code: z.string().trim().min(3).max(40).regex(/^[a-z0-9_-]+$/i, 'use letras, números, _ ou -').transform((s) => s.toUpperCase()),
  percent: z.number().int().min(1).max(100),
  appliesTo: validityEnum.nullable(),
  segment: z.enum(PLAN_SEGMENTS).nullable(),
  maxRedemptions: z.number().int().min(1).nullable(),
  startsAt: dateOrNull,
  endsAt: dateOrNull,
  active: z.boolean(),
});
const datesInOrder = (c: { startsAt?: Date | null; endsAt?: Date | null }) => !c.startsAt || !c.endsAt || c.endsAt >= c.startsAt;
const DATES_MSG = { message: 'O fim deve ser depois do início.', path: ['endsAt'] };
const couponCreateSchema = couponBase.partial().required({ code: true, percent: true }).refine(datesInOrder, DATES_MSG);
const couponUpdateSchema = couponBase.partial().refine(datesInOrder, DATES_MSG);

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
  const data = parse(couponCreateSchema, input);
  try {
    return await prisma.saasCoupon.create({ data: { active: true, ...data, kind: 'PERCENT' } as any });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AdminError(409, 'Já existe um cupom com esse código.');
    throw err;
  }
}

export async function updateCoupon(id: string, input: unknown) {
  const data = parse(couponUpdateSchema, input);
  try {
    return await prisma.saasCoupon.update({ where: { id }, data: data as any });
  } catch (err: any) {
    if (isUniqueViolation(err)) throw new AdminError(409, 'Já existe um cupom com esse código.');
    if (err?.code === 'P2025') throw new AdminError(404, 'Cupom não encontrado.');
    throw err;
  }
}
