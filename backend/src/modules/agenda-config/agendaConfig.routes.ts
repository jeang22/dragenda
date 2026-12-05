import { Router } from 'express';
import { authenticateToken } from '../../middlewares/auth';
import { registerReviewcampaignsRoutes } from './agendaConfig.routes.routes.reviewcampaigns';
import { registerServicesRoutes } from './agendaConfig.routes.routes.services';

const router = Router();

router.use(authenticateToken);
registerReviewcampaignsRoutes(router);
registerServicesRoutes(router);

export default router;
