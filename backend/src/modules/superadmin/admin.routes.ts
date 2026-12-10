import { Router, type NextFunction, type Request, type Response } from 'express';

import { requireSuperAdmin } from './adminAuth';
import * as svc from './admin.service';

const router = Router();
router.use(requireSuperAdmin);

// Converte AdminError em resposta; o resto segue para o handler de erro global.
const h = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (err) {
    if (err instanceof svc.AdminError) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
};

router.get('/plans', h((req) => svc.listPlans(String(req.query.segment || '') || undefined)));
router.post('/plans', h((req) => svc.createPlan(req.body)));
router.put('/plans/:id', h((req) => svc.updatePlan(String(req.params.id), req.body)));

router.get('/coupons', h(() => svc.listCoupons()));
router.post('/coupons', h((req) => svc.createCoupon(req.body)));
router.put('/coupons/:id', h((req) => svc.updateCoupon(String(req.params.id), req.body)));

router.get('/companies', h((req) =>
  svc.listCompanies({ q: String(req.query.q || ''), segment: String(req.query.segment || '') || undefined, page: Number(req.query.page) || 1 })
));
router.post('/companies/:id/block', h((req) => {
  if (typeof req.body?.active !== 'boolean') throw new svc.AdminError(400, 'Informe active: true ou false.');
  return svc.setCompanyActive(String(req.params.id), req.body.active);
}));
router.post('/companies/:id/plan', h((req) => svc.setCompanyPlan(String(req.params.id), String(req.body?.planId || ''))));
router.post('/companies/:id/extend', h((req) => svc.extendCompany(String(req.params.id), Number(req.body?.days))));

export default router;
