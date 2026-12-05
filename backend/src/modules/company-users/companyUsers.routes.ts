import { Router } from 'express';
import { authenticateToken, authorizeRole, type AuthenticatedRequest } from '../../middlewares/auth';
import { createCompanyUser, deleteCompanyUser, listCompanyUsers, updateCompanyUser } from './companyUsers.service';

const router = Router();

router.use(authenticateToken);

// Somente perfis administrativos devem gerenciar usuários da unidade
router.use(authorizeRole('admin', 'administrador', 'company_admin', 'company admin', 'master_admin', 'superadmin', 'super_admin'));

router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ message: 'companyId ausente no token' });
    const users = await listCompanyUsers(companyId);
    return res.json(users);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ message: 'companyId ausente no token' });

    const created = await createCompanyUser(companyId, req.body);
    return res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

router.patch('/:userId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ message: 'companyId ausente no token' });

    const updated = await updateCompanyUser(companyId, String(req.params.userId), req.body);
    if (!updated) return res.status(404).json({ message: 'Usuário não encontrado' });
    return res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete('/:userId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = req.user?.companyId;
    if (!companyId) return res.status(400).json({ message: 'companyId ausente no token' });

    const deleted = await deleteCompanyUser(companyId, String(req.params.userId));
    if (!deleted) return res.status(404).json({ message: 'Usuário não encontrado' });
    return res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
