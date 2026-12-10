import { planSegmentsFor } from '../utils/segment';
import { prisma } from '../infra/prisma';
import { getDbPool } from '../database';
import { randomUUID } from 'crypto';
import { MercadoPagoProvider } from '../modules/payments/providers/mercadoPago.provider';

function isIsoDateString(value: unknown) {
  const v = String(value || '').trim();
  if (!v) return false;
  const d = new Date(v);
  return !Number.isNaN(d.getTime());
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function shouldGenerateCharge(dueAt: Date, now: Date) {
  // Gera quando estiver a 5 dias do vencimento (ou já vencido)
  const startWindow = addDays(dueAt, -5);
  return now >= startWindow;
}

function computeActiveUntil(validity: string, from: Date) {
  const v = String(validity || '').toUpperCase();
  const d = new Date(from);
  if (v === 'ANNUAL') {
    d.setFullYear(d.getFullYear() + 1);
    return d;
  }
  if (v === 'SEMIANNUAL') {
    d.setMonth(d.getMonth() + 6);
    return d;
  }
  if (v === 'QUARTERLY') {
    d.setMonth(d.getMonth() + 3);
    return d;
  }
  d.setMonth(d.getMonth() + 1);
  return d;
}

function pickBillingCoupon(meta: any): null | { couponId: string; code: string; percent: number; appliesTo?: string | null } {
  try {
    const billing = meta?.billing && typeof meta.billing === 'object' ? meta.billing : null;
    const c = billing?.coupon && typeof billing.coupon === 'object' ? billing.coupon : null;
    if (!c) return null;
    const couponId = String((c as any).couponId || (c as any).id || '').trim();
    const code = String((c as any).code || '').trim().toUpperCase();
    const percent = Number((c as any).percent);
    const appliesTo = (c as any).appliesTo ? String((c as any).appliesTo).trim().toUpperCase() : null;
    if (!couponId || !code || !Number.isFinite(percent)) return null;
    return { couponId, code, percent, appliesTo };
  } catch {
    return null;
  }
}

function applyPercentDiscount(amount: number, percent: number) {
  const pct = Math.max(0, Math.min(100, Math.floor(percent)));
  const base = Number(amount);
  const discountedAmount = Math.round((base * (1 - pct / 100)) * 100) / 100;
  const discountValue = Math.round((base - discountedAmount) * 100) / 100;
  return { discountedAmount, discountValue, percent: pct };
}

function resolvePlanAmount(plan: any) {
  const validity = String(plan?.validity || 'MONTHLY');
  const vp = plan?.validityPrice != null ? Number(plan.validityPrice) : NaN;
  const mp = plan?.monthlyPrice != null ? Number(plan.monthlyPrice) : NaN;
  const ap = plan?.annualPrice != null ? Number(plan.annualPrice) : NaN;

  if (Number.isFinite(vp) && vp > 0) return vp;
  if (validity === 'ANNUAL' && Number.isFinite(ap) && ap > 0) return ap;
  return Number.isFinite(mp) ? mp : 0;
}

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val as T;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

async function getGlobalMercadoPagoAccessToken(): Promise<string | null> {
  const pool = getDbPool();
  try {
    const r = await pool.query("SELECT value FROM global_config WHERE key = 'mercado_pago_split'");
    if (r.rows.length === 0) return null;
    const cfg = parseJsonSafe<any>(r.rows[0].value, {});
    const active = cfg?.active;
    const token = String(cfg?.access_token || '').trim();
    if (!token) return null;
    if (active === false) return null;
    return token;
  } catch {
    return null;
  }
}

function getBillingDueAt(metadata: any): Date | null {
  const meta = metadata && typeof metadata === 'object' ? metadata : {};
  const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : null;
  const publicSignup = meta.public_signup && typeof meta.public_signup === 'object' ? meta.public_signup : null;

  const activeUntil = billing && isIsoDateString((billing as any).activeUntil) ? new Date(String((billing as any).activeUntil)) : null;
  if (activeUntil) return activeUntil;

  const trialEndsAt =
    (billing && isIsoDateString((billing as any).trialEndsAt) && new Date(String((billing as any).trialEndsAt))) ||
    (publicSignup && isIsoDateString((publicSignup as any).trialEndsAt) && new Date(String((publicSignup as any).trialEndsAt))) ||
    null;

  return trialEndsAt;
}

/**
 * Tick diário: cria cobrança PIX automaticamente quando o vencimento estiver próximo.
 * - Mensal: todo mês isso acontece naturalmente pelo dueAt
 * - Semestral/Anual: só cai na janela perto do vencimento
 */
export async function runSaasBillingRenewalsTick() {
  const token = await getGlobalMercadoPagoAccessToken();
  if (!token) return;

  const now = new Date();

  const companies = await prisma.company.findMany({
    where: { saasPlanId: { not: null }, active: true },
    select: { id: true, name: true, segment: true, saasPlanId: true, metadata: true },
  });

  const planIds = Array.from(new Set(companies.map((c) => String(c.saasPlanId || '')).filter(Boolean)));
  const plans = await prisma.plan.findMany({
    where: { id: { in: planIds }, active: true },
    select: { id: true, name: true, validity: true, monthlyPrice: true, annualPrice: true, validityPrice: true, segment: true },
  });
  const planById = new Map(plans.map((p) => [p.id, p]));

  const pool = getDbPool();
  const provider = new MercadoPagoProvider();

  for (const c of companies) {
    const companyId = String(c.id);
    const planId = String(c.saasPlanId || '');
    const plan = planById.get(planId);
    if (!plan) continue;

    // Segmento precisa bater (evita cobrança errada)
    if (!planSegmentsFor(c.segment).includes(String(plan.segment || ''))) continue;

    const dueAt = getBillingDueAt(c.metadata as any);
    if (!dueAt) continue;

    if (!shouldGenerateCharge(dueAt, now)) continue;

    // Não criar se já existe cobrança pendente/processing recente
    try {
      const existing = await pool.query(
        `SELECT id FROM payment_transactions
         WHERE company_id = $1
           AND (metadata->>'kind') = 'saas_plan'
           AND status IN ('pending','processing')
         ORDER BY created_at DESC
         LIMIT 1`,
        [companyId]
      );
      if (existing.rows[0]) continue;
    } catch {
      // se falhar o check, não cria para evitar duplicar
      continue;
    }

    const baseAmount = resolvePlanAmount(plan);
    if (!Number.isFinite(baseAmount) || baseAmount <= 0) continue;

    const meta: any = c.metadata && typeof c.metadata === 'object' ? (c.metadata as any) : {};
    const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : {};
    const coupon = pickBillingCoupon(meta);
    const validityUpper = String(plan.validity || 'MONTHLY').toUpperCase();

    // 100%: ativa automaticamente por 1 ciclo (sem gerar cobrança)
    if (coupon && Math.floor(coupon.percent) === 100) {
      const appliesTo = coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : validityUpper;
      if (appliesTo === validityUpper) {
        const baseFrom = dueAt > now ? dueAt : now;
        const nextActiveUntil = computeActiveUntil(validityUpper, baseFrom);

        try {
          await prisma.saasCouponRedemption.updateMany({
            where: { couponId: coupon.couponId, companyId, status: 'reserved' },
            data: { status: 'consumed', consumedAt: new Date(), consumedTransactionId: `coupon:${coupon.code}:${randomUUID()}` },
          });
        } catch {
          // ignore
        }

        const nextMeta = {
          ...meta,
          billing: {
            ...billing,
            status: 'active',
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
              source: 'auto_renewal',
            },
            updatedAt: new Date().toISOString(),
          },
        };

        await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });
        continue;
      }
    }

    let amount = baseAmount;
    let discount: any = null;
    if (coupon && Number.isFinite(coupon.percent) && coupon.percent > 0 && coupon.percent < 100) {
      const appliesTo = coupon.appliesTo ? String(coupon.appliesTo).toUpperCase() : validityUpper;
      if (appliesTo === validityUpper) {
        const d = applyPercentDiscount(baseAmount, coupon.percent);
        amount = d.discountedAmount;
        discount = { couponId: coupon.couponId, code: coupon.code, percent: d.percent, baseAmount, discountValue: d.discountValue, finalAmount: amount };
      }
    }

    if (!Number.isFinite(amount) || amount <= 0) continue;

    const transactionId = `saas_plan:${companyId}:${randomUUID()}`;

    try {
      const result = await provider.createPayment(
        {
          companyId,
          transactionId,
          amount,
          type: 'pix',
          segment: 'other',
          description: `Renovação automática - Plano ${plan.name} (${String(plan.validity || 'MONTHLY')}) - ${c.name}`,
          items: [
            {
              id: plan.id,
              title: `Plano ${plan.name}`,
              description: `Assinatura ${String(plan.validity || 'MONTHLY')}`,
              quantity: 1,
              unit_price: amount,
            },
          ],
          customer: { name: c.name || 'Cliente' },
          metadata: {
            kind: 'saas_plan',
            planId: plan.id,
            company_id: companyId,
            company_segment: c.segment,
            validity: String(plan.validity || 'MONTHLY'),
            cycleEnd: dueAt.toISOString(),
            source: 'auto_renewal',
            coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : undefined,
          },
        },
        { active: true, access_token: token }
      );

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
          c.name,
          null,
          JSON.stringify({ kind: 'saas_plan', planId: plan.id, validity: String(plan.validity || 'MONTHLY'), segment: c.segment, cycleEnd: dueAt.toISOString(), source: 'auto_renewal', coupon: discount ? { couponId: discount.couponId, code: discount.code, percent: discount.percent } : null }),
          JSON.stringify(result.gatewayResponse || {}),
        ]
      );

      // Atualiza metadata.billing para apontar a cobrança pendente
      const nextMeta = {
        ...meta,
        billing: {
          ...billing,
          status: String(billing.status || (billing.trialEndsAt ? 'trial' : 'pending')),
          trialEndsAt: billing.trialEndsAt || null,
          activeUntil: billing.activeUntil || null,
          pendingPlanId: plan.id,
          pendingTransactionId: transactionId,
          updatedAt: new Date().toISOString(),
        },
      };

      await prisma.company.update({ where: { id: companyId }, data: { metadata: nextMeta as any } });
    } catch {
      // ignore (evita derrubar o cron)
      continue;
    }
  }
}
