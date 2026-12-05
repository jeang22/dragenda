/**
 * ============================================
 * PAYMENTS ROUTES (TypeScript)
 * ============================================
 */

import { Router } from 'express';
import { PaymentsController } from './payments.controller';
import { authenticateToken, authorizeRole } from '../../middlewares/auth';
import { createManagedRateLimit } from '../../infra/rateLimit';

const router = Router();
const paymentsController = new PaymentsController();

const publicPaymentsLimiter = createManagedRateLimit({
  scope: 'public_write:payments',
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: { success: false, error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

const publicPaymentStatusLimiter = createManagedRateLimit({
  scope: 'public_lookup:payment_status',
  windowMs: 10 * 60 * 1000,
  max: 120,
  message: { success: false, error: 'Muitas consultas. Aguarde alguns minutos e tente novamente.' },
});

/**
 * @route POST /api/payments
 * @desc Cria um novo pagamento
 * @access Public (com auth middleware se necessário)
 */
router.post('/', authenticateToken, publicPaymentsLimiter, paymentsController.createPayment);

/**
 * @route GET /api/payments/:id
 * @desc Consulta status de um pagamento
 * @access Public
 */
router.get('/transaction/:transactionId', publicPaymentStatusLimiter, paymentsController.getTransactionDetails);

/**
 * @route GET /api/payments/transaction/:transactionId
 * @desc Obtém detalhes de uma transação pelo ID externo
 * @access Public
 */
router.get('/providers/list', publicPaymentStatusLimiter, paymentsController.listProviders);

/**
 * @route GET /api/payments/providers
 * @desc Lista providers disponíveis para uma empresa
 * @access Public
 */
router.post(
  '/providers/validate',
  authenticateToken,
  authorizeRole('admin', 'administrador', 'company_admin', 'company admin', 'master_admin', 'superadmin', 'super_admin'),
  paymentsController.validateProviderCredentials
);

/**
 * @route POST /api/payments/providers/validate
 * @desc Valida credenciais de um provider
 * @access Private (admin only)
 */
router.get('/:id', authenticateToken, publicPaymentStatusLimiter, paymentsController.getPaymentStatus);

/**
 * @route POST /api/webhooks/:provider/:companyId
 * @desc Processa webhooks de gateways de pagamento
 * @access Public (validado por assinatura)
 */
router.post('/webhooks/:provider/:companyId', paymentsController.processWebhook);

export default router;
