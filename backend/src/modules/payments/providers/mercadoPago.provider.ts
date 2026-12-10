/**
 * ============================================
 * MERCADO PAGO PROVIDER (TypeScript)
 * ============================================
 * Provider simples sem split
 */

import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import {
  IPaymentProvider,
  CreatePaymentRequest,
  PaymentResult,
  GatewayCredentials,
  MercadoPagoCredentials,
  PaymentStatus,
  WebhookData
} from '../../../types/payment.types';
import { appLogger } from '../../../infra/logger';

export class MercadoPagoProvider implements IPaymentProvider {
  readonly name = 'mercado_pago' as const;
  private readonly apiUrl = 'https://api.mercadopago.com/v1';

  private buildIdempotencyKey(request: CreatePaymentRequest): string {
    const raw = String(request.transactionId || '').trim();
    // Mercado Pago expects up to ~255 chars. Keep it stable and bounded.
    const base = raw || uuidv4();
    return base.length > 240 ? base.slice(0, 240) : base;
  }

  async createPayment(
    request: CreatePaymentRequest,
    credentials: GatewayCredentials
  ): Promise<PaymentResult> {
    const mpCreds = credentials as MercadoPagoCredentials;
    
    if (!mpCreds.access_token) {
      throw new Error('[MP] Access token não fornecido');
    }

    const amount = Math.round(request.amount * 100) / 100;

    const items = (request.items || []).map((item, idx) => ({
      id: item.id || String(idx + 1),
      title: item.title.substring(0, 255),
      description: item.description?.substring(0, 255) || '',
      quantity: item.quantity,
      unit_price: item.unit_price
    }));

    const payload: any = {
      transaction_amount: amount,
      description: request.description || `Transação #${request.transactionId}`,
      external_reference: request.transactionId,
      payer: {
        email: request.customer.email || 'customer@example.com',
        first_name: request.customer.name.split(' ')[0] || 'Customer',
        last_name: request.customer.name.split(' ').slice(1).join(' ') || 'User'
      },
      notification_url: `${process.env.MP_URL}/api/mp/webhook/${request.companyId}`,
      metadata: {
        transaction_id: request.transactionId,
        company_id: request.companyId,
        segment: request.segment,
        ...(request.metadata || {})
      },
      additional_info: { items }
    };

    if (request.type === 'pix') {
      payload.payment_method_id = 'pix';
      if (request.pixExpiresAt) payload.date_of_expiration = request.pixExpiresAt.toISOString().replace('Z', '+00:00');
      
      if (request.customer.document) {
        payload.payer.identification = {
          type: request.customer.documentType === 'CNPJ' ? 'CNPJ' : 'CPF',
          number: request.customer.document.replace(/\D/g, '')
        };
      }
    } else if (request.type === 'credit_card' || request.type === 'debit_card') {
      if (!request.cardToken) {
        throw new Error('[MP] Token do cartão obrigatório');
      }
      
      payload.token = request.cardToken;
      payload.installments = request.installments || 1;
      payload.payment_method_id = request.type === 'debit_card' ? 'debit_card' : 'credit_card';
    }

    try {
      const idempotencyKey = this.buildIdempotencyKey(request);
      const response = await axios.post(
        `${this.apiUrl}/payments`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${mpCreds.access_token}`,
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey
          }
        }
      );

      const payment = response.data;

      const result: PaymentResult = {
        success: true,
        provider: this.name,
        paymentId: String(payment.id),
        status: this.mapStatus(payment.status),
        transactionId: payment.external_reference,
        amount,
        gatewayResponse: payment,
        createdAt: new Date()
      };

      if (request.type === 'pix' && payment.point_of_interaction?.transaction_data) {
        const txData = payment.point_of_interaction.transaction_data;
        result.qrCode = txData.qr_code;
        result.qrCodeBase64 = txData.qr_code_base64;
        result.pixCopyPaste = txData.qr_code;
        result.pixExpiresAt = payment.date_of_expiration ? 
          new Date(payment.date_of_expiration) : undefined;
      }

      if (payment.init_point) {
        result.checkoutUrl = payment.init_point;
      }

      return result;

    } catch (error: any) {
      appLogger.error('[MP] Erro:', error.response?.data || error.message);
      throw new Error(`[MP] ${error.response?.data?.message || error.message}`);
    }
  }

  async getPaymentStatus(
    paymentId: string,
    credentials: GatewayCredentials
  ): Promise<PaymentStatus> {
    const mpCreds = credentials as MercadoPagoCredentials;
    
    try {
      const response = await axios.get(
        `${this.apiUrl}/payments/${paymentId}`,
        {
          headers: { 'Authorization': `Bearer ${mpCreds.access_token}` }
        }
      );

      return this.mapStatus(response.data.status);
    } catch (error) {
      appLogger.error('[MP] Erro ao consultar status:', error);
      throw error;
    }
  }

  async validateCredentials(credentials: GatewayCredentials): Promise<boolean> {
    const mpCreds = credentials as MercadoPagoCredentials;
    
    if (!mpCreds.access_token) return false;

    try {
      await axios.get(`${this.apiUrl}/users/me`, {
        headers: { 'Authorization': `Bearer ${mpCreds.access_token}` }
      });
      return true;
    } catch {
      return false;
    }
  }

  async processWebhook(
    body: unknown,
    headers: Record<string, string>
  ): Promise<WebhookData> {
    const data = body as any;

    return {
      provider: this.name,
      event: data.action || 'payment.updated',
      paymentId: String(data.data?.id || ''),
      status: this.mapStatus(data.data?.status),
      metadata: data.metadata,
      rawBody: body
    };
  }

  private mapStatus(mpStatus: string): PaymentStatus {
    const statusMap: Record<string, PaymentStatus> = {
      'pending': 'pending',
      'approved': 'approved',
      'authorized': 'approved',
      'in_process': 'processing',
      'in_mediation': 'processing',
      'rejected': 'rejected',
      'cancelled': 'cancelled',
      'refunded': 'refunded',
      'charged_back': 'refunded'
    };

    return statusMap[mpStatus] || 'error';
  }
}
