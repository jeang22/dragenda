import axios from 'axios';
import { appLogger } from '../infra/logger';
import { MercadoPagoPayment } from './mercado-pago-webhook.service.types';

/**
 * Consulta status do pagamento no Mercado Pago com polling
 */
export async function fetchPaymentWithPolling(
  paymentId: string,
  token: string,
  maxPollingMs: number = 10 * 60 * 1000 // 10 minutos
): Promise<MercadoPagoPayment | null> {
  const url = `https://api.mercadopago.com/v1/payments/${paymentId}`;
  const pollingIntervalMs = 10000; // 10 segundos
  const startTime = Date.now();
  let lastError: any = null;
  
  while (Date.now() - startTime < maxPollingMs) {
    try {
      const response = await axios.get(url, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        timeout: 8000
      });
      
      const payment: MercadoPagoPayment = response.data;
      appLogger.log(`[MP-WEBHOOK] Status do pagamento ${paymentId}: ${payment.status}`);
      
      // Se aprovado, retorna imediatamente
      if (payment.status === 'approved') {
        return payment;
      }
      
      // Se rejeitado/cancelado, retorna também
      if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(payment.status)) {
        return payment;
      }
      
      // Se pendente, continua polling
      if (payment.status === 'pending' || payment.status === 'in_process') {
        appLogger.log(`[MP-WEBHOOK] Pagamento ${paymentId} ainda pendente, aguardando...`);
        await new Promise(resolve => setTimeout(resolve, pollingIntervalMs));
        continue;
      }
      
      // Status desconhecido, retorna
      return payment;
      
    } catch (err: any) {
      lastError = err;
      appLogger.warn(`[MP-WEBHOOK] Erro ao consultar pagamento ${paymentId}:`, err.message);
      
      // Se erro 404, o pagamento não existe
      if (err.response?.status === 404) {
        return null;
      }
      
      // Outros erros: aguarda e tenta novamente
      await new Promise(resolve => setTimeout(resolve, pollingIntervalMs));
    }
  }
  
  appLogger.error(`[MP-WEBHOOK] Timeout ao consultar pagamento ${paymentId}. Último erro:`, lastError?.message);
  return null;
}
