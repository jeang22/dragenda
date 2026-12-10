import { Router, type Request, type Response, type NextFunction } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { endOfDayInAppTimeZone, startOfDayInAppTimeZone } from '../../config/timezone';
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { cacheDel, cacheGetJson, cacheSetJson } from '../../infra/cache';
import { totemBootstrapKey } from '../../infra/cacheKeys';
import { prisma } from '../../infra/prisma';
import { indexTotemForCompanyBootstrap } from '../totems/bootstrapCache';
import { env } from '../../config/env';
import { getDbPool } from '../../database';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { destroyR2Body, getObject } from '../../utils/r2Client';
import emailService from '../../services/email.service';
import {
  recordTotemHeartbeat,
  recordTotemHeartbeatWriteBehind,
} from '../totem-presence/totemPresence.service';
import { upsertAgendaClient } from '../agenda-crm/agendaCrm';
import { consumeAgendaStockForService } from '../agenda-stock/agendaStock';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import {
  requireTotemAccessToken,
  requireTotemRefreshToken,
  type TotemDeviceAuthenticatedRequest,
  type TotemDeviceTokenPayload as TotemDeviceTokenPayloadV2,
} from '../../middlewares/totemDeviceAuth';
import { createManagedRateLimit } from '../../infra/rateLimit';
import { appLogger } from '../../infra/logger';

export const publicTotemAuthRouter = Router();

