import { AuthenticatedRequest } from '../../middlewares/auth';
import { Response, NextFunction } from 'express';
import { normalizeRoleName } from '../../utils/roles';
import * as devicesService from './devices.service';

/**
 * GET /api/totems
 * Lista todos os totems da empresa
 */
export async function listTotems(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const companyId = req.user?.companyId;
    const role = normalizeRoleName(req.user?.role);
    const actorUserId = req.user?.id ?? req.user?.userId ?? req.user?.user_id;
    
    if (!companyId) {
      return res.status(401).json({ error: 'Empresa não identificada' });
    }

    const totems = await devicesService.listTotems({
      companyId: String(companyId),
      ownerUserId: actorUserId != null ? String(actorUserId) : undefined,
      role,
    });

    // Segurança: activationCode só pode ser visto por master_admin.
    if (role !== 'master_admin') {
      const redacted = (totems as any[]).map((t) => ({ ...t, activationCode: undefined }));
      return res.json(redacted);
    }

    return res.json(totems);
  } catch (error) {
    next(error);
  }
}
/**
 * GET /api/totems/:id
 * Busca um totem específico
 */
export async function getTotem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const companyId = req.user?.companyId;
    const role = String(req.user?.role || '');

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

    const totem = await devicesService.getTotem(id, companyId);

    // Segurança: activationCode só pode ser visto por master_admin.
    if (role !== 'master_admin') {
      return res.json({ ...(totem as any), activationCode: undefined });
    }

    return res.json(totem);
  } catch (error) {
    next(error);
  }
}
/**
 * POST /api/totems/:id/activation-code/reset
 * Reseta o código de ativação (somente master_admin)
 */
export async function resetTotemActivationCode(req: AuthenticatedRequest, res: Response, next: NextFunction) {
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

    const updated = await devicesService.resetTotemActivationCode(id, companyId);
    return res.json({ success: true, totem: updated });
  } catch (error) {
    next(error);
  }
}
/**
 * POST /api/totems/:id/device/unbind
 * Desvincula o deviceId do totem (company_admin/master_admin)
 */
export async function unbindTotemDevice(req: AuthenticatedRequest, res: Response, next: NextFunction) {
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

    const updated = await devicesService.unbindTotemDevice(id, companyId);
    return res.json({ success: true, totem: updated });
  } catch (error) {
    next(error);
  }
}
/**
 * POST /api/totems
 * Cria um novo totem
 */
export async function createTotem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const companyId = req.user?.companyId;

    if (!companyId) {
      return res.status(401).json({ error: 'Empresa não identificada' });
    }

    const actorUserId = req.user?.id ?? req.user?.userId ?? req.user?.user_id;
    const actorName = req.user?.username ?? req.user?.email;
    const actorRole = req.user?.role;
    const actorIp = (req.headers['x-forwarded-for'] as string) || req.ip;

    const totem = await devicesService.createTotem({
      ...req.body,
      companyId,
      actor: {
        userId: actorUserId != null ? String(actorUserId) : undefined,
        userName: actorName != null ? String(actorName) : undefined,
        role: actorRole != null ? String(actorRole) : undefined,
        ip: actorIp ? String(actorIp).split(',')[0].trim() : undefined,
      },
    });

    res.status(201).json(totem);
  } catch (error) {
    next(error);
  }
}
/**
 * PUT /api/totems/:id
 * Atualiza um totem
 */
export async function updateTotem(req: AuthenticatedRequest, res: Response, next: NextFunction) {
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

    const totem = await devicesService.updateTotem(id, companyId, req.body);
    res.json(totem);
  } catch (error) {
    next(error);
  }
}
/**
 * GET /api/totems/lifecycle/report
 * Relatório de eventos de criação/remoção de totems por empresa (datas/horários/usuário).
 */
export async function getTotemLifecycleReport(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const role = String(req.user?.role || '').trim().toLowerCase();
    const tokenCompanyId = String(req.user?.companyId || '').trim();
    const queryCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : '';
    const companyId = ['superadmin', 'super_admin', 'master_admin'].includes(role) && queryCompanyId ? queryCompanyId : tokenCompanyId;

    if (!companyId) {
      return res.status(401).json({ error: 'Empresa não identificada' });
    }

    const fromRaw = typeof req.query.from === 'string' ? req.query.from.trim() : '';
    const toRaw = typeof req.query.to === 'string' ? req.query.to.trim() : '';
    const from = fromRaw ? new Date(fromRaw) : undefined;
    const to = toRaw ? new Date(toRaw) : undefined;

    const isValidDate = (d: any) => d instanceof Date && !Number.isNaN(d.getTime());

    if (from && !isValidDate(from)) return res.status(400).json({ error: 'from inválido (use ISO date)' });
    if (to && !isValidDate(to)) return res.status(400).json({ error: 'to inválido (use ISO date)' });

    const report = await devicesService.getTotemLifecycleReport({
      companyId,
      from: from && isValidDate(from) ? from : undefined,
      to: to && isValidDate(to) ? to : undefined,
    });

    return res.json(report);
  } catch (error) {
    next(error);
  }
}
/**
 * PATCH /api/totems/:id/status
 * Atualiza status de um totem
 */
export async function updateTotemStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { status } = req.body;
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

    if (!['online', 'offline', 'maintenance'].includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const totem = await devicesService.updateTotemStatus(id, companyId, status);
    res.json(totem);
  } catch (error) {
    next(error);
  }
}
/**
 * PUT /api/totems/:id/config
 * Atualiza configuração de um totem
 */
export async function updateTotemConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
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

    const config = await devicesService.updateTotemConfig(id, companyId, req.body);
    res.json(config);
  } catch (error) {
    next(error);
  }
}
/**
 * GET /api/totems/stats
 * Obtém estatísticas dos totems
 */
export async function getTotemStats(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const companyId = req.user?.companyId;

    if (!companyId) {
      return res.status(401).json({ error: 'Empresa não identificada' });
    }

    const stats = await devicesService.getTotemStats(companyId);
    res.json(stats);
  } catch (error) {
    next(error);
  }
}
