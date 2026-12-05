import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export type TotemDeviceTokenPayload = {
  type: 'totem_device';
  kind?: 'access' | 'refresh';
  jti?: string;
  totemId: string;
  companyId: string;
  slug: string;
  deviceId: string;
  activationCode?: string;
};

export type TotemDeviceAuthenticatedRequest = Request & {
  totemDevice?: TotemDeviceTokenPayload;
};

function getBearerToken(req: Request) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : undefined;
  return token || undefined;
}

function getDeviceId(req: Request) {
  const raw = req.headers['x-device-id'];
  return typeof raw === 'string' ? raw.trim() : undefined;
}

function verifyTotemToken(req: Request, res: Response, next: NextFunction, expectedKind: 'access' | 'refresh') {
  const token = getBearerToken(req);
  const headerDeviceId = getDeviceId(req);

  if (!token) return res.status(401).json({ message: 'Token não fornecido.' });
  if (!headerDeviceId) return res.status(401).json({ message: 'X-Device-Id não fornecido.' });

  let decoded: TotemDeviceTokenPayload;
  try {
    decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as TotemDeviceTokenPayload;
  } catch {
    return res.status(401).json({ message: 'Token inválido.' });
  }

  if (!decoded || decoded.type !== 'totem_device') {
    return res.status(401).json({ message: 'Token inválido.' });
  }

  const exp = (decoded as any)?.exp;
  const hasExp = typeof exp === 'number' && Number.isFinite(exp);
  const hasKind = typeof decoded.kind === 'string' && (decoded.kind === 'access' || decoded.kind === 'refresh');

  // Access tokens must be v2: short-lived + explicit kind.
  if (expectedKind === 'access') {
    if (!hasExp || decoded.kind !== 'access') {
      return res.status(401).json({ message: 'Sessão expirada ou token legado. Refaça a ativação do totem.' });
    }
  }

  // Refresh tokens: allow legacy tokens (no exp/kind) only to migrate.
  if (expectedKind === 'refresh') {
    if (hasKind && decoded.kind !== 'refresh') {
      return res.status(401).json({ message: 'Token inválido.' });
    }
    if (hasKind) {
      if (!hasExp) return res.status(401).json({ message: 'Token expirado.' });
      if (!decoded.jti) return res.status(401).json({ message: 'Token inválido.' });
    }
  }

  if (decoded.deviceId !== headerDeviceId) {
    return res.status(401).json({ message: 'Dispositivo inválido.' });
  }

  (req as TotemDeviceAuthenticatedRequest).totemDevice = decoded;
  return next();
}

export function requireTotemAccessToken(req: Request, res: Response, next: NextFunction) {
  return verifyTotemToken(req, res, next, 'access');
}

export function requireTotemRefreshToken(req: Request, res: Response, next: NextFunction) {
  return verifyTotemToken(req, res, next, 'refresh');
}

export function hasTotemDeviceHeaders(req: Request) {
  const deviceId = getDeviceId(req);
  const token = getBearerToken(req);
  return Boolean(deviceId || token);
}
