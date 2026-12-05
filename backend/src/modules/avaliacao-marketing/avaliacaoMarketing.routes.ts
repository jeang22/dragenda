import { Router } from 'express';

import { authenticateToken, authorizeRole } from '../../middlewares/auth';
import { registerMarketingRoutes } from './avaliacaoMarketing.routes.routes.marketing';
import { registerMarketing2Routes } from './avaliacaoMarketing.routes.routes.marketing2';
import { registerMarketing3Routes } from './avaliacaoMarketing.routes.routes.marketing3';

const router = Router();

router.use(authenticateToken);
router.use(
  authorizeRole(
    'admin',
    'superadmin',
    'master_admin',
    'company_admin',
    'company_manager',
    'church_admin',
    'church_operator'
  )
);
registerMarketingRoutes(router);
registerMarketing2Routes(router);
registerMarketing3Routes(router);

export default router;