const totemSessionLimiter = createManagedRateLimit({
  scope: 'auth_totem_session',
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: { message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

const TOTEM_BOOTSTRAP_SCHEMA_VERSION = 3;

function generateActivationCode(length: number = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

type TotemDeviceTokenPayload = {
  type: 'totem_device';
  kind?: 'access' | 'refresh';
  jti?: string;
  totemId: string;
  companyId: string;
  slug: string;
  deviceId: string;
  // compat (legado): tokens antigos carregavam activationCode
  activationCode?: string;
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

async function loadTotemForPublicAuth(params: { slug: string; companyId?: string }) {
  const slug = String(params.slug || '').trim();
  const companyId = String(params.companyId || '').trim();

  const totem = await prisma.totem.findFirst({
    where: {
      slug: { equals: slug, mode: 'insensitive' },
      ...(companyId ? { companyId } : {}),
    },
    include: {
      company: { select: { id: true, segment: true, active: true } },
      config: true,
    },
  });

  return totem;
}

function issueTotemDeviceToken(payload: Omit<TotemDeviceTokenPayload, 'type'>) {
  const accessTtl: SignOptions['expiresIn'] = (process.env.TOTEM_DEVICE_ACCESS_TTL || '15m') as any;
  const refreshTtl: SignOptions['expiresIn'] = (process.env.TOTEM_DEVICE_REFRESH_TTL || '30d') as any;

  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();

  const deviceToken = jwt.sign(
    { ...payload, type: 'totem_device', kind: 'access', jti: accessJti },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: accessTtl }
  );
  const refreshToken = jwt.sign(
    { ...payload, type: 'totem_device', kind: 'refresh', jti: refreshJti },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: refreshTtl }
  );

  return { deviceToken, refreshToken, refreshJti };
}

function decodeJwtExpSeconds(token: string): number | null {
  try {
    const decoded = jwt.decode(token) as any;
    const exp = decoded?.exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

async function revokeActiveRefreshTokensForDevice(params: { companyId: string; deviceId: string }) {
  const companyId = String(params.companyId || '').trim();
  const deviceId = String(params.deviceId || '').trim();
  if (!companyId || !deviceId) return;
  const pool = getDbPool();
  await pool.query(
    `UPDATE totem_device_refresh_tokens
     SET revoked_at = NOW()
     WHERE company_id = $1 AND device_id = $2 AND revoked_at IS NULL`,
    [companyId, deviceId]
  );
}

async function storeRefreshTokenJti(params: {
  companyId: string;
  totemId: string;
  slug: string;
  deviceId: string;
  jti: string;
  expiresAt: Date;
}) {
  const pool = getDbPool();
  await pool.query(
    `INSERT INTO totem_device_refresh_tokens
     (company_id, totem_id, slug, device_id, jti, expires_at, issued_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (jti) DO NOTHING`,
    [params.companyId, params.totemId, params.slug, params.deviceId, params.jti, params.expiresAt]
  );
}

async function rotateRefreshTokenJti(params: {
  oldJti: string | null;
  newJti: string;
  companyId: string;
  totemId: string;
  slug: string;
  deviceId: string;
  expiresAt: Date;
}) {
  const pool = getDbPool();

  if (params.oldJti) {
    const r = await pool.query(
      `SELECT id
       FROM totem_device_refresh_tokens
       WHERE jti = $1 AND company_id = $2 AND device_id = $3
         AND revoked_at IS NULL
         AND expires_at > NOW()
       LIMIT 1`,
      [params.oldJti, params.companyId, params.deviceId]
    );
    if ((r.rowCount ?? 0) === 0) {
      throw new Error('Refresh token inválido.');
    }

    await pool.query(
      `UPDATE totem_device_refresh_tokens
       SET revoked_at = NOW(), replaced_by_jti = $2, last_used_at = NOW()
       WHERE jti = $1`,
      [params.oldJti, params.newJti]
    );
  } else {
    // Legacy token: revoke any active sessions for this device.
    await revokeActiveRefreshTokensForDevice({ companyId: params.companyId, deviceId: params.deviceId });
  }

  await storeRefreshTokenJti({
    companyId: params.companyId,
    totemId: params.totemId,
    slug: params.slug,
    deviceId: params.deviceId,
    jti: params.newJti,
    expiresAt: params.expiresAt,
  });
}

async function issueTotemDeviceSession(params: { totem: any; deviceId: string; recoveredFromLockedBinding?: boolean }) {
  const totem = params.totem;
  const deviceId = String(params.deviceId || '').trim();
  const slugValue = String(totem?.slug || '').trim();
  if (!slugValue) return { status: 404 as const, body: { message: 'Totem não encontrado.' } };

  const tokenPayload = {
    totemId: totem.id,
    companyId: totem.companyId,
    slug: slugValue,
    deviceId,
  };

  const { deviceToken, refreshToken, refreshJti } = issueTotemDeviceToken(tokenPayload);

  try {
    const exp = decodeJwtExpSeconds(refreshToken);
    if (exp && refreshJti) {
      await revokeActiveRefreshTokensForDevice({ companyId: totem.companyId, deviceId });
      await storeRefreshTokenJti({
        companyId: totem.companyId,
        totemId: totem.id,
        slug: slugValue,
        deviceId,
        jti: refreshJti,
        expiresAt: new Date(exp * 1000),
      });
    }
  } catch {
    // Non-blocking: tokens still issued; DB migration might not be applied yet.
  }

  const rawSettings = (totem.config as any)?.settings ?? {};
  const override = String((rawSettings as any)?.runtimeSegment || (rawSettings as any)?.segment || '').trim();
  const runtimeSegment = override || totem.company?.segment || 'igreja';

  return {
    status: 200 as const,
    body: {
      deviceToken,
      refreshToken,
      segment: runtimeSegment,
      totemId: totem.id,
      companyId: totem.companyId,
      deviceId,
      recoveredFromLockedBinding: params.recoveredFromLockedBinding || undefined,
    },
  };
}

async function bindTotemToDeviceOrReject(params: {
  slug: string;
  companyId?: string;
  deviceId: string;
  recoverLockedSession?: boolean;
}) {
  const slug = String(params.slug || '').trim();
  const companyId = String(params.companyId || '').trim();
  const deviceId = String(params.deviceId || '').trim();

  const totem = await loadTotemForPublicAuth({ slug, companyId });
  if (!totem || !totem.slug) return { status: 404 as const, body: { message: 'Totem não encontrado.' } };
  if (!totem.company?.active) return { status: 403 as const, body: { message: 'Empresa desativada.' } };
  if (totem.status !== 'online') return { status: 403 as const, body: { message: 'Totem está offline no momento.' } };

  // Evita violação de unique(deviceId): se o deviceId já estiver vinculado a outro totem,
  // não tenta atualizar e retorna erro amigável.
  const totemAlreadyUsingDevice = await prisma.totem.findFirst({
    where: { deviceId },
    select: { id: true },
  });
  if (totemAlreadyUsingDevice && totemAlreadyUsingDevice.id !== totem.id) {
    return {
      status: 409 as const,
      body: { message: 'Este dispositivo já está vinculado a outro totem. Solicite ao admin para desvincular.' },
    };
  }

  // Vinculação: apenas 1 dispositivo por vez.
  if (totem.deviceId && totem.deviceId !== deviceId) {
    if (params.recoverLockedSession) {
      const recoveredDeviceId = String(totem.deviceId || '').trim();
      if (recoveredDeviceId) {
        appLogger.warn(JSON.stringify({
          type: 'TOTEM_LOCKED_SESSION_RECOVERY_GRANTED',
          scope: 'public_totem_auth',
          timestamp: new Date().toISOString(),
          totemId: totem.id,
          slug,
          companyId: totem.companyId,
          incomingDeviceId: deviceId,
          recoveredDeviceId,
        }));
        return issueTotemDeviceSession({ totem, deviceId: recoveredDeviceId, recoveredFromLockedBinding: true });
      }
    }

    return {
      status: 423 as const,
      body: { message: 'Totem já está vinculado a outro dispositivo. Solicite ao admin para desvincular.' },
    };
  }

  // Primeiro vínculo: grava deviceId.
  if (!totem.deviceId) {
    try {
      await prisma.totem.update({ where: { id: totem.id }, data: { deviceId, lastUpdate: new Date() } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return {
          status: 409 as const,
          body: { message: 'Este dispositivo já está vinculado a outro totem. Solicite ao admin para desvincular.' },
        };
      }
      throw err;
    }
  }

  return issueTotemDeviceSession({ totem, deviceId });
}

function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizePhoneDigits(raw: unknown) {
  return String(raw ?? '').replace(/\D+/g, '').trim();
}

async function ensureDefaultUniversalTicketTypes(companyId: string) {
  await prisma.universalQueueTicketType.createMany({
    data: [
      { companyId, code: 'N', label: 'Normal', enabled: true, isRoomBound: false, weight: 1 },
      { companyId, code: 'P', label: 'Prioridade', enabled: true, isRoomBound: false, weight: 1 },
      { companyId, code: 'R', label: 'Retorno', enabled: false, isRoomBound: true, weight: 0 },
    ],
    skipDuplicates: true,
  });
}

function formatLegacyTicketDisplay(typeCode: string, sequence: number) {
  return `${String(sequence).padStart(3, '0')}${String(typeCode || '').trim().toUpperCase()}`;
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function toBuffer(body: any): Promise<Buffer | null> {
  if (!body) return null;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body);
  if (typeof body?.pipe === 'function') {
    const chunks: Buffer[] = [];
    try {
      await new Promise<void>((resolve, reject) => {
        body.on('data', (chunk: any) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        body.on('end', () => resolve());
        body.on('error', (err: any) => reject(err));
      });
      return Buffer.concat(chunks);
    } finally {
      destroyR2Body(body);
    }
  }
  try {
    return Buffer.from(body);
  } catch {
    return null;
  }
}

async function requireTotemDeviceAuth(req: Request, res: Response, next: NextFunction) {
  return requireTotemAccessToken(req, res, next);
}

// POST /api/public/totems/refresh
publicTotemAuthRouter.post('/refresh', totemSessionLimiter, requireTotemRefreshToken, async (req: Request, res: Response) => {
  try {
    const decoded = (req as TotemDeviceAuthenticatedRequest).totemDevice as TotemDeviceTokenPayloadV2 | undefined;
    if (!decoded) return res.status(401).json({ message: 'Token inválido.' });

    // Ensure device is still bound to the totem (prevents refreshing stolen tokens after unbind).
    const totem = await prisma.totem.findFirst({
      where: {
        id: decoded.totemId,
        companyId: decoded.companyId,
        slug: { equals: decoded.slug, mode: 'insensitive' },
        deviceId: decoded.deviceId,
      },
      include: { company: { select: { segment: true, active: true } }, config: true },
    });
    if (!totem) return res.status(401).json({ message: 'Sessão inválida. Refaça a ativação.' });
    const slugValue = String((totem as any).slug || '').trim();
    if (!slugValue) return res.status(401).json({ message: 'Sessão inválida. Refaça a ativação.' });
    if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });

    const tokenPayload = {
      totemId: totem.id,
      companyId: totem.companyId,
      slug: slugValue,
      deviceId: decoded.deviceId,
    };

    const { deviceToken, refreshToken, refreshJti } = issueTotemDeviceToken(tokenPayload);
    const exp = decodeJwtExpSeconds(refreshToken);

    try {
      if (exp && refreshJti) {
        await rotateRefreshTokenJti({
          oldJti: decoded.jti || null,
          newJti: refreshJti,
          companyId: totem.companyId,
          totemId: totem.id,
          slug: slugValue,
          deviceId: decoded.deviceId,
          expiresAt: new Date(exp * 1000),
        });
      }
    } catch {
      return res.status(401).json({ message: 'Sessão expirada. Refaça a ativação.' });
    }

    return res.json({ deviceToken, refreshToken });
  } catch (e: any) {
    return res.status(500).json({ message: e?.message || 'Erro ao atualizar sessão' });
  }
});

// POST /api/public/totems/activate
publicTotemAuthRouter.post('/activate', totemSessionLimiter, async (req: Request, res: Response) => {
  const slug = String(req.body?.slug || '').trim();
  // Compat: activationCode não é mais usado.
  const deviceId = String(req.body?.deviceId || '').trim();
  const companyId = String(req.body?.companyId || '').trim();

  if (!slug || !deviceId) {
    return res.status(400).json({ message: 'slug e deviceId são obrigatórios.' });
  }

  const recoverLockedSession = req.body?.recoverLockedSession === true || req.query?.recoverLockedSession === '1';
  const out = await bindTotemToDeviceOrReject({ slug, companyId, deviceId, recoverLockedSession });
  return res.status(out.status).json(out.body);
});

// POST /api/public/totems/:slug/bind
// Novo contrato: sem activationCode. Vincula o totem ao primeiro deviceId (1 por vez).
publicTotemAuthRouter.post('/:slug/bind', totemSessionLimiter, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const companyId = String(req.body?.companyId || req.query?.companyId || '').trim();
  const deviceId = String(getDeviceId(req) || req.body?.deviceId || '').trim();

  if (!slug || !deviceId) {
    return res.status(400).json({ message: 'slug e X-Device-Id (ou deviceId) são obrigatórios.' });
  }

  const recoverLockedSession = req.body?.recoverLockedSession === true || req.query?.recoverLockedSession === '1';
  const out = await bindTotemToDeviceOrReject({ slug, companyId, deviceId, recoverLockedSession });
  return res.status(out.status).json(out.body);
});

// GET /api/public/totems/:slug/session
publicTotemAuthRouter.get('/:slug/session', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) {
    return res.status(400).json({ message: 'Slug inválido.' });
  }

  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) {
    return res.status(403).json({ message: 'Totem inválido.' });
  }

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    include: { company: { select: { id: true, segment: true, active: true } } },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }

  return res.json({
    ok: true,
    segment: totem.company.segment,
    totemId: totem.id,
    companyId: totem.companyId,
  });
});

