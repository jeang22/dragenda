import { Router } from 'express';
import { z } from 'zod';
import { authenticateToken, AuthenticatedRequest } from '../../middlewares/auth';
import emailService from '../../services/email.service';

import { prisma } from '../../infra/prisma';
import { incrementMetric, logJson } from '../../infra/observability';

const router = Router();

const MASKED_SECRET = '****';
const RELATIONAL_BARBER_KEYS = new Set([
  'agenda_stock_products',
  'agenda_stock_movements',
  'agenda_services',
  'agenda_professionals',
  'agenda_attendances',
]);

export function isRelationalBarberSettingKey(settingKey: string) {
  return RELATIONAL_BARBER_KEYS.has(String(settingKey || '').trim());
}

function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isEmptyPlainObject(value: any): boolean {
  return isPlainObject(value) && Object.keys(value).length === 0;
}

function maskR2Settings(value: any): any {
  if (!isPlainObject(value)) return value ?? {};
  const next = { ...value };
  if (typeof next.accessKeyId === 'string' && next.accessKeyId.trim()) next.accessKeyId = MASKED_SECRET;
  if (typeof next.secretAccessKey === 'string' && next.secretAccessKey.trim()) next.secretAccessKey = MASKED_SECRET;
  return next;
}

function maskGroqSettings(value: any): any {
  if (!isPlainObject(value)) return value ?? {};
  const next: any = { ...value };
  if (Array.isArray(next.apiKeys)) {
    next.apiKeys = next.apiKeys.map((k: any) => {
      const s = String(k || '').trim();
      return s ? MASKED_SECRET : '';
    }).filter((x: any) => String(x || '').trim());
  }
  return next;
}

function maskSmtpSettings(value: any): any {
  if (!isPlainObject(value)) return value ?? {};
  const next: any = { ...value };
  for (const key of ['password', 'pass']) {
    if (typeof next[key] === 'string' && next[key].trim()) next[key] = MASKED_SECRET;
  }
  if (isPlainObject(next.auth)) {
    next.auth = { ...next.auth };
    for (const key of ['password', 'pass']) {
      if (typeof next.auth[key] === 'string' && next.auth[key].trim()) next.auth[key] = MASKED_SECRET;
    }
  }
  return next;
}

function mergeGroqSettings(existing: any, incoming: any): any {
  if (isEmptyPlainObject(incoming)) return {};

  const base = isPlainObject(existing) ? existing : {};
  const patch = isPlainObject(incoming) ? incoming : {};
  const next: any = { ...base, ...patch };

  const existingKeys = Array.isArray(base.apiKeys) ? base.apiKeys.map((x: any) => String(x || '')) : [];
  const incomingKeys = Array.isArray(patch.apiKeys) ? patch.apiKeys.map((x: any) => String(x || '')) : undefined;
  if (incomingKeys) {
    const merged: string[] = [];
    for (let i = 0; i < incomingKeys.length; i++) {
      const raw = String(incomingKeys[i] || '').trim();
      if (!raw) continue;
      if (raw === MASKED_SECRET) {
        const prev = String(existingKeys[i] || '').trim();
        if (prev) merged.push(prev);
        continue;
      }
      merged.push(raw);
    }
    next.apiKeys = merged;
  }

  if (Array.isArray(next.models)) {
    next.models = next.models.map((x: any) => String(x || '').trim()).filter(Boolean);
  }

  return next;
}

function mergeR2Settings(existing: any, incoming: any): any {
  if (isEmptyPlainObject(incoming)) return {};

  const base = isPlainObject(existing) ? existing : {};
  const patch = isPlainObject(incoming) ? incoming : {};
  const next: any = { ...base, ...patch };

  if (patch.accessKeyId === MASKED_SECRET && typeof base.accessKeyId === 'string') {
    next.accessKeyId = base.accessKeyId;
  }
  if (patch.secretAccessKey === MASKED_SECRET && typeof base.secretAccessKey === 'string') {
    next.secretAccessKey = base.secretAccessKey;
  }

  return next;
}

function mergeSmtpSettings(existing: any, incoming: any): any {
  if (isEmptyPlainObject(incoming)) return {};

  const base = isPlainObject(existing) ? existing : {};
  const patch = isPlainObject(incoming) ? incoming : {};
  const next: any = { ...base, ...patch };

  for (const key of ['password', 'pass']) {
    if (patch[key] === MASKED_SECRET && typeof base[key] === 'string') {
      next[key] = base[key];
    }
  }

  if (isPlainObject(base.auth) || isPlainObject(patch.auth)) {
    next.auth = { ...(isPlainObject(base.auth) ? base.auth : {}), ...(isPlainObject(patch.auth) ? patch.auth : {}) };
    const baseAuth = isPlainObject(base.auth) ? base.auth : {};
    const patchAuth = isPlainObject(patch.auth) ? patch.auth : {};
    for (const key of ['password', 'pass']) {
      if (patchAuth[key] === MASKED_SECRET && typeof baseAuth[key] === 'string') {
        next.auth[key] = baseAuth[key];
      }
    }
  }

  return next;
}


