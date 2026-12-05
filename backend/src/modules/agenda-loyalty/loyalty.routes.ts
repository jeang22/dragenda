import { Router } from 'express';
import { z } from 'zod';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { canWrite, ensureAgendaCompany, getCompanyIdFromAuth } from '../agenda-attendance/agendaAttendance.routes.shared';
import { getCustomerFromRequest } from '../public-agenda/publicAgenda.customer';
import { ensureAgendaCompany as ensurePublicAgendaCompany } from '../public-agenda/publicAgenda.catalog';
import { getLoyaltyCardForPhone, getLoyaltySettings, saveLoyaltySettings } from './loyalty.service';

const settingsSchema = z.object({
  enabled: z.boolean(),
  stampsRequired: z.number().int().min(2).max(50),
  eligibleServiceKeys: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
  rewardServiceKey: z.string().trim().max(120).nullable().optional(),
  allowCouponWithLoyalty: z.boolean().default(false),
});

const router = Router();
router.use(authenticateToken);

// GET /api/agenda/loyalty/settings
router.get('/loyalty/settings', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    res.json({ success: true, settings: await getLoyaltySettings(companyId) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/agenda/loyalty/settings
router.put('/loyalty/settings', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    const payload = settingsSchema.parse(req.body ?? {});
    if (payload.enabled && !payload.rewardServiceKey) {
      return res.status(400).json({ success: false, message: 'Escolha o serviço de recompensa.' });
    }
    res.json({ success: true, settings: await saveLoyaltySettings(companyId, payload) });
  } catch (error) {
    next(error);
  }
});

// GET /api/agenda/loyalty/card?phone=
router.get('/loyalty/card', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    const settings = await getLoyaltySettings(companyId);
    if (!settings.enabled) return res.json({ success: true, enabled: false, card: null });
    const card = await getLoyaltyCardForPhone(companyId, req.query.phone, undefined, settings);
    res.json({ success: true, enabled: true, rewardServiceKey: settings.rewardServiceKey, allowCouponWithLoyalty: settings.allowCouponWithLoyalty, card });
  } catch (error) {
    next(error);
  }
});

export default router;

/** GET /api/public/agenda/:companyId/loyalty/me — cartão do cliente logado no site. */
export function registerPublicLoyaltyRoutes(publicRouter: Router) {
  publicRouter.get('/agenda/:companyId/loyalty/me', async (req, res, next) => {
    try {
      const companyId = String(req.params.companyId || '').trim();
      if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });
      await ensurePublicAgendaCompany(companyId);
      const settings = await getLoyaltySettings(companyId);
      if (!settings.enabled) return res.json({ success: true, enabled: false });
      const customer = await getCustomerFromRequest(req as any, companyId);
      if (!customer) return res.status(401).json({ success: false, message: 'Entre na sua conta.' });
      const card = await getLoyaltyCardForPhone(companyId, customer.phoneNorm || customer.phone, undefined, settings);
      res.json({ success: true, enabled: true, rewardServiceKey: settings.rewardServiceKey, card });
    } catch (error) {
      next(error);
    }
  });
}
