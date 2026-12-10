import { Router } from 'express';

import { createManagedRateLimit } from '../../infra/rateLimit';
import { adminLogin, requireSuperAdmin, type AdminRequest } from './adminAuth';

const router = Router();

const adminLoginLimiter = createManagedRateLimit({
  scope: 'admin_login',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

router.post('/login', adminLoginLimiter, (req, res, next) => adminLogin(req, res).catch(next));
router.get('/me', requireSuperAdmin, (req: AdminRequest, res) => res.json({ success: true, email: req.admin?.email }));

export default router;
