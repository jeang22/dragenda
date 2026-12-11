import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { canWrite, getCompanyIdFromAuth } from '../agenda-quotes/agendaQuotes.routes';
import { deleteInstagramAccount, getInstagramAccount } from './instagram.account';
import { buildInstagramAuthUrl, isInstagramConfigured, OAUTH_NONCE_COOKIE } from './instagram.connect';

/** Rotas autenticadas do painel: status, conectar e desconectar o Instagram do estúdio. */
const router = Router();

router.get('/instagram/account', authenticateToken, async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const acc = await getInstagramAccount(companyId);
    res.json({
      success: true,
      available: isInstagramConfigured(),
      connected: !!acc,
      username: acc?.username ?? null,
      expiresAt: acc?.expiresAt ?? null,
    });
  } catch (e) {
    next(e);
  }
});

router.get('/instagram/connect', authenticateToken, async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    const returnTo = typeof req.query.returnTo === 'string' ? req.query.returnTo : undefined;
    const nonce = randomBytes(16).toString('hex');
    const url = buildInstagramAuthUrl(companyId, returnTo, nonce);
    if (!url) return res.status(503).json({ success: false, message: 'Integração com Instagram indisponível.' });
    res.cookie(OAUTH_NONCE_COOKIE, nonce, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/instagram',
      maxAge: 10 * 60 * 1000,
    });
    res.json({ success: true, url });
  } catch (e) {
    next(e);
  }
});

router.delete('/instagram/account', authenticateToken, async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    await deleteInstagramAccount(companyId);
    res.json({ success: true });
  } catch (e) {
    next(e);
  }
});

export default router;
