
import { Router } from 'express';
import { authenticateToken } from '../../middlewares/auth';
import { registerFinanceRoutes } from './agendaFinance.routes.routes.finance';
import { registerFinance2Routes } from './agendaFinance.routes.routes.finance2';
import { registerFinance3Routes } from './agendaFinance.routes.routes.finance3';

const router = Router();

router.use(authenticateToken);
registerFinanceRoutes(router);
registerFinance2Routes(router);
registerFinance3Routes(router);

export default router;
