import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../infra/prisma';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { getAgendaWhatsAppMode, setAgendaWhatsAppMode } from './agendaWhatsAppMode.service';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';

const router = Router();

function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
}

function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
    'clinic_admin',
    'super_admin',
    'superadmin',
    'master_admin',
    'franchise_admin',
  ].includes(role);
}

async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  const segment = String(company.segment || '').trim().toLowerCase();
  if (!isAgendaOrAvaliacaoSegment(segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
}

router.use(authenticateToken);

router.get('/whatsapp/mode', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const mode = await getAgendaWhatsAppMode(companyId);
    return res.json({ success: true, mode });
  } catch (error) {
    next(error);
  }
});

router.put('/whatsapp/mode', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = z.object({ mode: z.enum(['bot', 'agent']) }).parse(req.body ?? {});
    const mode = await setAgendaWhatsAppMode(companyId, payload.mode);

    return res.json({ success: true, mode });
  } catch (error) {
    next(error);
  }
});

export default router;
