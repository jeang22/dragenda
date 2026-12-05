import { type AuthenticatedRequest } from '../middlewares/auth';
import { Response, NextFunction } from 'express';
import { normalizeRoleName } from '../utils/roles';
import { appLogger } from '../infra/logger';

export const superadminOnly = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const role = normalizeRoleName(req.user?.role);
  if (role !== 'superadmin') {
    return res.status(403).json({ success: false, message: 'Acesso negado. Apenas SuperAdmin.' });
  }
  if (req.user) req.user.role = role;
  return next();
};
export function logTotemMediaUpload(type: string, payload: Record<string, unknown>) {
  try {
    appLogger.log(JSON.stringify({ type, scope: 'totem_media_upload', timestamp: new Date().toISOString(), ...payload }));
  } catch {
    // ignore logging failures
  }
}
export function buildUploadErrorResponse(error: any) {
  const code = String(error?.code || '').trim();
  if (code === 'RequestTimeTooSkewed') {
    return {
      status: 503,
      message:
        'Falha ao enviar para o armazenamento porque o relogio do servidor esta fora de sincronia. Sincronize a hora do servidor e tente novamente.',
    };
  }

  const status = Number(error?.statusCode || 500);
  return {
    status,
    message: error?.statusCode ? error.message : 'Erro ao salvar arquivo.',
  };
}
