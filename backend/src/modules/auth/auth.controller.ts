import { Request, Response } from 'express';
import {
  loginModuleUser,
  loginSuperAdmin,
  loginSuperAdminIntoCompany,
  requestPasswordReset,
  resetPasswordWithToken,
  issueRefreshTokenForAccessToken,
  rotateRefreshToken,
  revokeRefreshToken
} from './auth.service';
import { appLogger } from '../../infra/logger';
import { REFRESH_COOKIE, clearAuthCookies, sendLoginResult, setAuthCookies, wantsCookieSession } from './auth.controller.compactLoginUser';
import { readAuthCookie } from './auth.controller.parseCookieHeader';
import { isValidEmail, withRefreshSession } from './auth.controller.shared';

export class AuthController {
  static async loginCompany(req: Request, res: Response) {
    try {
      const { email, password, module } = req.body;
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ success: false, message: 'Email e senha são obrigatórios.' });
      }
      const result = await withRefreshSession(req, await loginModuleUser(String(module || ''), String(email || ''), String(password || '')));
      return sendLoginResult(req, res, result);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Credenciais invalidas.' });
    }
  }

  static async loginModule(req: Request, res: Response) {
    try {
      const { module } = req.params as { module?: string };
      const { email, password } = req.body as { email?: string; password?: string };

      if (!module || !isValidEmail(email) || !password) {
        return res.status(400).json({ success: false, message: 'Email e senha são obrigatórios.' });
      }

      const result = await withRefreshSession(req, await loginModuleUser(module, String(email || ''), String(password || '')));
      return sendLoginResult(req, res, result);
    } catch (error: any) {
      if (error?.code === 'MODULE_FORBIDDEN') {
        return res.status(403).json({ success: false, message: 'Acesso negado.' });
      }
      return res.status(401).json({ success: false, message: 'Credenciais inválidas.' });
    }
  }

  static async loginSystem(req: Request, res: Response) {
    try {
      const { username, email, password } = req.body;
      const identifier = String(email || username || '').trim();
      const normalizedPassword = String(password || '').trim();
      if (!identifier || !normalizedPassword) {
        return res.status(400).json({ success: false, message: 'Usuário/email e senha são obrigatórios.' });
      }
      const result = await withRefreshSession(req, await loginSuperAdmin(identifier, normalizedPassword));
      return sendLoginResult(req, res, result);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Credenciais invalidas.' });
    }
  }

  static async loginSuperAdmin(req: Request, res: Response) {
    try {
      const { username, email, password } = req.body;
      const identifier = String(email || username || '').trim();
      const normalizedPassword = String(password || '').trim();
      if (!identifier || !normalizedPassword) {
        return res.status(400).json({ success: false, message: 'Email e senha são obrigatórios.' });
      }
      const result = await withRefreshSession(req, await loginSuperAdmin(identifier, normalizedPassword));
      return sendLoginResult(req, res, result);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Credenciais invalidas.' });
    }
  }

  static async loginSuperAdminIntoCompany(req: Request, res: Response) {
    try {
      const { companyId, username, email, password } = req.body;
      const identifier = String(email || username || '').trim();
      const normalizedPassword = String(password || '').trim();
      if (!companyId || !identifier || !normalizedPassword) {
        return res.status(400).json({ success: false, message: 'CompanyId, email e senha são obrigatórios.' });
      }
      const result = await withRefreshSession(req, await loginSuperAdminIntoCompany(companyId, identifier, normalizedPassword));
      return sendLoginResult(req, res, result);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Credenciais invalidas.' });
    }
  }

  static async refresh(req: Request, res: Response) {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      const { refreshToken } = req.body as { refreshToken?: string };
      const result = await rotateRefreshToken(String(refreshToken || readAuthCookie(req, REFRESH_COOKIE) || ''), {
        ip: String(req.ip || ''),
        userAgent: String(req.get('user-agent') || ''),
      });
      if (wantsCookieSession(req) || readAuthCookie(req, REFRESH_COOKIE)) {
        setAuthCookies(req, res, result);
        return res.json({ success: true });
      }
      return res.json({ success: true, ...result });
    } catch {
      return res.status(401).json({ success: false, message: 'Sessão expirada.' });
    }
  }

  static async bootstrapSession(req: Request, res: Response) {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      const header = req.headers.authorization;
      const accessToken = String(header?.split(' ')[1] || '').trim();
      if (!accessToken) {
        return res.status(401).json({ success: false, message: 'Sessão ausente.' });
      }

      const refresh = await issueRefreshTokenForAccessToken(accessToken, {
        ip: String(req.ip || ''),
        userAgent: String(req.get('user-agent') || ''),
      });

      if (wantsCookieSession(req)) {
        setAuthCookies(req, res, { token: accessToken, ...refresh });
        return res.json({ success: true });
      }

      return res.json({ success: true, ...refresh });
    } catch {
      return res.status(401).json({ success: false, message: 'Sessão expirada.' });
    }
  }

  static async logout(req: Request, res: Response) {
    try {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
      const { refreshToken } = req.body as { refreshToken?: string };
      await revokeRefreshToken(String(refreshToken || readAuthCookie(req, REFRESH_COOKIE) || ''));
      clearAuthCookies(req, res);
      return res.json({ success: true });
    } catch {
      clearAuthCookies(req, res);
      return res.json({ success: true });
    }
  }

  static async forgotPassword(req: Request, res: Response) {
    try {
      const { email } = req.body as { email?: string };
      if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, message: 'Email inválido.' });
      }

      await requestPasswordReset(String(email || ''), {
        ip: String(req.ip || ''),
        userAgent: String(req.get('user-agent') || ''),
      });

      // Nunca revelar se o email existe.
      return res.json({
        success: true,
        message: 'Se este email estiver cadastrado, você receberá um link para redefinir sua senha.',
      });
    } catch (error) {
      appLogger.error('[AUTH] forgotPassword error:', error);
      return res.status(500).json({
        success: false,
        message: 'Não foi possível processar sua solicitação agora. Tente novamente em alguns minutos.',
      });
    }
  }

  static async resetPassword(req: Request, res: Response) {
    try {
      const { token, password } = req.body as { token?: string; password?: string };
      const normalizedToken = String(token || '').trim();
      const normalizedPassword = String(password || '');

      if (!normalizedToken) {
        return res.status(400).json({ success: false, message: 'Token é obrigatório.' });
      }

      if (!normalizedPassword || normalizedPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'A nova senha deve ter pelo menos 6 caracteres.' });
      }

      await resetPasswordWithToken(normalizedToken, normalizedPassword, {
        ip: String(req.ip || ''),
        userAgent: String(req.get('user-agent') || ''),
      });

      return res.json({ success: true, message: 'Senha redefinida com sucesso.' });
    } catch (error) {
      const message = String((error as any)?.message || 'Token inválido ou expirado.');
      const status = message.toLowerCase().includes('token') ? 400 : 500;
      return res.status(status).json({ success: false, message });
    }
  }

}