// GET /api/public/totems/:slug/pages (secure)
publicTotemAuthRouter.get('/:slug/pages', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) {
    return res.status(400).json({ message: 'Slug inválido.' });
  }

  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) {
    return res.status(403).json({ message: 'Totem inválido.' });
  }

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      companyId: true,
      slug: true,
      deviceId: true,
      config: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }

  const pages = await prisma.totemPage.findMany({
    where: { totemId: totem.id, active: true },
    orderBy: { order: 'asc' },
  });

  return res.json({ pages, config: totem.config });
});

const agendaCheckInSchema = z.object({
  phone: z.any(),
  serviceKey: z.string().trim().max(120).optional().nullable(),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  customerName: z.string().trim().max(120).optional().nullable(),
  bookingId: z.string().trim().max(120).optional().nullable(),
});

const agendaCheckInLookupSchema = z.object({
  phone: z.any(),
});

async function getCompanySetting(companyId: string, settingKey: string) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey } },
    select: { configValue: true },
  });
  return row?.configValue as any;
}

async function listAgendaServicesFromSettings(companyId: string) {
  const raw = await getCompanySetting(companyId, 'agenda_services');
  return Array.isArray(raw) ? raw : [];
}

async function listAgendaProfessionalsFromSettings(companyId: string) {
  const raw = await getCompanySetting(companyId, 'agenda_professionals');
  return Array.isArray(raw) ? raw : [];
}

function normalizeLabelFromSettingItem(item: any, fallbackKey: string) {
  const label = String(item?.name || item?.label || item?.title || item?.nome || '').trim();
  return label || fallbackKey;
}

function startOfLocalDay(d = new Date()) {
  return startOfDayInAppTimeZone(d);
}

function endOfLocalDay(d = new Date()) {
  return endOfDayInAppTimeZone(d);
}

function isAgendaOrAvaliacaoSegment(segment: unknown) {
  const normalized = String(segment || '').trim().toLowerCase();
  return normalized === 'agenda' || normalized === 'avaliacao' || normalized === 'barbearia' || normalized === 'studio' || normalized === 'tatuagem';
}

// POST /api/public/totems/:slug/agenda/checkins/lookup (secure)
publicTotemAuthRouter.post('/:slug/agenda/checkins/lookup', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  const segment = String(totem.company?.segment || '').trim().toLowerCase();
  if (segment !== 'agenda' && segment !== 'barbearia' && segment !== 'studio' && segment !== 'tatuagem') {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaCheckInLookupSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const start = startOfLocalDay(new Date());
  const end = endOfLocalDay(new Date());

  // Pode haver mais de um agendamento no dia: escolhe o mais próximo do horário atual.
  const now = new Date();
  const todays = await prisma.agendaTotemBooking.findMany({
    where: {
      companyId: totem.companyId,
      phone,
      startsAt: { gte: start, lte: end },
    },
    orderBy: { startsAt: 'asc' },
    select: {
      id: true,
      customerName: true,
      startsAt: true,
      serviceKey: true,
      professionalKey: true,
    },
  });

  if (!todays.length) {
    return res.json({ success: true, found: false });
  }

  let chosen = todays[0];
  let bestDelta = Math.abs(chosen.startsAt.getTime() - now.getTime());
  for (const b of todays) {
    const delta = Math.abs(b.startsAt.getTime() - now.getTime());
    if (delta < bestDelta) {
      bestDelta = delta;
      chosen = b;
    }
  }

  const [services, professionals] = await Promise.all([
    listAgendaServicesFromSettings(totem.companyId),
    listAgendaProfessionalsFromSettings(totem.companyId),
  ]);

  const serviceKey = chosen.serviceKey ? String(chosen.serviceKey).trim() : '';
  const professionalKey = chosen.professionalKey ? String(chosen.professionalKey).trim() : '';

  const serviceItem = serviceKey ? services.find((s: any) => String(s?.id || s?.key || '').trim() === serviceKey) : null;
  const professionalItem = professionalKey
    ? professionals.find((p: any) => String(p?.id || p?.key || '').trim() === professionalKey)
    : null;

  return res.json({
    success: true,
    found: true,
    booking: {
      id: chosen.id,
      phone,
      customerName: chosen.customerName,
      startsAt: chosen.startsAt.toISOString(),
      serviceKey: serviceKey || null,
      serviceName: serviceKey ? normalizeLabelFromSettingItem(serviceItem, serviceKey) : null,
      professionalKey: professionalKey || null,
      professionalName: professionalKey ? normalizeLabelFromSettingItem(professionalItem, professionalKey) : null,
      totalToday: todays.length,
    },
  });
});

