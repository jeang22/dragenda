import { prisma } from '../../infra/prisma';
import crypto from 'crypto';
import { getDbPool } from '../../database';
import emailService from '../../services/email.service';
import bcrypt from 'bcrypt';
import { base64Url, buildResetPasswordLink, sha256Hex, signToken } from './auth.service.requestPasswordReset';
import { AuthUser } from './auth.service.types';

export async function requestPasswordReset(
  email: string,
  meta?: {
    ip?: string;
    userAgent?: string;
  }
) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return { ok: true };

  const user = await prisma.user.findFirst({
    where: {
      email: {
        equals: normalizedEmail,
        mode: 'insensitive',
      },
    },
    select: {
      id: true,
      email: true,
      active: true,
      companyId: true,
    },
  });

  // Não revelar se existe.
  if (!user || !user.active) {
    return { ok: true };
  }

  const rawToken = base64Url(crypto.randomBytes(32));
  const tokenHash = sha256Hex(rawToken);

  const pool = getDbPool();

  // Limpeza leve (best-effort)
  try {
    await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND (used_at IS NOT NULL OR expires_at < NOW())', [user.id]);
  } catch {
    // ignore
  }

  const expiresInMinutes = 30;
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, request_ip, user_agent)
     VALUES ($1, $2, NOW() + ($3::int * interval '1 minute'), $4, $5)`,
    [
      user.id,
      tokenHash,
      String(expiresInMinutes),
      String(meta?.ip || '').trim() || null,
      String(meta?.userAgent || '').trim() || null,
    ]
  );

  const link = buildResetPasswordLink(rawToken);
  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #111827;">
        <div style="max-width: 640px; margin: 0 auto; padding: 24px;">
          <h2 style="margin: 0 0 12px 0;">Redefinição de senha</h2>
          <p style="margin: 0 0 16px 0;">Recebemos uma solicitação para redefinir sua senha.</p>
          <p style="margin: 0 0 16px 0;">
            <a href="${link}" style="display:inline-block; padding: 12px 16px; background: #111827; color: #ffffff; text-decoration: none; border-radius: 8px;">Criar nova senha</a>
          </p>
          <p style="margin: 0 0 16px 0;">Ou copie e cole este link no navegador:</p>
          <p style="margin: 0 0 24px 0; word-break: break-all;">${link}</p>
          <p style="margin: 0; color: #6b7280; font-size: 12px;">Se você não solicitou, ignore este email. O link expira em ${expiresInMinutes} minutos.</p>
        </div>
      </body>
    </html>
  `;

  await emailService.sendEmail({
    to: user.email,
    subject: 'Redefinição de senha',
    html,
    companyId: user.companyId || undefined,
  });

  return { ok: true };
}
export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
  meta?: {
    ip?: string;
    userAgent?: string;
  }
) {
  const normalizedToken = String(token || '').trim();
  if (!normalizedToken) {
    throw new Error('Token inválido ou expirado.');
  }

  const tokenHash = sha256Hex(normalizedToken);
  const pool = getDbPool();

  const result = await pool.query<{
    user_id: string;
    expires_at: string;
    used_at: string | null;
  }>(
    `SELECT user_id, expires_at, used_at
     FROM password_reset_tokens
     WHERE token_hash = $1
     LIMIT 1`,
    [tokenHash]
  );

  if (result.rows.length === 0) {
    throw new Error('Token inválido ou expirado.');
  }

  const row = result.rows[0];
  if (row.used_at) {
    throw new Error('Token inválido ou expirado.');
  }

  const expiresAt = new Date(row.expires_at);
  if (!(expiresAt instanceof Date) || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now()) {
    throw new Error('Token inválido ou expirado.');
  }

  const user = await prisma.user.findUnique({
    where: { id: row.user_id },
    select: { id: true, active: true },
  });

  if (!user || !user.active) {
    throw new Error('Token inválido ou expirado.');
  }

  const hashedPassword = await bcrypt.hash(String(newPassword || ''), 10);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: hashedPassword,
      forcePasswordChange: false,
    },
  });

  // Marca token como usado + invalida outros tokens ativos do usuário.
  await pool.query(
    `UPDATE password_reset_tokens
     SET used_at = NOW(), request_ip = COALESCE(NULLIF(request_ip, ''), $2), user_agent = COALESCE(NULLIF(user_agent, ''), $3)
     WHERE token_hash = $1`,
    [tokenHash, String(meta?.ip || '').trim() || null, String(meta?.userAgent || '').trim() || null]
  );

  await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [user.id]);

  return { ok: true };
}
/**
 * Login para SuperAdmin
 */
