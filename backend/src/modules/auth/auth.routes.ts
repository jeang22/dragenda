import { Router } from 'express';
import { AuthController } from './auth.controller';
import { authenticateToken } from '../../middlewares/auth';
import { createManagedRateLimit } from '../../infra/rateLimit';

const router = Router();

const loginLimiter = createManagedRateLimit({
	scope: 'auth_login',
	windowMs: 15 * 60 * 1000,
	max: 10,
	message: { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

const authRefreshLimiter = createManagedRateLimit({
	scope: 'auth_refresh',
	windowMs: 15 * 60 * 1000,
	max: 120,
	message: { success: false, message: 'Muitas tentativas de renovacao de sessao. Tente novamente em alguns minutos.' },
});

const authBootstrapLimiter = createManagedRateLimit({
	scope: 'auth_bootstrap',
	windowMs: 15 * 60 * 1000,
	max: 120,
	message: { success: false, message: 'Muitas tentativas de sessao. Tente novamente em alguns minutos.' },
});

const authLogoutLimiter = createManagedRateLimit({
	scope: 'auth_logout',
	windowMs: 15 * 60 * 1000,
	max: 60,
	message: { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

const passwordResetLimiter = createManagedRateLimit({
	scope: 'password_reset',
	windowMs: 60 * 60 * 1000,
	max: 10,
	message: { success: false, message: 'Muitas tentativas. Tente novamente em alguns minutos.' },
});

router.post('/auth/login', loginLimiter, AuthController.loginCompany);
router.post('/:module/auth/login', loginLimiter, AuthController.loginModule);
router.post('/auth/system/login', loginLimiter, AuthController.loginSystem);
router.post('/auth/superadmin/login', loginLimiter, AuthController.loginSuperAdmin);
router.post('/auth/superadmin/login-company', loginLimiter, AuthController.loginSuperAdminIntoCompany);
router.post('/auth/refresh', authRefreshLimiter, AuthController.refresh);
router.post('/auth/session/bootstrap', authenticateToken, authBootstrapLimiter, AuthController.bootstrapSession);
router.post('/auth/logout', authLogoutLimiter, AuthController.logout);
router.post('/auth/password/forgot', passwordResetLimiter, AuthController.forgotPassword);
router.post('/auth/password/reset', passwordResetLimiter, AuthController.resetPassword);

export default router;