// POST /api/public/totems/:slug/agenda/checkins (secure)
publicTotemAuthRouter.post('/:slug/agenda/checkins', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      config: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  const segment = String(totem.company?.segment || '').trim().toLowerCase();
  if (segment !== 'agenda' && segment !== 'barbearia' && segment !== 'studio' && segment !== 'tatuagem') {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaCheckInSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const serviceKey = payload.serviceKey ? String(payload.serviceKey).trim() : null;
  const professionalKey = payload.professionalKey ? String(payload.professionalKey).trim() : null;
  const customerName = payload.customerName ? String(payload.customerName).trim() : null;
  const bookingId = payload.bookingId ? String(payload.bookingId).trim() : null;

  await ensureDefaultUniversalTicketTypes(totem.companyId);
  const type =
    (await prisma.universalQueueTicketType.findFirst({
      where: { companyId: totem.companyId, code: 'N', enabled: true },
      select: { id: true, code: true },
    })) ||
    (await prisma.universalQueueTicketType.findFirst({
      where: { companyId: totem.companyId, enabled: true },
      select: { id: true, code: true },
    }));

  if (!type) return res.status(409).json({ message: 'Não foi possível inicializar tipos de senha.' });

  const dateKey = getDateKey();

  const created = await prisma.$transaction(
    async (tx) => {
      const maxRow = await tx.universalQueueTicket.aggregate({
        where: { companyId: totem.companyId, dateKey },
        _max: { sequence: true },
      });
      const nextSequence = (maxRow._max.sequence ?? 0) + 1;

      const ticket = await tx.universalQueueTicket.create({
        data: {
          companyId: totem.companyId,
          dateKey,
          sequence: nextSequence,
          typeId: type.id,
          totemId: totem.id,
          serviceId: serviceKey,
          roomId: professionalKey,
          customerName,
        },
        select: { id: true, sequence: true },
      });

      const checkIn = await tx.agendaTotemCheckIn.create({
        data: {
          companyId: totem.companyId,
          totemId: totem.id,
          phone,
          serviceKey,
          professionalKey,
          universalQueueTicketId: ticket.id,
          metadata: {
            ...(customerName ? { customerName } : null),
            ...(bookingId ? { bookingId } : null),
          } as any,
        },
        select: { id: true },
      });

      await upsertAgendaClient(tx, {
        companyId: totem.companyId,
        phone,
        name: customerName,
        origin: 'totem_checkin',
        serviceKey,
        professionalKey,
        visitAt: new Date(),
      });

      return { ticket, checkIn };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );

  // best-effort: não bloqueia check-in se estoque estiver mal configurado
  if (serviceKey) {
    try {
      await prisma.$transaction(async (tx) => {
        await consumeAgendaStockForService(tx as any, {
          companyId: totem.companyId,
          serviceKey,
          meta: {
            origin: 'totem_checkin',
            checkInId: created.checkIn.id,
            professionalKey,
            phone,
          },
        });
      });
    } catch (e) {
      appLogger.warn('Agenda stock consumption failed (check-in).', e);
    }
  }

  return res.status(201).json({
    success: true,
    checkInId: created.checkIn.id,
    ticket: {
      id: created.ticket.id,
      display: formatLegacyTicketDisplay(type.code, created.ticket.sequence),
    },
  });
});

const agendaBookingSchema = z.object({
  phone: z.any(),
  serviceKey: z.string().trim().max(120).optional().nullable(),
  professionalKey: z.string().trim().max(120).optional().nullable(),
  startsAt: z.string().trim().min(1),
  customerName: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const agendaClientLookupSchema = z.object({
  phone: z.any(),
});

// POST /api/public/totems/:slug/agenda/clients/lookup (secure)
publicTotemAuthRouter.post('/:slug/agenda/clients/lookup', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  const segment = String(totem.company?.segment || '').trim().toLowerCase();
  if (segment !== 'agenda' && segment !== 'barbearia' && segment !== 'studio' && segment !== 'tatuagem') {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaClientLookupSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId: totem.companyId, settingKey: 'agenda_clients' } },
    select: { configValue: true, updatedAt: true },
  });

  const rawClients: any[] = Array.isArray(row?.configValue) ? (row!.configValue as any[]) : [];
  const found = rawClients.find((c) => normalizePhoneDigits((c as any)?.phone) === phone) || null;

  if (!found) {
    return res.json({ success: true, found: false, updatedAt: row?.updatedAt ?? null });
  }

  const name = found?.name != null ? String(found.name).trim() || null : null;
  const serviceHistory: any[] = Array.isArray(found?.serviceHistory) ? found.serviceHistory : [];
  const lastEvent = serviceHistory.length > 0 ? serviceHistory[serviceHistory.length - 1] : null;
  const lastServiceKey = lastEvent?.serviceKey != null ? String(lastEvent.serviceKey).trim() || null : null;
  const lastProfessionalKey = lastEvent?.professionalKey != null ? String(lastEvent.professionalKey).trim() || null : null;

  return res.json({
    success: true,
    found: true,
    updatedAt: row?.updatedAt ?? null,
    client: {
      phone,
      name,
      lastServiceKey,
      lastProfessionalKey,
    },
  });
});

// POST /api/public/totems/:slug/agenda/bookings (secure)
publicTotemAuthRouter.post('/:slug/agenda/bookings', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  const segment = String(totem.company?.segment || '').trim().toLowerCase();
  if (segment !== 'agenda' && segment !== 'barbearia' && segment !== 'studio' && segment !== 'tatuagem') {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaBookingSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const startsAt = new Date(String(payload.startsAt));
  if (Number.isNaN(startsAt.getTime())) {
    return res.status(400).json({ message: 'startsAt inválido.' });
  }

  const serviceKey = payload.serviceKey ? String(payload.serviceKey).trim() : null;
  const professionalKey = payload.professionalKey ? String(payload.professionalKey).trim() : null;
  const customerName = payload.customerName ? String(payload.customerName).trim() : null;
  const notes = payload.notes ? String(payload.notes).trim() : null;

  const result = await createAgendaBooking({
    companyId: totem.companyId,
    totemId: totem.id,
    phone,
    serviceKey,
    professionalKey,
    startsAt,
    customerName,
    notes,
    origin: 'totem_booking',
    metadata: { channel: 'totem' },
  });

  if (!result.ok && result.conflict) {
    return res.status(409).json({ message: 'Horário indisponível.' });
  }

  return res.status(201).json({ success: true, bookingId: result.ok ? result.bookingId : undefined });
});

const agendaReviewSchema = z.object({
  phone: z.any(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().nullable(),
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().max(120),
        type: z.enum(['nps_0_10', 'text']),
        prompt: z.string().trim().max(500),
        valueNumber: z.number().int().min(0).max(10).optional().nullable(),
        valueText: z.string().trim().max(2000).optional().nullable(),
      })
    )
    .optional()
    .nullable(),
  attendanceId: z.string().trim().max(120).optional().nullable(),
  bookingId: z.string().trim().max(120).optional().nullable(),
  serviceKey: z.string().trim().max(120).optional().nullable(),
  serviceKeys: z.array(z.string().trim().max(120)).optional().nullable(),
  professionalKey: z.string().trim().max(120).optional().nullable(),
});

const agendaReviewLookupSchema = z.object({
  phone: z.any(),
});

