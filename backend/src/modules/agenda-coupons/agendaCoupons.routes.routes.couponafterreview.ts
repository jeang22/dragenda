import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, COUPON_AFTER_REVIEW_SETTING_KEY, canWrite, upsertCouponAfterReviewSchema, pickString, normalizeDigits, createSchema, normalizeCode, randomCode, validateSchema, normalizePhoneForCouponCompare } from './agendaCoupons.routes.shared';
import { prisma } from '../../infra/prisma';
import { isCouponValidOn } from '../agenda-weak-day/weakDay';
import { dayKeyInAppTimeZone } from '../agenda-retention/returnProfiles.service';

export function registerCouponafterreviewRoutes(router: Router) {
// GET /api/agenda/coupon-after-review
router.get('/coupon-after-review', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey: COUPON_AFTER_REVIEW_SETTING_KEY } },
      select: { configValue: true, updatedAt: true },
    });

    const v = row?.configValue;
    const obj = v && typeof v === 'object' && !Array.isArray(v) ? (v as any) : {};
    const enabled = Boolean(obj.enabled);
    const percentRaw = Number(obj.percent);
    const percent = Number.isFinite(percentRaw) ? Math.max(1, Math.min(95, Math.floor(percentRaw))) : 10;

    return res.json({
      success: true,
      config: { enabled, percent },
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    });
  } catch (error) {
    next(error);
  }
});
// PUT /api/agenda/coupon-after-review
router.put('/coupon-after-review', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = upsertCouponAfterReviewSchema.parse(req.body ?? {});

    const updated = await prisma.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: COUPON_AFTER_REVIEW_SETTING_KEY } },
      create: {
        companyId,
        settingKey: COUPON_AFTER_REVIEW_SETTING_KEY,
        configValue: { enabled: Boolean(payload.enabled), percent: payload.percent } as any,
      },
      update: { configValue: { enabled: Boolean(payload.enabled), percent: payload.percent } as any },
      select: { updatedAt: true },
    });

    return res.json({
      success: true,
      config: { enabled: Boolean(payload.enabled), percent: payload.percent },
      updatedAt: updated.updatedAt ? updated.updatedAt.toISOString() : null,
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/coupons
router.get('/coupons', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const rows = await (prisma as any).agendaDiscountCoupon.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        code: true,
        kind: true,
        percent: true,
        maxRedemptions: true,
        active: true,
        createdAt: true,
        metadata: true,
        _count: { select: { redemptions: true } },
      },
    });

    return res.json({
      success: true,
      coupons: rows.map((c: any) => ({
        id: c.id,
        code: c.code,
        kind: c.kind,
        percent: c.percent,
        maxRedemptions: c.maxRedemptions,
        active: c.active,
        used: c._count.redemptions,
        source: pickString(c.metadata, 'source') || 'manual',
        campaignId: pickString(c.metadata, 'campaignId'),
        reviewId: pickString(c.metadata, 'reviewId'),
        inviteToken: pickString(c.metadata, 'inviteToken'),
        boundPhoneSuffix: (() => {
          const digits = normalizeDigits(pickString(c.metadata, 'boundPhone') || pickString(c.metadata, 'phone') || '');
          if (!digits) return null;
          return digits.length <= 4 ? digits : digits.slice(-4);
        })(),
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/coupons
router.post('/coupons', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = createSchema.parse(req.body ?? {});

    const requested = normalizeCode(payload.code);
    const code = requested || randomCode();

    const source = String(payload.source || 'manual').trim().toLowerCase();
    if (source !== 'manual' && source !== 'campaign') {
      return res.status(400).json({ success: false, message: 'source inválido.' });
    }

    const campaignId = payload.campaignId ? String(payload.campaignId).trim() : null;

    const row = await (prisma as any).agendaDiscountCoupon.create({
      data: {
        companyId,
        code,
        kind: 'PERCENT',
        percent: payload.percent,
        maxRedemptions: payload.maxRedemptions == null ? null : payload.maxRedemptions,
        active: payload.active,
        metadata: {
          source,
          campaignId,
          createdByUserId: String((req.user as any)?.id || '').trim() || null,
          createdByRole: String((req.user as any)?.role || '').trim() || null,
        },
      },
      select: { id: true, code: true, kind: true, percent: true, maxRedemptions: true, active: true, createdAt: true },
    });

    return res.status(201).json({
      success: true,
      coupon: {
        id: row.id,
        code: row.code,
        kind: row.kind,
        percent: row.percent,
        maxRedemptions: row.maxRedemptions,
        active: row.active,
        createdAt: row.createdAt.toISOString(),
      },
    });
  } catch (error: any) {
    // Unique violation -> friendlier error
    if (String(error?.code || '') === 'P2002') {
      return res.status(409).json({ success: false, message: 'Já existe um cupom com esse código.' });
    }
    next(error);
  }
});
// POST /api/agenda/coupons/validate
router.post('/coupons/validate', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const payload = validateSchema.parse(req.body ?? {});
    const code = normalizeCode(payload.code);

    const phoneDigits = normalizePhoneForCouponCompare(payload.phone || '');

    const coupon = await (prisma as any).agendaDiscountCoupon.findFirst({
      where: { companyId, code, active: true },
      select: { id: true, code: true, kind: true, percent: true, maxRedemptions: true, metadata: true },
    });

    if (!coupon) {
      return res.status(404).json({ success: false, valid: false, message: 'Cupom inválido.' });
    }

    const boundPhoneRaw = coupon?.metadata && typeof coupon.metadata === 'object' ? (coupon.metadata as any).boundPhone : null;
    const boundPhone = normalizePhoneForCouponCompare(boundPhoneRaw || '');
    if (boundPhone && !phoneDigits) {
      return res.status(400).json({ success: false, valid: false, message: 'Cupom vinculado: informe telefone para validar.' });
    }

    // Cupom de dia fraco: só vale na data dele (validação acontece no dia do atendimento).
    if (!isCouponValidOn(coupon.metadata, dayKeyInAppTimeZone(new Date()))) {
      const [, m, d] = String((coupon.metadata as any).validDate).split('-');
      return res.status(409).json({ success: false, valid: false, message: `Cupom válido só no dia ${d}/${m}.` });
    }

    const used = await (prisma as any).agendaCouponRedemption.count({ where: { companyId, couponId: coupon.id } });
    if (coupon.maxRedemptions != null && used >= coupon.maxRedemptions) {
      return res.status(409).json({ success: false, valid: false, message: 'Cupom esgotado.' });
    }

    const total = payload.total == null ? null : Number(payload.total);
    const percent = coupon.kind === 'PERCENT' ? Math.max(0, Math.min(95, Number(coupon.percent || 0))) : 0;
    const discount = total != null && Number.isFinite(total) ? Math.max(0, Number(((total * percent) / 100).toFixed(2))) : null;

    // Caso especial: cupom vinculado a outro telefone.
    // Não retornamos erro HTTP para permitir que o frontend pergunte confirmação.
    if (boundPhone && phoneDigits && phoneDigits !== boundPhone) {
      return res.json({
        success: true,
        valid: false,
        reason: 'phone_mismatch',
        message: 'Cupom vinculado a outro telefone. Deseja usar mesmo assim?',
        coupon: {
          id: coupon.id,
          code: coupon.code,
          kind: coupon.kind,
          percent: coupon.percent,
          maxRedemptions: coupon.maxRedemptions,
          used,
        },
        discount,
      });
    }

    return res.json({
      success: true,
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        kind: coupon.kind,
        percent: coupon.percent,
        maxRedemptions: coupon.maxRedemptions,
        used,
      },
      discount,
    });
  } catch (error) {
    next(error);
  }
});
}
