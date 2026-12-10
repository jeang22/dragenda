import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../infra/prisma';
import { setRequestCompanyId } from '../infra/observability';
import { normalizeRoleName } from '../utils/roles';

export type AuthenticatedRequest = Request & {
  user?: {
    id?: string | number;
    userId?: string | number;
    user_id?: string | number;
    username?: string;
    email?: string;
    role: string;
    companyId?: string;
    company_id?: string;
    module?: string;
    via_module_auth?: boolean;
  };
};

function parseCookieHeader(raw: unknown): Record<string, string> {
  const cookies: Record<string, string> = {};
  String(raw || '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      const idx = part.indexOf('=');
      if (idx <= 0) return;
      const key = part.slice(0, idx).trim();
      const value = part.slice(idx + 1).trim();
      if (!key) return;
      try {
        cookies[key] = decodeURIComponent(value);
      } catch {
        cookies[key] = value;
      }
    });
  return cookies;
}

function isIsoDateString(value: unknown) {
  const v = String(value || '').trim();
  if (!v) return false;
  const d = new Date(v);
  return !Number.isNaN(d.getTime());
}

function getBillingSnapshot(metadata: any) {
  const meta = metadata && typeof metadata === 'object' ? metadata : {};
  const billing = meta.billing && typeof meta.billing === 'object' ? meta.billing : null;
  const publicSignup = meta.public_signup && typeof meta.public_signup === 'object' ? meta.public_signup : null;

  const hasBilling = !!billing;
  const hasPublicSignup = !!publicSignup;

  const trialEndsAt =
    (billing && isIsoDateString((billing as any).trialEndsAt) && String((billing as any).trialEndsAt)) ||
    (publicSignup && isIsoDateString((publicSignup as any).trialEndsAt) && String((publicSignup as any).trialEndsAt)) ||
    null;
  const activeUntil = billing && isIsoDateString((billing as any).activeUntil) ? String((billing as any).activeUntil) : null;
  const status = billing && typeof (billing as any).status === 'string' ? String((billing as any).status) : null;

  return { hasBilling, hasPublicSignup, status, trialEndsAt, activeUntil };
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export async function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const cookieToken = parseCookieHeader(req.headers.cookie).via_access;
  const token = cookieToken || header?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Token não fornecido.' });
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as AuthenticatedRequest['user'];
    // Normalize tenant scope claims (multi-tenant compatibility)
    if (decoded && typeof decoded === 'object') {
      const anyDecoded: any = decoded as any;
      if (!anyDecoded.companyId && anyDecoded.company_id) {
        anyDecoded.companyId = String(anyDecoded.company_id);
      }
    }
    req.user = decoded;
    setRequestCompanyId(req.user?.companyId || req.user?.company_id);

    // Billing enforcement: only for company-scoped users and only when billing metadata exists.
    // Always allow billing endpoints, so blocked users can pay.
    const originalUrl = String((req as any).originalUrl || req.url || '');
    if (originalUrl.startsWith('/api/billing')) {
      // Empresa bloqueada só lê o status (para ver o aviso); não paga nem reserva cupom.
      const billingCompanyId = String(req.user?.companyId || req.user?.company_id || '').trim();
      if (billingCompanyId && String(req.method || 'GET').toUpperCase() !== 'GET') {
        const c = await prisma.company.findUnique({ where: { id: billingCompanyId }, select: { active: true } }).catch(() => null);
        if (c?.active === false) {
          return res.status(403).json({ message: 'Empresa bloqueada. Fale com o suporte.', code: 'COMPANY_BLOCKED' });
        }
      }
      return next();
    }

    const role = String(req.user?.role || '').trim().toLowerCase();
    if (
      [
        'superadmin',
        'master_admin',
      ].includes(role)
    ) {
      return next();
    }

    const companyId = String(req.user?.companyId || req.user?.company_id || '').trim();
    if (!companyId) {
      return next();
    }

    try {
      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { metadata: true, active: true } });
      if (!company) {
        return next();
      }
      // Bloqueio pelo super admin derruba também sessões já abertas.
      if (company.active === false) {
        return res.status(403).json({ message: 'Empresa bloqueada. Fale com o suporte.', code: 'COMPANY_BLOCKED' });
      }

      const snapshot = getBillingSnapshot(company.metadata as any);
      // Only enforce for new SaaS companies (public signup or explicit billing metadata)
      if (!snapshot.hasBilling && !snapshot.hasPublicSignup) {
        return next();
      }

      const now = new Date();
      const trialEndsAtDate = snapshot.trialEndsAt ? new Date(snapshot.trialEndsAt) : null;
      const activeUntilDate = snapshot.activeUntil ? new Date(snapshot.activeUntil) : null;

      const trialOk = trialEndsAtDate ? trialEndsAtDate > now : false;

      // Regra SaaS: após vencer, mantém acesso por 3 dias (grace period).
      // Aplicamos tanto para trial quanto para assinatura paga (activeUntil).
      const trialGraceOk = trialEndsAtDate ? addDays(trialEndsAtDate, 3) > now : false;
      const activeOk = activeUntilDate ? addDays(activeUntilDate, 3) > now : false;

      if (trialOk || trialGraceOk || activeOk) {
        return next();
      }

      const hasTrial = !!trialEndsAtDate;
      const hasActive = !!activeUntilDate;
      const reason: 'trial_ended' | 'subscription_ended' | 'payment_required' = hasTrial
        ? 'trial_ended'
        : hasActive
          ? 'subscription_ended'
          : 'payment_required';

      const code = reason === 'trial_ended' ? 'TRIAL_ENDED' : 'PAYMENT_REQUIRED';
      const message =
        reason === 'trial_ended'
          ? 'Seu período de teste acabou. Para continuar usando o Studio Time, ative um plano.'
          : 'Pagamento necessário para continuar usando o painel.';

      return res.status(402).json({
        message,
        code,
        billing: {
          status: snapshot.status,
          trialEndsAt: snapshot.trialEndsAt,
          activeUntil: snapshot.activeUntil,
          accessOk: false,
          reason,
        },
      });
    } catch {
      // If billing check fails, do not block access.
      return next();
    }
  } catch (error) {
    return res.status(403).json({ message: 'Token inválido.' });
  }
}

