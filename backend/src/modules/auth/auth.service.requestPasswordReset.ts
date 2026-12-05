import { env } from '../../config/env';
import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { getDbPool } from '../../database';
import bcrypt from 'bcrypt';
import { AuthUser, RefreshSessionMeta } from './auth.service.types';

export function signToken(payload: Record<string, unknown>) {
  const expiresCfg = String((env as any)?.jwtExpiresIn || '').trim();
  const expiresKey = expiresCfg.toLowerCase();
  const disableExpiry = !expiresCfg || expiresKey === 'never' || expiresKey === 'none' || expiresKey === '0';
  const expiresIn = disableExpiry ? '12h' : expiresCfg;
  const options: SignOptions = { algorithm: 'HS256', expiresIn: expiresIn as any };
  return jwt.sign(payload, env.jwtSecret, options);
}
export function base64Url(input: Buffer) {
  return input
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}
export function sha256Hex(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}
export function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
export function stripJwtRuntimeClaims(payload: Record<string, unknown>) {
  const next = { ...payload };
  delete (next as any).iat;
  delete (next as any).exp;
  delete (next as any).nbf;
  return next;
}
export const REFRESH_TOKEN_TTL_DAYS = 365;
export async function issueRefreshTokenForAccessToken(accessToken: string, meta?: RefreshSessionMeta) {
  const normalizedToken = String(accessToken || '').trim();
  if (!normalizedToken) {
    throw new Error('Token inválido.');
  }

  const decoded = jwt.verify(normalizedToken, env.jwtSecret, { algorithms: ['HS256'] }) as Record<string, unknown>;
  const tokenPayload = stripJwtRuntimeClaims(decoded || {});
  const refreshToken = base64Url(crypto.randomBytes(48));
  const tokenHash = sha256Hex(refreshToken);
  const now = new Date();
  const expiresAt = addDays(now, REFRESH_TOKEN_TTL_DAYS);

  const userId = String((tokenPayload as any).userId || (tokenPayload as any).user_id || (tokenPayload as any).id || '').trim() || null;
  const companyId = String((tokenPayload as any).companyId || (tokenPayload as any).company_id || '').trim() || null;
  const role = String((tokenPayload as any).role || '').trim().toLowerCase() || null;
  const module = String((tokenPayload as any).module || (tokenPayload as any).segment || '').trim().toLowerCase() || null;

  const pool = getDbPool();
  await pool.query(
    `INSERT INTO auth_refresh_tokens
      (token_hash, token_payload, user_id, company_id, role, module, expires_at, request_ip, user_agent)
     VALUES
      ($1, $2::jsonb, $3, $4, $5, $6, $7, $8, $9)`,
    [
      tokenHash,
      JSON.stringify(tokenPayload),
      userId,
      companyId,
      role,
      module,
      expiresAt,
      String(meta?.ip || '').trim() || null,
      String(meta?.userAgent || '').trim() || null,
    ]
  );

  return { refreshToken, refreshTokenExpiresAt: expiresAt.toISOString() };
}
export async function rotateRefreshToken(refreshToken: string, meta?: RefreshSessionMeta) {
  const normalizedToken = String(refreshToken || '').trim();
  if (!normalizedToken) {
    throw new Error('Sessão inválida.');
  }

  const tokenHash = sha256Hex(normalizedToken);
  const pool = getDbPool();

  const result = await pool.query<{
    id: string;
    token_payload: Record<string, unknown> | string;
    expires_at: Date | string;
    revoked_at: Date | string | null;
  }>(
    `SELECT id, token_payload, expires_at, revoked_at
     FROM auth_refresh_tokens
     WHERE token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );

  const row = result.rows[0];
  if (!row || row.revoked_at) {
    throw new Error('Sessão expirada.');
  }

  const expiresAt = new Date(row.expires_at);
  if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
    await pool.query('UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [tokenHash]);
    throw new Error('Sessão expirada.');
  }

  const tokenPayload =
    typeof row.token_payload === 'string'
      ? JSON.parse(row.token_payload)
      : row.token_payload;

  const newAccessToken = signToken(stripJwtRuntimeClaims(tokenPayload || {}));
  const nextRefresh = await issueRefreshTokenForAccessToken(newAccessToken, meta);

  await pool.query(
    `UPDATE auth_refresh_tokens
     SET revoked_at = NOW(), last_used_at = NOW(), replaced_by_token_hash = $2
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash, sha256Hex(nextRefresh.refreshToken)]
  );

  return {
    token: newAccessToken,
    refreshToken: nextRefresh.refreshToken,
    refreshTokenExpiresAt: nextRefresh.refreshTokenExpiresAt,
  };
}
export async function revokeRefreshToken(refreshToken: string) {
  const normalizedToken = String(refreshToken || '').trim();
  if (!normalizedToken) return { ok: true };
  const pool = getDbPool();
  await pool.query('UPDATE auth_refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL', [
    sha256Hex(normalizedToken),
  ]);
  return { ok: true };
}
export function normalizePublicBaseUrl(raw: string) {
  const base = String(raw || '').trim().replace(/\/$/, '');
  return base || 'http://localhost:5173';
}
export function buildResetPasswordLink(token: string) {
  const base = normalizePublicBaseUrl(env.vitePublicUrl);
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}
export function isBcryptHash(value: string) {
  const v = String(value || '');
  return v.startsWith('$2a$') || v.startsWith('$2b$') || v.startsWith('$2y$');
}
export async function comparePassword(password: string, storedPassword: string) {
  const hash = String(storedPassword || '');
  if (!hash) return false;

  // Hardening: nunca aceitar senha em texto puro.
  // Se houver legado em plaintext, deve ser migrado com reset/hashing seguro.
  if (!isBcryptHash(hash)) {
    return false;
  }

  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}