function safeIso(raw: any): string | null {
  const v = raw != null ? String(raw).trim() : '';
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeUniqueStrings(raw: unknown, max = 12) {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const it of raw) {
    const v = String(it || '').trim();
    if (!v) continue;
    if (out.includes(v)) continue;
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

async function listReviewAttendances(companyId: string) {
  const raw = await getCompanySetting(companyId, 'agenda_attendances');
  return Array.isArray(raw) ? raw : [];
}

// POST /api/public/totems/:slug/agenda/reviews/lookup (secure)
publicTotemAuthRouter.post('/:slug/agenda/reviews/lookup', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  if (!isAgendaOrAvaliacaoSegment(totem.company?.segment)) {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaReviewLookupSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const attendances: any[] = await listReviewAttendances(totem.companyId);

  const start = startOfLocalDay(new Date());
  const end = endOfLocalDay(new Date());
  const now = new Date();

  const candidates: Array<{
    id: string;
    bookingId: string;
    phone: string;
    customerName: string | null;
    scheduledAt: string | null;
    startedAt: string;
    endedAt: string | null;
    professionalKey: string | null;
    baseServiceKey: string | null;
    serviceKeys: string[];
    serviceNames: Array<{ serviceKey: string; name: string }>;
  }> = [];

  for (const a of attendances) {
    const aPhone = normalizePhoneDigits((a as any)?.phone);
    if (aPhone !== phone) continue;

    const id = String((a as any)?.id || '').trim();
    const bookingId = String((a as any)?.bookingId || '').trim();
    const startedAt = safeIso((a as any)?.startedAt);
    if (!id || !bookingId || !startedAt) continue;

    const scheduledAt = safeIso((a as any)?.scheduledAt);
    const atRaw = scheduledAt || startedAt;
    const at = new Date(atRaw);
    if (at < start || at > end) continue;

    const customerName = (a as any)?.customerName != null ? String((a as any).customerName).trim() || null : null;
    const professionalKey = (a as any)?.professionalKey != null ? String((a as any).professionalKey).trim() || null : null;
    const endedAt = safeIso((a as any)?.endedAt);

    const baseServiceKey = (a as any)?.baseService?.serviceKey != null ? String((a as any).baseService.serviceKey).trim() || null : null;
    const baseServiceName = (a as any)?.baseService?.name != null ? String((a as any).baseService.name).trim() : '';

    const extraServicesRaw: any[] = Array.isArray((a as any)?.extraServices) ? (a as any).extraServices : [];
    const extraServices = extraServicesRaw
      .map((s) => {
        const sk = s?.serviceKey != null ? String(s.serviceKey).trim() : '';
        const nm = s?.name != null ? String(s.name).trim() : '';
        if (!sk) return null;
        return { serviceKey: sk, name: nm || sk };
      })
      .filter(Boolean) as Array<{ serviceKey: string; name: string }>;

    const serviceNames: Array<{ serviceKey: string; name: string }> = [];
    if (baseServiceKey) {
      serviceNames.push({ serviceKey: baseServiceKey, name: baseServiceName || baseServiceKey });
    }
    for (const s of extraServices) {
      if (!serviceNames.some((x) => x.serviceKey === s.serviceKey)) serviceNames.push(s);
    }

    const serviceKeys = normalizeUniqueStrings(serviceNames.map((s) => s.serviceKey), 20);

    candidates.push({
      id,
      bookingId,
      phone,
      customerName,
      scheduledAt,
      startedAt,
      endedAt,
      professionalKey,
      baseServiceKey,
      serviceKeys,
      serviceNames,
    });
  }

  if (!candidates.length) {
    return res.json({ success: true, found: false });
  }

  let chosen = candidates[0];
  let bestDelta = Math.abs(new Date(chosen.scheduledAt || chosen.startedAt).getTime() - now.getTime());
  for (const c of candidates) {
    const delta = Math.abs(new Date(c.scheduledAt || c.startedAt).getTime() - now.getTime());
    if (delta < bestDelta) {
      bestDelta = delta;
      chosen = c;
    }
  }

  const [services, professionals] = await Promise.all([
    listAgendaServicesFromSettings(totem.companyId),
    listAgendaProfessionalsFromSettings(totem.companyId),
  ]);

  const professionalName = chosen.professionalKey
    ? (() => {
        const p = professionals.find((x: any) => String(x?.id || x?.key || '').trim() === chosen.professionalKey);
        return normalizeLabelFromSettingItem(p, chosen.professionalKey!);
      })()
    : null;

  const serviceLines = chosen.serviceNames.map((s) => {
    const item = services.find((x: any) => String(x?.id || x?.key || '').trim() === s.serviceKey);
    return { serviceKey: s.serviceKey, name: item ? normalizeLabelFromSettingItem(item, s.serviceKey) : s.name };
  });

  return res.json({
    success: true,
    found: true,
    attendance: {
      id: chosen.id,
      bookingId: chosen.bookingId,
      phone,
      customerName: chosen.customerName,
      scheduledAt: chosen.scheduledAt,
      startedAt: chosen.startedAt,
      endedAt: chosen.endedAt,
      professionalKey: chosen.professionalKey,
      professionalName,
      services: serviceLines,
      totalToday: candidates.length,
    },
  });
});

// POST /api/public/totems/:slug/agenda/reviews (secure)
publicTotemAuthRouter.post('/:slug/agenda/reviews', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) return res.status(400).json({ message: 'Slug inválido.' });
  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) return res.status(403).json({ message: 'Totem inválido.' });

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      deviceId: true,
      companyId: true,
      config: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }
  if (decoded.companyId !== totem.companyId) return res.status(403).json({ message: 'Empresa inválida.' });
  if (!isAgendaOrAvaliacaoSegment(totem.company?.segment)) {
    return res.status(403).json({ message: 'Segmento inválido.' });
  }

  const payload = agendaReviewSchema.parse(req.body);
  const phone = normalizePhoneDigits(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return res.status(400).json({ message: 'Telefone inválido.' });
  }

  const attendanceId = payload.attendanceId != null ? String(payload.attendanceId).trim() : '';
  const bookingIdInput = payload.bookingId != null ? String(payload.bookingId).trim() : '';
  const professionalKeyInput = payload.professionalKey != null ? String(payload.professionalKey).trim() : '';
  const serviceKeyInput = payload.serviceKey != null ? String(payload.serviceKey).trim() : '';
  const serviceKeysInput = normalizeUniqueStrings(payload.serviceKeys, 20);

  let bookingId = bookingIdInput || null;
  let professionalKey = professionalKeyInput || null;
  let serviceKey = serviceKeyInput || null;
  let serviceKeys = serviceKeysInput.length > 0 ? serviceKeysInput : null;

  // Se vier attendanceId, tenta enriquecer/vincular a partir do atendimento salvo em agenda_attendances.
  if (attendanceId) {
    try {
      const attendances: any[] = await listReviewAttendances(totem.companyId);
      const a = attendances.find((x) => String((x as any)?.id || '').trim() === attendanceId) || null;
      if (a) {
        const bId = String((a as any)?.bookingId || '').trim();
        if (!bookingId && bId) bookingId = bId;

        const pKey = (a as any)?.professionalKey != null ? String((a as any).professionalKey).trim() : '';
        if (!professionalKey && pKey) professionalKey = pKey;

        const baseKey = (a as any)?.baseService?.serviceKey != null ? String((a as any).baseService.serviceKey).trim() : '';
        if (!serviceKey && baseKey) serviceKey = baseKey;

        if (!serviceKeys) {
          const extra: any[] = Array.isArray((a as any)?.extraServices) ? (a as any).extraServices : [];
          const keys = normalizeUniqueStrings([baseKey, ...extra.map((s) => String(s?.serviceKey || '').trim())], 20);
          serviceKeys = keys.length > 0 ? keys : null;
        }
      }
    } catch {
      // best-effort
    }
  }

  const googleReviewUrlRaw = String(((totem.config as any)?.settings?.agenda || {})?.googleReviewUrl || '').trim();
  const googleReviewUrl = googleReviewUrlRaw ? googleReviewUrlRaw : null;
  let redirected = payload.rating >= 4 && !!googleReviewUrl;

  // Não re-gerar/redirecionar se este cliente já foi direcionado antes.
  if (redirected) {
    const already = await prisma.agendaTotemReview.findFirst({
      where: { companyId: totem.companyId, phone, redirectedToGoogle: true },
      select: { id: true },
    });
    if (already) redirected = false;
  }

  const review = await prisma.agendaTotemReview.create({
    data: {
      companyId: totem.companyId,
      totemId: totem.id,
      phone,
      rating: payload.rating,
      comment: payload.comment ? String(payload.comment).trim() : null,
      redirectedToGoogle: redirected,

      attendanceId: attendanceId || null,
      bookingId,
      serviceKey,
      professionalKey,
      origin: 'totem',

      metadata: {
        ...(serviceKeys ? { serviceKeys } : null),
        ...(Array.isArray(payload.answers) && payload.answers.length
          ? {
              answers: payload.answers.map((a) => ({
                questionId: String(a.questionId).trim(),
                type: a.type,
                prompt: String(a.prompt).trim(),
                valueNumber: a.valueNumber == null ? null : Number(a.valueNumber),
                valueText: a.valueText == null ? null : String(a.valueText).trim(),
              })),
            }
          : null),
      } as any,
    },
    select: { id: true },
  });

  try {
    await prisma.$transaction(async (tx) => {
      await upsertAgendaClient(tx, {
        companyId: totem.companyId,
        phone,
        origin: 'totem_review',
        serviceKey,
        professionalKey,
        review: {
          rating: payload.rating,
          comment: payload.comment ? String(payload.comment).trim() : null,
        },
      });
    });
  } catch (e) {
    appLogger.error('[AGENDA_CRM] Falha ao atualizar cliente (review):', e);
  }

  return res.status(201).json({
    success: true,
    reviewId: review.id,
    googleReviewUrl: redirected ? googleReviewUrl : null,
  });
});

