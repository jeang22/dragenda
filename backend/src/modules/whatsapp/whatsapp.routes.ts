import { Router } from 'express';
import { authenticateToken, authorizeRole } from '../../middlewares/auth';
import { registerProviderRoutes } from './whatsapp.routes.routes.provider';
import { registerTestagendatemplatesRoutes } from './whatsapp.routes.routes.testagendatemplates';
import { registerConnectRoutes } from './whatsapp.routes.routes.connect';
import { registerOutboxRoutes } from '../whatsapp-outbox/whatsappOutbox.routes';

const router = Router();

// Admin panel only
router.use(authenticateToken);
router.use(authorizeRole('admin', 'company_admin', 'master_admin', 'superadmin'));
registerProviderRoutes(router);
registerTestagendatemplatesRoutes(router);
registerConnectRoutes(router);
registerOutboxRoutes(router);

export default router;