export async function loginCompanyUser(companyId: string, username: string, password: string) {
  const normalizedCompanyId = String(companyId || '').trim();
  const normalizedUsername = String(username || '').trim();

  const pool = getDbPool();
  const companyResult = await pool.query('SELECT id, active, segment FROM "Company" WHERE id = $1', [normalizedCompanyId]);
  if (companyResult.rows.length === 0) {
    throw new Error('Empresa não encontrada.');
  }

  const companyRow = companyResult.rows[0];
  if (companyRow.active === false) {
    throw new Error('Empresa desativada.');
  }

  const userResult = await pool.query(
    'SELECT id, email, name, password_hash, role, module, active, force_password_change FROM "User" WHERE "company_id" = $1 AND LOWER(email) = LOWER($2) LIMIT 1',
    [normalizedCompanyId, normalizedUsername]
  );
  if (userResult.rows.length === 0) {
    throw new Error('Credenciais inválidas (usuário).');
  }

  const user = userResult.rows[0];
  if (user.active === false) {
    throw new Error('Conta desativada.');
  }
  const storedPassword: string = user.password_hash || '';

  if (storedPassword && !isBcryptHash(storedPassword)) {
    const err: any = new Error('Senha precisa ser redefinida.');
    err.code = 'PASSWORD_RESET_REQUIRED';
    throw err;
  }

  const passwordOk = await comparePassword(password, storedPassword);

  if (!passwordOk) {
    throw new Error('Credenciais inválidas (senha).');
  }

  const tokenPayload = {
    user_id: user.id,
    userId: user.id,
    username: user.email,
    role: user.role || 'admin',
    company_id: normalizedCompanyId,
    companyId: normalizedCompanyId,
    module: user.module || companyRow.segment,
    segment: companyRow.segment,
  };

  const token = signToken(tokenPayload);
  const safeUser: AuthUser = {
    id: user.id,
    name: user.name || null,
    email: user.email,
    username: user.email,
    role: user.role || 'admin',
    company: normalizedCompanyId,
    module: user.module || companyRow.segment,
    segment: companyRow.segment,
  };

  return { token, user: safeUser };
}
/// Emite um token de sessao normal para um usuario especifico, sem senha —
/// usado só pelo pareamento de device (guiche) iniciado por um admin já
/// autenticado: o device recebe um token idêntico ao que o usuário teria
/// obtido fazendo login manual com a própria senha.
export async function issueCompanyUserDeviceToken(companyId: string, userId: string) {
  const normalizedCompanyId = String(companyId || '').trim();
  const normalizedUserId = String(userId || '').trim();

  const pool = getDbPool();
  const companyResult = await pool.query('SELECT id, active, segment FROM "Company" WHERE id = $1', [normalizedCompanyId]);
  if (companyResult.rows.length === 0) {
    throw new Error('Empresa não encontrada.');
  }
  const companyRow = companyResult.rows[0];
  if (companyRow.active === false) {
    throw new Error('Empresa desativada.');
  }

  const userResult = await pool.query(
    'SELECT id, email, name, role, module, active FROM "User" WHERE "company_id" = $1 AND id = $2 LIMIT 1',
    [normalizedCompanyId, normalizedUserId]
  );
  if (userResult.rows.length === 0) {
    throw new Error('Usuário não encontrado nesta empresa.');
  }
  const user = userResult.rows[0];
  if (user.active === false) {
    throw new Error('Conta desativada.');
  }

  const tokenPayload = {
    user_id: user.id,
    userId: user.id,
    username: user.email,
    role: user.role || 'admin',
    company_id: normalizedCompanyId,
    companyId: normalizedCompanyId,
    module: user.module || companyRow.segment,
    segment: companyRow.segment,
  };

  const token = signToken(tokenPayload);
  const safeUser: AuthUser = {
    id: user.id,
    name: user.name || null,
    email: user.email,
    username: user.email,
    role: user.role || 'admin',
    company: normalizedCompanyId,
    module: user.module || companyRow.segment,
    segment: companyRow.segment,
  };

  return { token, user: safeUser };
}