export function authorizeCompanyAccess(paramName: string = 'companyId') {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const companyParam = String((req.params as any)?.[paramName] || '').trim();
    const scopedCompanyId = String(req.user?.companyId || req.user?.company_id || '').trim();

    if (!req.user) return res.status(401).json({ message: 'Não autenticado' });
    if (!companyParam) return res.status(400).json({ message: 'companyId inválido' });

    // Roles com escopo amplo (ex.: superadmin / master_admin)
    const role = normalizeRoleName(req.user.role);
    if (['superadmin', 'super_admin', 'master_admin', 'vendedor'].includes(role)) {
      return next();
    }

    if (!scopedCompanyId) {
      return res.status(403).json({ message: 'Usuário sem empresa vinculada' });
    }

    if (String(scopedCompanyId) !== String(companyParam)) {
      return res.status(403).json({ message: 'Acesso negado: empresa diferente' });
    }

    return next();
  };
}

export function authorizeRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const userRole = normalizeRoleName(req.user?.role);
    const allowedRoles = roles.map((role) => normalizeRoleName(role));
    if (!req.user || !allowedRoles.includes(userRole)) {
      return res.status(403).json({ message: 'Acesso negado.' });
    }
    req.user.role = userRole;
    next();
  };
}

export function authorizeModuleAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const moduleParam = String(req.params.module || '').trim().toLowerCase();
  if (!moduleParam) return next();

  const tokenModule = String(req.user?.module || '').trim().toLowerCase();
  if (!tokenModule || tokenModule !== moduleParam) {
    return res.status(403).json({ message: 'Acesso negado.' });
  }

  return next();
}
