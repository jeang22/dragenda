import { Router } from 'express';
import { z } from 'zod';
import type { Readable } from 'stream';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { getObject } from '../../utils/r2Client';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { getQuoteById, quoteReferences } from './agendaQuotes.service';

const router = Router();

export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}

export function canWrite(role: string) {
  return ['admin', 'company_admin', 'company_operator', 'clinic_admin', 'super_admin', 'superadmin', 'master_admin', 'franchise_admin'].includes(role);
}

router.use(authenticateToken);

// Foto de referência: só pelo painel autenticado da empresa (nunca URL pública).
router.get('/quotes/:id/references/:index', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const params = z.object({ id: z.string().uuid(), index: z.coerce.number().int().min(0) }).parse(req.params);
    const quote = await getQuoteById(companyId, params.id);
    const ref = quote ? quoteReferences(quote)[params.index] : undefined;
    if (!ref) return res.status(404).json({ success: false, message: 'Referência não encontrada.' });

    const obj = await getObject({ key: ref.key, r2Config: await getCompanyR2Account(companyId) });
    res.setHeader('Content-Type', ref.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    (obj.Body as Readable).pipe(res);
  } catch (e) {
    next(e);
  }
});

export default router;
