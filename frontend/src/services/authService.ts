import { apiCall } from '@/utils/api';
import { PRODUCT } from '@/config/product';
import {
  clearAuthRefreshToken,
  clearAuthSession,
  clearAuthToken,
  clearAuthUser,
  getAuthRefreshToken,
  getAuthSessionRaw,
  setAuthRefreshToken,
  setAuthSessionRaw,
  setAuthToken,
  setAuthUserRaw,
} from '@/services/authStorage';
import { appLogger } from '@/utils/logger';

export type UserSession = {
  id: string | number;
  name?: string | null;
  username?: string;
  email?: string;
  role: string;
  company?: string;
  companyId?: string;
  module?: string;
  via_module_auth?: boolean;
  segment?: string;
};

type LoginResponse = {
  success: boolean;
  message?: string;
  user: UserSession;
  token?: string;
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
  via_module_auth?: boolean;
};

type StoredSession = {
  user: UserSession;
  timestamp: number;
};

export function getStoredSession(): UserSession | null {
  try {
    const raw = getAuthSessionRaw();
    if (!raw) return null;
    const parsed: StoredSession = JSON.parse(raw);
    return parsed.user;
  } catch (error) {
    appLogger.error('[authService] Erro ao restaurar sessão', error);
    clearAuthSession();
    return null;
  }
}

export function saveSession(user: UserSession, token?: string) {
  const normalizedUser: UserSession = { ...user, role: String(user.role || '').trim().toLowerCase() };
  const payload: StoredSession = { user: normalizedUser, timestamp: Date.now() };
  setAuthSessionRaw(JSON.stringify(payload));
  if (token) setAuthToken(token);
  else clearAuthToken();
  setAuthUserRaw(JSON.stringify(normalizedUser));
}

export function clearSession() {
  const refreshToken = getAuthRefreshToken();
  void apiCall({
    endpoint: '/auth/logout',
    method: 'POST',
    data: refreshToken ? { refreshToken } : {},
  }).catch(() => {
    // Logout local deve funcionar mesmo se a rede estiver indisponível.
  });

  clearAuthSession();
  clearAuthToken();
  clearAuthRefreshToken();
  clearAuthUser();
}

/** Login do painel: POST /api/agenda/auth/login */
export async function loginModule(email: string, password: string): Promise<UserSession> {
  const normalizedEmail = String(email || '').trim();

  try {
    const response = await apiCall<LoginResponse>({
      endpoint: `/${PRODUCT.backendModule}/auth/login`,
      method: 'POST',
      data: { email: normalizedEmail, password },
    });

    if (!response.success) {
      throw new Error(response.message || 'Erro ao fazer login');
    }

    const nextUser: UserSession = {
      ...response.user,
      module: PRODUCT.backendModule,
      via_module_auth: response.via_module_auth ?? response.user.via_module_auth,
    };
    saveSession(nextUser, response.token);
    if (response.refreshToken) setAuthRefreshToken(response.refreshToken);
    else clearAuthRefreshToken();
    return nextUser;
  } catch (error: any) {
    const backendMessage = error?.response?.data?.message;
    if (typeof backendMessage === 'string' && backendMessage.trim()) {
      throw new Error(backendMessage);
    }
    throw error;
  }
}
