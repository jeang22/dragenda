import { Router } from 'express';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { ensureAgendaCompany, getCompanyIdFromAuth } from '../agenda-attendance/agendaAttendance.routes.shared';
import { getAttentionCounts } from './attention.service';

const router = Router();
router.use(authenticateToken);

// GET /api/agenda/dashboard/attention
router.get('/dashboard/attention', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    res.json({ success: true, ...(await getAttentionCounts(companyId)) });
  } catch (error) {
    next(error);
  }
});

export default router;