function normalizeMediaUrl(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) return value;
  return '';
}

function extractMediaUrlsFromConfig(config: any): string[] {
  const urls: string[] = [];
  const idle = config?.settings?.idleScreen || {};

  const playlist = Array.isArray(idle?.playlist) ? idle.playlist : [];
  for (const item of playlist) urls.push(normalizeMediaUrl(item?.url || item?.src));

  const campaigns = Array.isArray(idle?.campaigns) ? idle.campaigns : [];
  for (const c of campaigns) {
    const media = Array.isArray(c?.media) ? c.media : [];
    for (const item of media) urls.push(normalizeMediaUrl(item?.url || item?.src));
    if (c?.audio?.url) urls.push(normalizeMediaUrl(c.audio.url));
  }

  const bg = idle?.backgroundMusic || {};
  urls.push(normalizeMediaUrl(bg?.url || bg?.src));

  return Array.from(new Set(urls.filter(Boolean)));
}

function collectMediaUrlsFromJson(value: any, out = new Set<string>()) {
  if (!value || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    for (const item of value) collectMediaUrlsFromJson(item, out);
    return out;
  }

  for (const key of ['url', 'src', 'mediaUrl', 'backgroundImage', 'backgroundVideo', 'logoUrl', 'logo', 'audioUrl']) {
    const raw = value?.[key];
    if (typeof raw === 'string') {
      const normalized = normalizeMediaUrl(raw);
      if (normalized) out.add(normalized);
    }
  }

  for (const child of Object.values(value)) collectMediaUrlsFromJson(child, out);
  return out;
}

export function extractBootstrapMediaUrls(config: any, pages: any[]) {
  const urls = new Set<string>(extractMediaUrlsFromConfig(config));
  collectMediaUrlsFromJson(config, urls);
  collectMediaUrlsFromJson(pages, urls);
  return Array.from(urls).filter(Boolean).sort();
}

export function extractBootstrapMediaFingerprint(config: any, pages: any[]) {
  const idle = config?.settings?.idleScreen || {};
  const mediaRelevantConfig = {
    idlePlaylist: Array.isArray(idle?.playlist) ? idle.playlist : [],
    idleCampaigns: Array.isArray(idle?.campaigns) ? idle.campaigns : [],
    backgroundMusic: idle?.backgroundMusic || null,
    mediaUrls: extractBootstrapMediaUrls(config, pages),
  };
  const pageMedia = (Array.isArray(pages) ? pages : []).map((page: any) => ({
    id: page?.id || null,
    type: page?.type || null,
    active: page?.active !== false,
    order: page?.order ?? null,
    mediaUrls: Array.from(collectMediaUrlsFromJson(page?.config || {})).sort(),
  }));
  return { mediaRelevantConfig, pageMedia };
}

export function buildClinicQueueBootstrapData(metadata: any, ticketTypes: any[]) {
  const clinicQueueConfig = ((metadata || {})?.clinicQueueConfig || {}) as Record<string, any>;
  const services = Array.isArray(clinicQueueConfig.services) ? clinicQueueConfig.services : [];
  const rooms = Array.isArray(clinicQueueConfig.rooms) ? clinicQueueConfig.rooms : [];
  const groups = Array.isArray(clinicQueueConfig.groups) ? clinicQueueConfig.groups : [];
  const tvConfig = clinicQueueConfig.tvConfig || null;
  const sessionSchedule = clinicQueueConfig.sessionSchedule || null;
  const limitsConfig = {
    services: services.map((service: any) => ({
      id: String(service?.id || '').trim(),
      dailyLimit: service?.dailyLimit ?? null,
      availableWeekdays: Array.isArray(service?.availableWeekdays) ? service.availableWeekdays : [],
      disabledOnDateKey: service?.disabledOnDateKey ?? null,
    })),
  };
  const priorityRules = {
    ticketTypes: ticketTypes.map((type: any) => ({
      id: type.id,
      code: type.code,
      enabled: type.enabled,
      isRoomBound: type.isRoomBound,
      weight: type.weight,
    })),
  };

  return {
    queueConfig: clinicQueueConfig,
    services,
    ticketTypes,
    rooms,
    groups,
    tvConfig,
    sessionSchedule,
    priorityRules,
    limitsConfig,
  };
}

