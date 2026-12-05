import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth';
import * as devicesService from './devices.service';
export { listTotems, getTotem, resetTotemActivationCode, unbindTotemDevice, createTotem, updateTotem, getTotemLifecycleReport, updateTotemStatus, updateTotemConfig, getTotemStats } from './devices.controller.shared';

/**
 * DELETE /api/totems/:id
 * Remove um totem
 */
export async function deleteTotem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const companyId = req.user?.companyId;

    const looksLikeUuid = (value: unknown) => {
      const s = String(value || '').trim();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
    };

    if (!companyId) {
      return res.status(401).json({ error: 'Empresa não identificada' });
    }

    if (!looksLikeUuid(id)) {
      return res.status(400).json({ error: 'ID de totem inválido' });
    }

    const actorUserId = req.user?.id ?? req.user?.userId ?? req.user?.user_id;
    const actorName = req.user?.username ?? req.user?.email;
    const actorRole = req.user?.role;
    const actorIp = (req.headers['x-forwarded-for'] as string) || req.ip;

    const result = await devicesService.deleteTotem(id, companyId, {
      userId: actorUserId != null ? String(actorUserId) : undefined,
      userName: actorName != null ? String(actorName) : undefined,
      role: actorRole != null ? String(actorRole) : undefined,
      ip: actorIp ? String(actorIp).split(',')[0].trim() : undefined,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}
