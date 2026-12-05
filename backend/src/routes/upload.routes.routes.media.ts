import type { Router } from 'express';
import { authenticateToken, authorizeCompanyAccess } from '../middlewares/auth';
import { handleMulterSingle, buildSafeUploadFilename, validateTotemMediaFile } from './upload.routes.handleMulterSingle';
import { Request, Response } from 'express';
import { getCompanyR2Account } from '../services/r2Router.service';
import { uploadBuffer } from '../utils/r2Client';
import { appLogger } from '../infra/logger';
import { buildUploadErrorResponse, logTotemMediaUpload } from './upload.routes.shared';
import { invalidateCompanyBootstrapCache } from '../modules/totems/bootstrapCache';
import { isImage, optimizeImage } from '../utils/imageOptimizer';

export function registerMediaRoutes(router: Router) {
router.post('/:companyId/media', authenticateToken, authorizeCompanyAccess('companyId'), handleMulterSingle('file'), async (req: Request, res: Response) => {
  const { companyId } = req.params;
  
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Nenhum arquivo foi enviado.' });
  }

  try {
    // Usa a conta R2 vinculada à empresa
    const r2Config = await getCompanyR2Account(companyId);
    
    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 1000000000);
    const filename = `${timestamp}-${randomNum}-${buildSafeUploadFilename(req.file.originalname)}`;

    const { key, url } = await uploadBuffer({
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
      companyId,
      folder: 'media',
      filename,
      r2Config
    });

    const safeCompany = String(companyId || '').trim().toLowerCase();
    const keyTail = key.toLowerCase().startsWith(`${safeCompany}/`) ? key.slice(safeCompany.length + 1) : key;
    const proxyUrl = `/api/public/media/${encodeURIComponent(safeCompany)}/${keyTail
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;

    appLogger.log(`[UPLOAD] Arquivo enviado: ${key} (${(req.file.size / 1024).toFixed(1)}KB)`);

    res.json({
      success: true,
      filename: key,
      // Prefer a URL servida pelo próprio backend para garantir acesso público no browser.
      url: proxyUrl,
      directUrl: url,
      originalName: req.file.originalname,
      size: req.file.size
    });
  } catch (error: any) {
    appLogger.error('[UPLOAD] Erro ao fazer upload:', error);
    const uploadError = buildUploadErrorResponse(error);
    res.status(uploadError.status).json({
      success: false,
      message: uploadError.message,
      error: error.message
    });
  }
});
// POST /api/upload/:companyId/totem-media
// Upload específico para totens (logos, backgrounds, videos)
router.post('/:companyId/totem-media', authenticateToken, authorizeCompanyAccess('companyId'), handleMulterSingle('file'), async (req: Request, res: Response) => {
  const { companyId } = req.params;
  const { totemId } = req.body;
  
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Nenhum arquivo foi enviado.' });
  }

  const validation = validateTotemMediaFile(req.file);
  if (!validation.ok) {
    logTotemMediaUpload('MEDIA_UPLOAD_REJECTED', {
      companyId,
      totemId: totemId || null,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      extension: validation.extension,
      reason: validation.message,
    });
    return res.status(400).json({ success: false, message: validation.message });
  }

  logTotemMediaUpload('MEDIA_UPLOAD_VALIDATED', {
    companyId,
    totemId: totemId || null,
    originalName: req.file.originalname,
    mimetype: req.file.mimetype,
    mediaType: validation.mediaType,
    size: req.file.size,
  });

  try {
    // Usa a conta R2 vinculada à empresa
    const r2Config = await getCompanyR2Account(companyId);
    
    const timestamp = Date.now();
    const randomNum = Math.floor(Math.random() * 1000000000);
    const filename = `${timestamp}-${randomNum}-${buildSafeUploadFilename(req.file.originalname, validation.extension || 'bin')}`;
    const folder = totemId ? `totems/${totemId}` : 'totems';

    const { key, url } = await uploadBuffer({
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
      companyId,
      folder,
      filename,
      r2Config
    });

    const safeCompany = String(companyId || '').trim().toLowerCase();
    const keyTail = key.toLowerCase().startsWith(`${safeCompany}/`) ? key.slice(safeCompany.length + 1) : key;
    const proxyUrl = `/api/public/media/${encodeURIComponent(safeCompany)}/${keyTail
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/')}`;

    appLogger.log(`[UPLOAD] Totem media enviado: ${key} (${(req.file.size / 1024).toFixed(1)}KB)`);
    logTotemMediaUpload('MEDIA_UPLOAD_SUCCESS', {
      companyId,
      totemId: totemId || null,
      key,
      mediaType: validation.mediaType,
      mimetype: req.file.mimetype,
      size: req.file.size,
    });
    await invalidateCompanyBootstrapCache(companyId, 'REDIS_TOTEM_BOOTSTRAP_INVALIDATED_BY_MEDIA', {
      source: 'totem_media_upload',
      totemId: totemId || null,
      key,
      mediaType: validation.mediaType,
    });

    res.json({
      success: true,
      filename: key,
      // Prefer a URL servida pelo próprio backend para garantir acesso público no browser.
      url: proxyUrl,
      directUrl: url,
      originalName: req.file.originalname,
      size: req.file.size,
      mediaType: validation.mediaType,
      recommendation:
        validation.mediaType === 'video'
          ? 'Videos recomendados: MP4, H.264, AAC, ate 1080p. O arquivo original sera usado sem conversao automatica.'
          : undefined,
    });
  } catch (error: any) {
    appLogger.error('[UPLOAD] Erro ao fazer upload de mídia do totem:', error);
    const uploadError = buildUploadErrorResponse(error);
    res.status(uploadError.status).json({
      success: false,
      message: uploadError.message,
      error: error.message
    });
  }
});
// POST /api/upload/:companyId/agenda-professional-photo (auth)
// Upload de foto (avatar) de profissional do Agenda
router.post('/:companyId/agenda-professional-photo', authenticateToken, authorizeCompanyAccess('companyId'), handleMulterSingle('file'), async (req: Request, res: Response) => {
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
        maxWidth: 1024,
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
      folder: 'agenda/professionals',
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

    appLogger.log(`[UPLOAD] Agenda professional photo enviada: ${key} (${(bufferToUpload.length / 1024).toFixed(1)}KB)`);

    res.json({
      success: true,
      filename: key,
      url: proxyUrl,
      directUrl: url,
      originalName: req.file.originalname,
      size: bufferToUpload.length,
    });
  } catch (error: any) {
    appLogger.error('[UPLOAD] Erro ao fazer upload de foto de profissional:', error);
    res.status(500).json({
      success: false,
      message: 'Erro ao salvar arquivo.',
      error: error.message,
    });
  }
});
}
