import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, updateSchema } from './agendaCoupons.routes.shared';
import { prisma } from '../../infra/prisma';

export function registerCouponsRoutes(router: Router) {
// PATCH /api/agenda/coupons/:id
router.patch('/coupons/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ success: false, message: 'id inválido.' });

    const payload = updateSchema.parse(req.body ?? {});
    const data: any = {};
    if (typeof payload.active === 'boolean') data.active = payload.active;
    if (payload.maxRedemptions !== undefined) data.maxRedemptions = payload.maxRedemptions;
    if (Object.keys(data).length === 0) return res.status(400).json({ success: false, message: 'Nada para atualizar.' });

    const row = await (prisma as any).agendaDiscountCoupon.update({
      where: { id, companyId },
      data,
      select: { id: true, code: true, kind: true, percent: true, maxRedemptions: true, active: true, createdAt: true, _count: { select: { redemptions: true } } },
    });

    return res.json({
      success: true,
      coupon: {
        id: row.id,
        code: row.code,
        kind: row.kind,
        percent: row.percent,
        maxRedemptions: row.maxRedemptions,
        active: row.active,
        used: row._count.redemptions,
        createdAt: row.createdAt.toISOString(),
      },
    });
  } catch (error: any) {
    if (String(error?.code || '') === 'P2025') {
      return res.status(404).json({ success: false, message: 'Cupom não encontrado.' });
    }
    next(error);
  }
});
}
