import { Router } from 'express';
import { z } from 'zod';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { canWrite, ensureAgendaCompany, getCompanyIdFromAuth } from '../agenda-attendance/agendaAttendance.routes.shared';
import { approveWeakDaySuggestion, dismissWeakDaySuggestion, listOpenWeakDaySuggestions, WEAK_DAY_DEFAULT_MESSAGE } from './weakDay.service';

const approveSchema = z.object({
  percent: z.number().int().min(1).max(95),
  message: z.string().trim().min(10).max(1000),
});

const router = Router();
router.use(authenticateToken);

// GET /api/agenda/weak-days
router.get('/weak-days', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    res.json({ success: true, defaultMessage: WEAK_DAY_DEFAULT_MESSAGE, suggestions: await listOpenWeakDaySuggestions(companyId) });
  } catch (error) {
    next(error);
  }
});

// POST /api/agenda/weak-days/:id/approve
router.post('/weak-days/:id/approve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    const payload = approveSchema.parse(req.body ?? {});
    res.json({ success: true, ...(await approveWeakDaySuggestion(companyId, String(req.params.id), payload)) });
  } catch (error) {
    next(error);
  }
});

// POST /api/agenda/weak-days/:id/dismiss
router.post('/weak-days/:id/dismiss', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    await dismissWeakDaySuggestion(companyId, String(req.params.id));
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