export function sha1(input: string) {
  return crypto.createHash('sha1').update(input).digest('hex');
}

const TOTEM_BOOTSTRAP_DEBUG_LOG = process.env.TOTEM_BOOTSTRAP_DEBUG_LOG === 'true';

function logTotemBootstrap(type: string, payload: Record<string, unknown>) {
  if (!TOTEM_BOOTSTRAP_DEBUG_LOG) return;
  try {
    appLogger.log(JSON.stringify({ type, scope: 'totem_bootstrap', timestamp: new Date().toISOString(), ...payload }));
  } catch {
    // ignore logging failures
  }
}

function buildTotemBootstrapSourceFingerprint(input: {
  schemaVersion: number;
  totemUpdatedAt?: Date | string | null;
  configUpdatedAt?: Date | string | null;
  pageUpdatedAts?: Array<Date | string | null | undefined>;
  queueConfigFingerprint?: string | null;
}) {
  const latestPageUpdatedAt = (input.pageUpdatedAts || [])
    .map((value) => (value ? new Date(value).getTime() : 0))
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => b - a)[0] || 0;

  return sha1(JSON.stringify({
    schemaVersion: input.schemaVersion,
    totemUpdatedAt: input.totemUpdatedAt ? new Date(input.totemUpdatedAt).toISOString() : null,
    configUpdatedAt: input.configUpdatedAt ? new Date(input.configUpdatedAt).toISOString() : null,
    latestPageUpdatedAt: latestPageUpdatedAt ? new Date(latestPageUpdatedAt).toISOString() : null,
    queueConfigFingerprint: String(input.queueConfigFingerprint || ''),
  }));
}

function clientHasBootstrapVersions(req: Request, response: any) {
  const clientConfigVersion = String(req.header('X-Totem-Config-Version') || '').trim();
  const clientMediaVersion = String(req.header('X-Totem-Media-Version') || '').trim();
  const clientQueueVersion = String(req.header('X-Totem-Queue-Version') || '').trim();
  const clientBootstrapVersion = String(req.header('X-Totem-Bootstrap-Version') || '').trim();
  const configVersion = String(response?.configVersion || '').trim();
  const mediaVersion = String(response?.mediaVersion || '').trim();
  const queueVersion = String(response?.queueVersion || '').trim();
  const bootstrapVersion = String(response?.bootstrapVersion || '').trim();

  const matches =
    Boolean(clientConfigVersion && clientMediaVersion && configVersion && mediaVersion) &&
    clientConfigVersion === configVersion &&
    clientMediaVersion === mediaVersion &&
    (!clientQueueVersion || !queueVersion || clientQueueVersion === queueVersion) &&
    (!bootstrapVersion || Boolean(clientBootstrapVersion && clientBootstrapVersion === bootstrapVersion));

  logTotemBootstrap('TOTEM_304_COMPARE', {
    clientConfigVersion,
    clientMediaVersion,
    clientQueueVersion,
    clientBootstrapVersion,
    serverConfigVersion: configVersion,
    serverMediaVersion: mediaVersion,
    serverQueueVersion: queueVersion,
    serverBootstrapVersion: bootstrapVersion,
    matches,
  });

  return matches;
}

function sendBootstrapResponse(req: Request, res: Response, response: any) {
  const configVersion = String(response?.configVersion || '');
  const mediaVersion = String(response?.mediaVersion || '');
  const queueVersion = String(response?.queueVersion || '');
  const bootstrapVersion = String(response?.bootstrapVersion || '');
  if (configVersion) res.setHeader('X-Totem-Config-Version', configVersion);
  if (mediaVersion) res.setHeader('X-Totem-Media-Version', mediaVersion);
  if (queueVersion) res.setHeader('X-Totem-Queue-Version', queueVersion);
  if (bootstrapVersion) res.setHeader('X-Totem-Bootstrap-Version', bootstrapVersion);
  res.setHeader('Cache-Control', 'no-store');

  const can304 = clientHasBootstrapVersions(req, response);
  if (can304) {
    logTotemBootstrap('TOTEM_304_ALLOWED', { configVersion, mediaVersion, queueVersion, bootstrapVersion });
    return res.status(304).end();
  }

  logTotemBootstrap('TOTEM_304_BLOCKED_VERSION_CHANGED', { configVersion, mediaVersion, queueVersion, bootstrapVersion });

  return res.json(response);
}

