import { getAiStatus, testAiKeys } from '../../services/ai/aiClient';
import { maskKey, resolveKeys } from '../../services/ai/aiSettings';
import { loadPlatformAi, PLATFORM_ROUTER_ID, platformAiSchema, savePlatformAi } from '../../services/ai/platformAi';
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

const aiView = async () => {
  const s = await loadPlatformAi();
  return { provider: s.provider, apiKeys: s.apiKeys.map(maskKey), addonPrice: s.addonPrice, status: getAiStatus(PLATFORM_ROUTER_ID) };
};
const parseAi = (body: unknown) => {
  const parsed = platformAiSchema.safeParse(body ?? {});
  if (!parsed.success) throw new svc.AdminError(400, 'Dados inválidos.');
  return parsed.data;
};
router.get('/ai', h(aiView));
router.put('/ai', h(async (req) => {
  const input = parseAi(req.body);
  if (input.provider !== 'none' && !resolveKeys(input.apiKeys, (await loadPlatformAi()).apiKeys).length) {
    throw new svc.AdminError(400, 'Informe ao menos 1 chave válida.');
  }
  await savePlatformAi(input);
  return aiView();
}));
router.post('/ai/test', h(async (req) => {
  const input = parseAi(req.body);
  if (input.provider === 'none') throw new svc.AdminError(400, 'Escolha Groq ou Gemini.');
  const keys = resolveKeys(input.apiKeys, (await loadPlatformAi()).apiKeys);
  const results = await testAiKeys(input.provider, keys);
  return results.map((r, i) => ({ key: maskKey(keys[i]), ...r }));
}));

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
