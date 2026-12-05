import { Request, Response } from 'express';
import { PaymentService } from './payments.service';
import { CreatePaymentRequest } from '../../types/payment.types';
import type { AuthenticatedRequest } from '../../middlewares/auth';
import { appLogger } from '../../infra/logger';

function resolveTokenCompanyId(req: Request): string {
  const user = (req as AuthenticatedRequest).user as any;
  return String(user?.companyId || user?.company_id || user?.company || '').trim();
}

function sendPaymentError(res: Response, status: number, error: string): void {
  res.status(status).json({ success: false, error });
}

export class PaymentsController {
  private paymentService: PaymentService;

  constructor() {
    this.paymentService = new PaymentService();
  }

  createPayment = async (req: Request, res: Response): Promise<void> => {
    try {
      const companyId = resolveTokenCompanyId(req);
      if (!companyId) {
        sendPaymentError(res, 401, 'Empresa nao identificada');
        return;
      }

      const paymentRequest: CreatePaymentRequest = {
        ...req.body,
        companyId,
      };

      if (!paymentRequest.amount || paymentRequest.amount <= 0) {
        sendPaymentError(res, 400, 'Valor invalido');
        return;
      }

      if (!paymentRequest.segment) {
        sendPaymentError(res, 400, 'Segmento obrigatorio');
        return;
      }

      const result = await this.paymentService.createPayment(paymentRequest);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao criar pagamento:', error);
      sendPaymentError(res, 500, 'Erro ao criar pagamento');
    }
  };

  getPaymentStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const companyId = resolveTokenCompanyId(req);

      if (!companyId) {
        sendPaymentError(res, 401, 'Empresa nao identificada');
        return;
      }

      const status = await this.paymentService.getPaymentStatus(id, 'mercado_pago' as any, companyId);
      res.status(200).json({ success: true, data: { status } });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao consultar status:', error);
      sendPaymentError(res, 500, 'Erro ao consultar status');
    }
  };

  processWebhook = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json({ success: true, message: 'Webhook recebido' });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao processar webhook:', error);
      res.status(200).json({ success: false, error: 'Webhook nao processado' });
    }
  };

  listProviders = async (_req: Request, res: Response): Promise<void> => {
    try {
      const providers = [
        { name: 'mercado_pago', label: 'Mercado Pago', active: true },
        { name: 'mercado_pago_split', label: 'Mercado Pago Split', active: true },
        { name: 'manual_pix', label: 'PIX Manual', active: true },
      ];

      res.status(200).json({ success: true, data: providers });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao listar providers:', error);
      sendPaymentError(res, 500, 'Erro ao listar providers');
    }
  };

  validateProviderCredentials = async (req: Request, res: Response): Promise<void> => {
    try {
      const { provider, credentials } = req.body || {};

      if (!provider || !credentials) {
        sendPaymentError(res, 400, 'Provider e credentials obrigatorios');
        return;
      }

      const isValid = Boolean(credentials.access_token || credentials.pix_key);
      res.status(200).json({ success: true, data: { valid: isValid } });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao validar credenciais:', error);
      sendPaymentError(res, 500, 'Erro ao validar credenciais');
    }
  };

  getTransactionDetails = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.status(404).json({ success: false, error: 'Transacao nao encontrada' });
    } catch (error) {
      appLogger.error('[PaymentsController] Erro ao buscar transacao:', error);
      sendPaymentError(res, 500, 'Erro ao buscar transacao');
    }
  };
}
