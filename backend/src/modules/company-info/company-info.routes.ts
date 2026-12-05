import { Router, type Response } from 'express';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { CompanyInfoService } from './company-info.service';
import { upsertCompanyInfoSchema } from './company-info.dto';
import { appLogger } from '../../infra/logger';

const service = new CompanyInfoService();

function companyIdOf(req: AuthenticatedRequest) {
  return String(req.user?.companyId || (req.user as any)?.company_id || '').trim();
}

/** Rotas protegidas do painel: GET/PUT /api/company/info */
export const companyInfoRoutes = Router();

companyInfoRoutes.get('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const companyId = companyIdOf(req);
  if (!companyId) return res.status(401).json({ error: 'Usuário não autenticado' });
  try {
    return res.json({ success: true, data: await service.get(companyId) });
  } catch (error: any) {
    appLogger.error('Error getting company info:', error);
    return res.status(500).json({ error: 'Erro ao buscar informações', message: error.message });
  }
});

companyInfoRoutes.put('/', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const companyId = companyIdOf(req);
  if (!companyId) return res.status(401).json({ error: 'Usuário não autenticado' });
  const validation = upsertCompanyInfoSchema.safeParse(req.body);
  if (!validation.success) {
    return res.status(400).json({ error: 'Dados inválidos', details: validation.error.issues });
  }
  try {
    const data = await service.upsert(companyId, validation.data);
    return res.json({ success: true, data, message: 'Informações salvas com sucesso' });
  } catch (error: any) {
    appLogger.error('Error upserting company info:', error);
    return res.status(500).json({ error: 'Erro ao salvar informações', message: error.message });
  }
});

/** Rota pública (totem / site): GET /api/public/company-info/:companyId */
export const publicCompanyInfoRoutes = Router();

publicCompanyInfoRoutes.get('/:companyId', async (req, res) => {
  try {
    const data = await service.getPublic(String(req.params.companyId || '').trim());
    if (!data) return res.status(404).json({ error: 'Informações não encontradas' });
    return res.json({ success: true, data });
  } catch (error: any) {
    appLogger.error('Error getting public company info:', error);
    return res.status(500).json({ error: 'Erro ao buscar informações', message: error.message });
  }
});
