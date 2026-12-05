/**
 * Conexão do Mercado Pago da empresa (OAuth) — usada pelas reservas com pagamento e pelo clube de assinatura.
 */

import { Router } from 'express';
import { MercadoPagoAccountsController } from './mercadopago-accounts.controller';
import { authenticateToken } from '../../middlewares/auth';
import { createManagedRateLimit } from '../../infra/rateLimit';

const router = Router();
const controller = new MercadoPagoAccountsController();

const oauthCallbackLimiter = createManagedRateLimit({
  scope: 'public_write:mercado_pago_oauth_callback',
  windowMs: 10 * 60 * 1000,
  max: 60,
});

router.get('/oauth/connect', authenticateToken, (req, res) => controller.initiateOAuth(req, res));
router.get('/oauth/callback', oauthCallbackLimiter, (req, res) => controller.handleOAuthCallback(req, res));

router.get('/accounts', authenticateToken, (req, res) => controller.listAccounts(req, res));
router.delete('/accounts/:accountId', authenticateToken, (req, res) => controller.disconnectAccount(req, res));

export default router;
