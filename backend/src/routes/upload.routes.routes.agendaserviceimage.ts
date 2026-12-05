import type { Router } from 'express';
import { authenticateToken, authorizeCompanyAccess } from '../middlewares/auth';
import { handleMulterSingle, buildSafeUploadFilename } from './upload.routes.handleMulterSingle';
import { Request, Response } from 'express';
import { getCompanyR2Account } from '../services/r2Router.service';
import { isImage, optimizeImage } from '../utils/imageOptimizer';
import { uploadBuffer, deleteObject } from '../utils/r2Client';
import { appLogger } from '../infra/logger';
import { invalidateCompanyBootstrapCache } from '../modules/totems/bootstrapCache';

export function registerAgendaserviceimageRoutes(router: Router) {
// POST /api/upload/:companyId/agenda-service-image (auth)
// Upload de imagem (capa) de serviço do Agenda
router.post('/:companyId/agenda-service-image', authenticateToken, authorizeCompanyAccess('companyId'), handleMulterSingle('file'), async (req: Request, res: Response) => {
  const { companyId } = req.params;

  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Nenhum arquivo foi enviado.' });
  }

  try {
    const r2Config = await getCompanyR2Account(companyId);

    let bufferToUpload = req.file.buffer;
    let contentType = req.file.mimetype;
    let filenameExtension = req.file.originalname.split('.').pop() || 'bin';

    if (isImage(req.file.mimetype)) {
      bufferToUpload = await optimizeImage({
        buffer: req.file.buffer,
        maxWidth: 1280,
        quality: 88,
        format: 'webp',
      });
      contentType = 'image/webp';
      filenameExtension = 'webp';
    }

    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 1000000000);
    const filename = `${timestamp}-${randomNum}-${buildSafeUploadFilename(req.file.originalname, filenameExtension)}`;

    const { key, url } = await uploadBuffer({
      buffer: bufferToUpload,
      contentType,
      companyId,
      folder: 'agenda/services',
      filename,
      r2Config,
    });

    const safeCompany = String(companyId || '').trim().toLowerCase();
    const keyTail = key.toLowerCase().startsWith(`${safeCompany}/`) ? key.slice(safeCompany.length + 1) : key;
    const proxyUrl = `/api/public/media/${encodeURIComponent(safeCompany)}/${keyTail
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;

    appLogger.log(`[UPLOAD] Agenda service image enviada: ${key} (${(bufferToUpload.length / 1024).toFixed(1)}KB)`);

    res.json({
      success: true,
      filename: key,
      url: proxyUrl,
      directUrl: url,
      originalName: req.file.originalname,
      size: bufferToUpload.length,
    });
  } catch (error: any) {
    appLogger.error('[UPLOAD] Erro ao fazer upload de imagem de serviço:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao salvar arquivo.',
      error: error.message,
    });
  }
});
router.delete('/:companyId/media', authenticateToken, authorizeCompanyAccess('companyId'), async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { key } = req.body;

  if (!key) {
    return res.status(400).json({ success: false, message: 'Key do arquivo é obrigatório' });
  }

  try {
    // Usa a conta R2 vinculada à empresa
    const r2Config = await getCompanyR2Account(companyId);
    
    await deleteObject(key, r2Config);
    await invalidateCompanyBootstrapCache(companyId, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_MEDIA', {
      source: 'media_delete',
      key,
    });
    
    appLogger.log(`[UPLOAD] Arquivo deletado: ${key}`);
    
    res.json({ success: true, message: 'Arquivo removido com sucesso' });
  } catch (error: any) {
    appLogger.error('[UPLOAD] Erro ao deletar arquivo:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao remover arquivo',
      error: error.message
    });
  }
});
}
