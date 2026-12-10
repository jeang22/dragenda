/**
 * ============================================
 * MERCADO PAGO SPLIT PROVIDER (TypeScript)
 * ============================================
 * Provider com suporte a split/marketplace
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
import { getDbPool } from '../../../database';
import { appLogger } from '../../../infra/logger';

export class MercadoPagoSplitProvider implements IPaymentProvider {
  readonly name = 'mercado_pago_split' as const;
  private readonly apiUrl = 'https://api.mercadopago.com/v1';

  private buildIdempotencyKey(request: CreatePaymentRequest): string {
    const raw = String(request.transactionId || '').trim();
    // Mercado Pago expects up to ~255 chars. Keep it stable and bounded.
    // Prefix to avoid collisions with other MP integrations that might reuse ids.
    const base = raw ? `mp_split:${raw}` : `mp_split:${uuidv4()}`;
    return base.length > 240 ? base.slice(0, 240) : base;
  }

  /**
   * Cria um pagamento com split
   */
  async createPayment(
    request: CreatePaymentRequest,
    credentials: GatewayCredentials
  ): Promise<PaymentResult> {
    const mpCreds = credentials as MercadoPagoCredentials;
    
    if (!mpCreds.access_token) {
      throw new Error('[MP Split] Access token não fornecido');
    }

    const amount = Math.round(request.amount * 100) / 100;
    
    // Calcula fee se necessário
    let applicationFee = request.applicationFee || 0;
    if (!applicationFee && mpCreds.application_fee_percent) {
      applicationFee = amount * mpCreds.application_fee_percent;
    }
    if (mpCreds.application_fee_fixed) {
      applicationFee = mpCreds.application_fee_fixed;
    }

    // Formata itens
    const items = (request.items || []).map((item, idx) => ({
      id: item.id || String(idx + 1),
      title: item.title.substring(0, 255),
      description: item.description?.substring(0, 255) || '',
      category_id: item.category || 'general',
      quantity: item.quantity,
      unit_price: item.unit_price
    }));

    // Descrição do pagamento
    const description = request.description || 
      (items[0] ? `${items[0].title} | Transação #${request.transactionId}` : 
       `Transação #${request.transactionId}`);

    // Monta payload base
    const payload: any = {
      transaction_amount: amount,
      description,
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
      additional_info: {
        items
      }
    };

    // Adiciona split se houver fee
    if (applicationFee > 0) {
      payload.application_fee = Math.round(applicationFee * 100) / 100;
    }

    // PIX
    if (request.type === 'pix') {
      payload.payment_method_id = 'pix';
      if (request.pixExpiresAt) payload.date_of_expiration = request.pixExpiresAt.toISOString().replace('Z', '+00:00');
      
      // Adiciona CPF se disponível
      if (request.customer.document) {
        payload.payer.identification = {
          type: request.customer.documentType === 'CNPJ' ? 'CNPJ' : 'CPF',
          number: request.customer.document.replace(/\D/g, '')
        };
      }
    }
    
    // Cartão
    else if (request.type === 'credit_card' || request.type === 'debit_card') {
      if (!request.cardToken) {
        throw new Error('[MP Split] Token do cartão obrigatório');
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

      // Monta resultado
      const result: PaymentResult = {
        success: true,
        provider: this.name,
        paymentId: String(payment.id),
        status: this.mapStatus(payment.status),
        transactionId: payment.external_reference,
        amount,
        fee: applicationFee,
        gatewayResponse: payment,
        createdAt: new Date()
      };

      // Dados específicos do PIX
      if (request.type === 'pix' && payment.point_of_interaction?.transaction_data) {
        const txData = payment.point_of_interaction.transaction_data;
        result.qrCode = txData.qr_code;
        result.qrCodeBase64 = txData.qr_code_base64;
        result.pixCopyPaste = txData.qr_code;
        result.pixExpiresAt = payment.date_of_expiration ? 
          new Date(payment.date_of_expiration) : undefined;
      }

      // Link de checkout (cartão)
      if (payment.init_point) {
        result.checkoutUrl = payment.init_point;
      }

      return result;

    } catch (error: any) {
      appLogger.error('[MP Split] Erro:', error.response?.data || error.message);
      
      // Tenta renovar token se expirado
      if (error.response?.status === 401 && mpCreds.refresh_token) {
        const newToken = await this.refreshToken(mpCreds, request.companyId);
        mpCreds.access_token = newToken;
        return this.createPayment(request, mpCreds); // Retry
      }
      
      throw new Error(
        `[MP Split] ${error.response?.data?.message || error.message}`
      );
    }
  }

  /**
   * Consulta status de pagamento
   */
  async getPaymentStatus(
    paymentId: string,
    credentials: GatewayCredentials
  ): Promise<PaymentStatus> {
    const mpCreds = credentials as MercadoPagoCredentials;
    
    try {
      const response = await axios.get(
        `${this.apiUrl}/payments/${paymentId}`,
        {
          headers: {
            'Authorization': `Bearer ${mpCreds.access_token}`
          }
        }
      );

      return this.mapStatus(response.data.status);
    } catch (error) {
      appLogger.error('[MP Split] Erro ao consultar status:', error);
      throw error;
    }
  }

  /**
   * Valida credenciais
   */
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

  /**
   * Processa webhook do Mercado Pago
   */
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

  /**
   * Renova access token usando refresh token
   */
  private async refreshToken(
    credentials: MercadoPagoCredentials,
    companyId: string
  ): Promise<string> {
    appLogger.log('[MP Split] Renovando token...');

    const pool = getDbPool();
    const globalConfig = await pool.query(
      "SELECT value FROM global_config WHERE key = 'ai_settings'"
    );

    const rawConfig = globalConfig.rows[0]?.value;
    let parsedConfig: any = rawConfig;

    if (typeof rawConfig === 'string') {
      try {
        parsedConfig = JSON.parse(rawConfig);
      } catch (error) {
        throw new Error('[MP Split] Configuração global ai_settings inválida (valor não é JSON)');
      }
    }

    const clientId = parsedConfig?.payment_gateways?.mercado_pago_split?.client_id;
    const clientSecret = parsedConfig?.payment_gateways?.mercado_pago_split?.client_secret;

    if (!clientId || !clientSecret) {
      throw new Error('[MP Split] Client ID/Secret não configurados');
    }

    const response = await axios.post('https://api.mercadopago.com/oauth/token', {
      grant_type: 'refresh_token',
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: credentials.refresh_token
    });

    const newToken = response.data.access_token;

    // Atualiza no banco
    await pool.query(
      `UPDATE "Company" 
       SET config_json = jsonb_set(
         config_json, 
         '{payment_gateways,mercado_pago_split,credentials,access_token}', 
         to_jsonb($1::text)
       )
       WHERE id = $2`,
      [newToken, companyId]
    );

    appLogger.log('[MP Split] Token renovado com sucesso');
    return newToken;
  }

  /**
   * Mapeia status do MP para nosso enum
   */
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
