
import { prisma } from '../../infra/prisma';
import { AuthUser } from './auth.service.types';
import { comparePassword, isBcryptHash, signToken } from './auth.service.requestPasswordReset';
export type { AuthUser, RefreshSessionMeta } from './auth.service.types';
export { issueRefreshTokenForAccessToken, rotateRefreshToken, revokeRefreshToken, loginCompanyUser, issueCompanyUserDeviceToken } from './auth.service.requestPasswordReset';
export { requestPasswordReset, resetPasswordWithToken, loginSuperAdmin, loginSuperAdminIntoCompany } from './auth.service.requestPasswordReset2';

export async function loginModuleUser(module: string, email: string, password: string) {
  const normalizedModule = String(module || '').trim().toLowerCase();
  const normalizedEmail = String(email || '').trim().toLowerCase();

  const normalizeModuleAlias = (raw: unknown) => {
    const m = String(raw || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (['agenda', 'time', 'agendamento', 'barber', 'barbearia', 'studio', 'tatuagem'].includes(m)) return 'agenda';
    return m;
  };

  const users = await (prisma as any).user.findMany({
    where: {
      email: {
        equals: normalizedEmail,
        mode: 'insensitive',
      },
    },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      role: true,
      module: true,
      companyId: true,
      active: true,
      forcePasswordChange: true,
      company: { select: { active: true, segment: true } },
    },
  });
  const targetModule = normalizedModule ? normalizeModuleAlias(normalizedModule) : '';
  const user = (users || []).find((candidate: any) => {
    if (!targetModule) return true;
    const storedModule = normalizeModuleAlias(candidate?.module);
    const effectiveModule = storedModule && storedModule !== 'unknown' ? storedModule : normalizeModuleAlias(candidate?.company?.segment);
    return effectiveModule === targetModule;
  }) || null;

  if (!user) {
    if ((users || []).length > 0 && targetModule) {
      const error = new Error('Acesso negado.');
      (error as any).code = 'MODULE_FORBIDDEN';
      throw error;
    }

    throw new Error('Credenciais inválidas.');
  }

  if (!user.active || user.company?.active === false) {
    throw new Error('Conta desativada.');
  }

  const storedUserModule = normalizeModuleAlias(user.module);
  const effectiveUserModule = storedUserModule && storedUserModule !== 'unknown'
    ? storedUserModule
    : normalizeModuleAlias(user.company?.segment);

  if (targetModule && effectiveUserModule !== targetModule) {
    const error = new Error('Acesso negado.');
    (error as any).code = 'MODULE_FORBIDDEN';
    throw error;
  }

  const stored = String(user.passwordHash || '');
  if (stored && !isBcryptHash(stored)) {
    const err: any = new Error('Senha precisa ser redefinida.');
    err.code = 'PASSWORD_RESET_REQUIRED';
    throw err;
  }

  const passwordOk = await comparePassword(password, stored);
  if (!passwordOk) {
    throw new Error('Credenciais inválidas.');
  }

  const tokenPayload = {
    user_id: user.id,
    userId: user.id,
    username: user.email,
    role: user.role || 'admin',
    company_id: user.companyId,
    companyId: user.companyId,
    module: effectiveUserModule || targetModule || user.module,
    segment: user.company?.segment,
    via_module_auth: true,
  };

  const token = signToken(tokenPayload);
  const safeUser: AuthUser = {
    id: user.id,
    name: user.name || null,
    email: user.email,
    username: user.email,
    role: user.role || 'admin',
    company: user.companyId || undefined,
    module: user.module ?? undefined,
    segment: user.company?.segment,
  };

  return {
    token,
    user: safeUser,
    via_module_auth: true,
    force_password_change: user.forcePasswordChange,
  };
}