function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const role = String(req.user?.role || '').trim().toLowerCase();
  const isGlobalAdmin = ['super_admin', 'superadmin', 'master_admin'].includes(role);

  // For global roles, allow companyId to be provided by the caller (ex: superadmin selecting a unit).
  // Frontend sends it via query param; we also accept header/body for flexibility.
  const fromQuery = String((req.query as any)?.companyId || '').trim();
  const fromHeader = String((req.headers as any)?.['x-company-id'] || '').trim();
  const fromBody = String((req.body as any)?.companyId || '').trim();
  const provided = fromQuery || fromHeader || fromBody;

  // If a global admin provides a companyId, honor it even if token carries one.
  if (isGlobalAdmin && provided) return provided;

  // Otherwise fall back to token scope (prevents cross-company tampering for non-global roles)
  const fromToken = String(req.user?.companyId || req.user?.company_id || '').trim();
  if (fromToken) return fromToken;

  const err = new Error('Usuário sem companyId no token');
  (err as any).statusCode = 401;
  throw err;
}

function canWrite(role: string, settingKey: string) {
  const normalizedRole = String(role || '').trim();
  const normalizedKey = String(settingKey || '').trim();

  // Full access roles (including sensitive settings like smtp/r2/groq)
  if (
    [
      'admin',
      'company_admin',
      'super_admin',
      'superadmin',
      'master_admin',
    ].includes(normalizedRole)
  ) {
    return true;
  }

  // Panel allows company_operator in agenda area; let them manage agenda_* settings only.
  if (normalizedRole === 'company_operator') {
    return normalizedKey.startsWith('agenda_');
  }

  return false;
}

const keySchema = z.string().trim().min(1).max(80).regex(/^[a-z0-9_\-]+$/i);

router.use(authenticateToken);

/**
 * GET /api/company/settings/:settingKey
 */
router.get('/:settingKey', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const settingKey = keySchema.parse(String(req.params.settingKey));

    const row = await prisma.companySetting.findUnique({
      where: { companyId_settingKey: { companyId, settingKey } },
      select: { configValue: true, updatedAt: true },
    });

    res.json({
      success: true,
      companyId,
      settingKey,
      value:
        settingKey === 'r2_settings'
          ? maskR2Settings(row?.configValue)
          : settingKey === 'groq_settings'
            ? maskGroqSettings(row?.configValue)
            : settingKey === 'smtp_settings'
              ? maskSmtpSettings(row?.configValue)
              : (row?.configValue ?? {}),
      updatedAt: row?.updatedAt ?? null,
    });
  } catch (error) {
    next(error);
  }
});

const upsertSchema = z.object({
  value: z.unknown().optional(),
});

/**
 * PUT /api/company/settings/:settingKey
 * Upsert de configValue.
 */
router.put('/:settingKey', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const role = String(req.user?.role || '');
    const settingKey = keySchema.parse(String(req.params.settingKey));

    if (!canWrite(role, settingKey)) {
      return res.status(403).json({ success: false, message: 'Acesso negado.' });
    }

    if (isRelationalBarberSettingKey(settingKey)) {
      incrementMetric('company_setting_relational_write_blocked', { companyId, settingKey, module: 'barber' });
      logJson('warn', 'company_setting_relational_write_blocked', {
        companyId,
        settingKey,
        role,
        reason: 'barber_phase3_relational_source_of_truth',
      });
      return res.status(409).json({
        success: false,
        message: 'This key is now relational and cannot be updated directly.',
        settingKey,
      });
    }

    const payload = upsertSchema.parse(req.body ?? {});
    const value = payload.value ?? {};

    let valueToSave: any = value;
    if (settingKey === 'r2_settings') {
      const existing = await prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey } },
        select: { configValue: true },
      });
      valueToSave = mergeR2Settings(existing?.configValue, value);
    }

    if (settingKey === 'groq_settings') {
      const existing = await prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey } },
        select: { configValue: true },
      });
      valueToSave = mergeGroqSettings(existing?.configValue, value);
    }

    if (settingKey === 'smtp_settings') {
      const existing = await prisma.companySetting.findUnique({
        where: { companyId_settingKey: { companyId, settingKey } },
        select: { configValue: true },
      });
      valueToSave = mergeSmtpSettings(existing?.configValue, value);
    }

    const row = await prisma.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey } },
      create: { companyId, settingKey, configValue: valueToSave as any },
      update: { configValue: valueToSave as any },
      select: { configValue: true, updatedAt: true },
    });

    if (settingKey === 'smtp_settings') {
      emailService.clearCompanyConfigCache(companyId);
    }

    res.json({
      success: true,
      companyId,
      settingKey,
      value:
        settingKey === 'r2_settings'
          ? maskR2Settings(row.configValue)
          : settingKey === 'groq_settings'
            ? maskGroqSettings(row.configValue)
            : settingKey === 'smtp_settings'
              ? maskSmtpSettings(row.configValue)
              : row.configValue,
      updatedAt: row.updatedAt,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