export async function loginSuperAdmin(username: string, password: string) {
  const pool = getDbPool();

  const identifier = String(username || '').trim();
  const result = await pool.query(
    'SELECT id, username, email, password, active, scope FROM "SuperAdmin" WHERE LOWER(email) = LOWER($1) OR username = $1',
    [identifier]
  );

  if (result.rows.length === 0) {
    throw new Error('Credenciais inválidas.');
  }

  const admin = result.rows[0];

  if (!admin.active) {
    throw new Error('Conta desativada.');
  }

  const passwordOk = await bcrypt.compare(password, admin.password);
  if (!passwordOk) {
    throw new Error('Credenciais inválidas.');
  }

  // Atualizar último login
  await pool.query(
    'UPDATE "SuperAdmin" SET "lastLogin" = NOW() WHERE id = $1',
    [admin.id]
  );

  // scope='installer': conta restrita, so acessa o instalador de dispositivos
  // (pareamento QR em qualquer empresa) — nada mais no console de superadmin.
  // A role diferente de 'superadmin' ja basta: todo o resto do sistema checa
  // `role === 'superadmin'` estritamente, entao 'installer' fica de fora por
  // padrao de qualquer rota que nao adicione esse role explicitamente.
  const role = admin.scope === 'installer' ? 'installer' : 'superadmin';

  const tokenPayload = {
    userId: admin.id,
    username: admin.username,
    role,
  };

  const token = signToken(tokenPayload);
  const safeUser: AuthUser = {
    username: admin.username,
    email: admin.email,
    role,
  };

  return { token, user: safeUser };
}
/**
 * SuperAdmin pode acessar o painel de uma empresa informando companyId.
 * Regra: gera um token scoped na empresa (com company attaches) para uso do painel.
 */
export async function loginSuperAdminIntoCompany(companyId: string, username: string, password: string) {
  const normalizedCompanyId = String(companyId || '').trim();
  const normalizedIdentifier = String(username || '').trim();

  if (!normalizedCompanyId) {
    throw new Error('CompanyId é obrigatório.');
  }

  const pool = getDbPool();

  const companyResult = await pool.query('SELECT id, active, segment FROM "Company" WHERE id = $1', [normalizedCompanyId]);
  if (companyResult.rows.length === 0) {
    throw new Error('Empresa não encontrada.');
  }

  const companyRow = companyResult.rows[0];
  if (companyRow.active === false) {
    throw new Error('Empresa desativada.');
  }

  const result = await pool.query(
    'SELECT id, username, email, password, active FROM "SuperAdmin" WHERE LOWER(email) = LOWER($1) OR username = $1',
    [normalizedIdentifier]
  );

  if (result.rows.length === 0) {
    throw new Error('Credenciais inválidas.');
  }

  const admin = result.rows[0];
  if (!admin.active) {
    throw new Error('Conta desativada.');
  }

  const passwordOk = await bcrypt.compare(password, admin.password);
  if (!passwordOk) {
    throw new Error('Credenciais inválidas.');
  }

  await pool.query('UPDATE "SuperAdmin" SET "lastLogin" = NOW() WHERE id = $1', [admin.id]);

  // Importante: para o painel operar, precisamos de companyId no token.
  // role: master_admin dá acesso total ao painel da empresa (como dono).
  const tokenPayload = {
    userId: admin.id,
    username: admin.username,
    role: 'master_admin',
    companyId: normalizedCompanyId,
    segment: companyRow.segment,
    // Flag de auditoria/diagnóstico
    viaSuperAdmin: true,
  };

  const token = signToken(tokenPayload);
  const safeUser: AuthUser = {
    username: admin.username,
    role: 'master_admin',
    company: normalizedCompanyId,
    segment: companyRow.segment,
  };

  return { token, user: safeUser };
}
