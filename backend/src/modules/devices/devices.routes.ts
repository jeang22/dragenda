import { Router } from 'express';
import { authenticateToken, authorizeRole } from '../../middlewares/auth';
import * as devicesController from './devices.controller';
import { upload, uploadTotemMedia, deleteTotemMedia } from './upload.controller';

const router = Router();

// Upload de arquivos
router.post('/upload/totem-media', authenticateToken, upload.single('file'), uploadTotemMedia);
router.delete('/upload/totem-media/:filename', authenticateToken, deleteTotemMedia);

// GET /api/totems/stats - deve vir antes de /:id
router.get('/totems/stats', authenticateToken, devicesController.getTotemStats);

// GET /api/totems/lifecycle/report - deve vir antes de /:id
router.get('/totems/lifecycle/report', authenticateToken, devicesController.getTotemLifecycleReport);

// CRUD de totems
router.get('/totems', authenticateToken, devicesController.listTotems);
router.get('/totems/:id', authenticateToken, devicesController.getTotem);
router.post('/totems', authenticateToken, devicesController.createTotem);
router.put('/totems/:id', authenticateToken, devicesController.updateTotem);
router.delete('/totems/:id', authenticateToken, devicesController.deleteTotem);

// Segurança: reset do código de ativação deve ser master_admin.
router.post(
	'/totems/:id/activation-code/reset',
	authenticateToken,
	authorizeRole('master_admin'),
	devicesController.resetTotemActivationCode
);

// Segurança: desvincular dispositivo pode ser feito por admin da empresa.
router.post(
	'/totems/:id/device/unbind',
	authenticateToken,
	authorizeRole('company_admin', 'company admin', 'administrador', 'master_admin', 'admin', 'church_admin', 'clinic_admin', 'superadmin', 'super_admin'),
	devicesController.unbindTotemDevice
);

// Atualização de status
router.patch('/totems/:id/status', authenticateToken, devicesController.updateTotemStatus);

// Configuração do totem
router.put('/totems/:id/config', authenticateToken, devicesController.updateTotemConfig);

export default router;