// GET /api/public/totems/:slug/bootstrap (secure)
// Contrato universal para offline-first:
// - retorna payload + configVersion + mediaVersion
// - versões mudam somente quando conteúdo muda
publicTotemAuthRouter.get('/:slug/bootstrap', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) {
    return res.status(400).json({ message: 'Slug inválido.' });
  }

  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) {
    return res.status(403).json({ message: 'Totem inválido.' });
  }

  // 1) Validação mínima no DB (não usa Redis em fluxos críticos)
  const totemAuth = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      status: true,
      companyId: true,
      slug: true,
      deviceId: true,
      updatedAt: true,
      config: { select: { updatedAt: true } },
      pages: {
        where: { active: true },
        select: { updatedAt: true },
      },
      company: { select: { id: true, active: true, segment: true, metadata: true } },
    },
  });

  if (!totemAuth) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totemAuth.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totemAuth.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totemAuth.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }

  // 2) Cache Redis (infinito) para o payload do bootstrap.
  //    Não duplica o cache do totem: só elimina carga repetida no DB.
  const cacheKey = totemBootstrapKey(totemAuth.id);
  const currentSourceFingerprint = buildTotemBootstrapSourceFingerprint({
    schemaVersion: TOTEM_BOOTSTRAP_SCHEMA_VERSION,
    totemUpdatedAt: totemAuth.updatedAt,
    configUpdatedAt: totemAuth.config?.updatedAt || null,
    pageUpdatedAts: (totemAuth.pages || []).map((page) => page.updatedAt),
    queueConfigFingerprint: sha1(JSON.stringify(((totemAuth.company as any)?.metadata || {})?.clinicQueueConfig || {})),
  });
  const cached = await cacheGetJson<any>(cacheKey);
  if (cached) {
    const payload = cached?.payload || {};
    const hasCompleteClinicallBootstrap =
      Number(cached?.schemaVersion || 0) >= TOTEM_BOOTSTRAP_SCHEMA_VERSION &&
      Array.isArray(payload?.services) &&
      Array.isArray(payload?.ticketTypes) &&
      payload?.queueConfig &&
      typeof payload.queueConfig === 'object';
    const sourceMatches =
      String(cached?.sourceFingerprint || '') &&
      String(cached?.sourceFingerprint || '') === currentSourceFingerprint;

    if (!hasCompleteClinicallBootstrap) {
      await cacheDel(cacheKey);
      logTotemBootstrap('REDIS_CONFIG_INVALIDATED', {
        totemId: totemAuth.id,
        companyId: totemAuth.companyId,
        reason: 'incomplete_clinicall_bootstrap',
      });
    } else if (!sourceMatches) {
      await cacheDel(cacheKey);
      logTotemBootstrap('REDIS_CONFIG_INVALIDATED', {
        totemId: totemAuth.id,
        companyId: totemAuth.companyId,
        reason: 'source_fingerprint_changed',
        cachedSourceFingerprint: String(cached?.sourceFingerprint || ''),
        currentSourceFingerprint,
      });
    } else {
      logTotemBootstrap('REDIS_CONFIG_HIT', {
        totemId: totemAuth.id,
        companyId: totemAuth.companyId,
        configVersion: String(cached?.configVersion || ''),
        mediaVersion: String(cached?.mediaVersion || ''),
        notModified: clientHasBootstrapVersions(req, cached),
      });
      return sendBootstrapResponse(req, res, cached);
    }
  }

  logTotemBootstrap('REDIS_CONFIG_MISS', { totemId: totemAuth.id, companyId: totemAuth.companyId });

  // 3) Cache miss: busca dados completos no DB
  const totem = await prisma.totem.findUnique({
    where: { id: totemAuth.id },
    select: {
      id: true,
      companyId: true,
      slug: true,
      config: true,
      company: { select: { id: true, segment: true, metadata: true } },
    },
  });

  if (!totem) return res.status(404).json({ message: 'Totem não encontrado.' });

  const pages = await prisma.totemPage.findMany({
    where: { totemId: totem.id, active: true },
    orderBy: { order: 'asc' },
  });

  // Totem de agenda não usa fila de senhas: o contrato do bootstrap segue o mesmo, com listas vazias.
  const ticketTypes: any[] = [];
  const queueData = buildClinicQueueBootstrapData((totem.company as any)?.metadata || {}, ticketTypes);
  const printConfig = ((totem.config as any)?.settings?.queue || {}) as Record<string, any>;

  const payload = {
    companyId: totem.companyId,
    totemId: totem.id,
    slug: totem.slug,
    segment: totem.company?.segment,
    config: totem.config,
    pages,
    services: queueData.services,
    ticketTypes: queueData.ticketTypes,
    queueConfig: queueData.queueConfig,
    rooms: queueData.rooms,
    groups: queueData.groups,
    priorityRules: queueData.priorityRules,
    limitsConfig: queueData.limitsConfig,
    priorities: queueData.priorityRules,
    layouts: null,
    printConfig,
    printer: printConfig,
  };

  const mediaUrls = extractBootstrapMediaUrls(totem.config, pages);
  const configVersion = sha1(JSON.stringify({
    config: totem.config,
    pages,
    queue: queueData,
    printConfig,
  }));
  const queueVersion = sha1(JSON.stringify(queueData));
  const mediaVersion = sha1(JSON.stringify(extractBootstrapMediaFingerprint(totem.config, pages)));
  const bootstrapVersion = sha1(JSON.stringify({ configVersion, mediaVersion, queueVersion }));

  const response = {
    schemaVersion: TOTEM_BOOTSTRAP_SCHEMA_VERSION,
    sourceFingerprint: currentSourceFingerprint,
    configVersion,
    mediaVersion,
    queueVersion,
    bootstrapVersion,
    payload,
    mediaUrls,
    generatedAt: new Date().toISOString(),
  };

  // 4) Persistência no Redis sem TTL (invalidação explícita nos endpoints de save)
  await cacheSetJson(cacheKey, response);
  await indexTotemForCompanyBootstrap(totem.companyId, totem.id);
  logTotemBootstrap('REDIS_CONFIG_STORED', {
    totemId: totem.id,
    companyId: totem.companyId,
    configVersion,
    mediaVersion,
    mediaCount: mediaUrls.length,
  });

  return sendBootstrapResponse(req, res, response);
});

const heartbeatSchema = z.object({
  // Em midias: idle/campaign atual
  activeCampaignId: z.string().trim().optional().nullable(),
  activeCampaignName: z.string().trim().max(200).optional().nullable(),
  activeMediaUrl: z.string().trim().max(2000).optional().nullable(),
  activeMediaType: z.string().trim().max(40).optional().nullable(),
  screenOn: z.boolean().optional().nullable(),
  audioEnabled: z.boolean().optional().nullable(),
  audioVolume: z.number().optional().nullable(),
  segment: z.string().trim().max(40).optional().nullable(),
  appVersion: z.string().trim().max(80).optional().nullable(),
  payloadHash: z.string().trim().max(200).optional().nullable(),
});

// POST /api/public/totems/:slug/heartbeat (secure)
publicTotemAuthRouter.post('/:slug/heartbeat', requireTotemDeviceAuth, async (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const decoded = (req as any).totemDevice as TotemDeviceTokenPayload;

  if (!slug || !decoded) {
    return res.status(400).json({ message: 'Slug inválido.' });
  }

  if (slug.toLowerCase() !== decoded.slug.toLowerCase()) {
    return res.status(403).json({ message: 'Totem inválido.' });
  }

  const totem = await prisma.totem.findUnique({
    where: { id: decoded.totemId },
    select: {
      id: true,
      companyId: true,
      slug: true,
      status: true,
      deviceId: true,
      company: { select: { id: true, active: true, segment: true } },
    },
  });

  if (!totem || !totem.slug) return res.status(401).json({ message: 'Sessão inválida.' });
  if (!totem.company?.active) return res.status(403).json({ message: 'Empresa desativada.' });
  if (totem.status !== 'online') return res.status(403).json({ message: 'Totem está offline no momento.' });

  const currentDeviceId = String(totem.deviceId || '').trim();
  if (!currentDeviceId || decoded.deviceId !== currentDeviceId) {
    return res.status(401).json({ message: 'Sessão expirada. Vincule o totem novamente.' });
  }

  const payload = heartbeatSchema.parse(req.body ?? {});
  const now = new Date();

  await recordTotemHeartbeatWriteBehind(prisma, {
    companyId: totem.companyId,
    totemId: totem.id,
    slug: totem.slug,
    deviceId: decoded.deviceId,
    now,
    screenOn: payload.screenOn ?? null,
    activeCampaignId: payload.activeCampaignId ?? null,
    activeCampaignName: payload.activeCampaignName ?? null,
    activeMediaUrl: payload.activeMediaUrl ?? null,
    activeMediaType: payload.activeMediaType ?? null,
    audioEnabled: payload.audioEnabled ?? null,
    audioVolume: payload.audioVolume ?? null,
    segment: payload.segment ?? totem.company.segment ?? null,
    appVersion: payload.appVersion ?? null,
    payloadHash: payload.payloadHash ?? null,
    tickIntervalSeconds: 5 * 60,
    tickSeconds: 5 * 60,
    // Write-behind defaults: flush a cada 5 min e TTL suficiente pra não "flapar".
    ttlSeconds: 90,
    flushIntervalSeconds: 5 * 60,
  });

  return res.json({ ok: true, at: now.toISOString() });
});
