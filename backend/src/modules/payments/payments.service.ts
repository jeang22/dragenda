/**
 * ============================================
 * PAYMENT SERVICE - VIA UNIVERSAL
 * ============================================
 * Serviço principal de pagamentos multi-segmento
 */

import { 
  CreatePaymentRequest, 
  PaymentResult, 
  CompanyPaymentConfig,
  IPaymentProvider,
  PaymentProvider,
  PaymentStatus
} from '../../types/payment.types';
import { MercadoPagoProvider } from './providers/mercadoPago.provider';
import { MercadoPagoSplitProvider } from './providers/mercadoPagoSplit.provider';
import { ManualPixProvider } from './providers/manualPix.provider';
import { getDbPool } from '../../database';
import { appLogger } from '../../infra/logger';

export class PaymentService {
  private providers: Map<PaymentProvider, IPaymentProvider>;

  constructor() {
    this.providers = new Map();
    this.registerProviders();
  }

  /**
   * Registra todos os providers disponíveis
   */
  private registerProviders() {
    this.providers.set('mercado_pago', new MercadoPagoProvider());
    this.providers.set('mercado_pago_split', new MercadoPagoSplitProvider());
    this.providers.set('manual_pix', new ManualPixProvider());
    // Adicionar outros providers conforme necessário
  }

  /**
   * Cria um pagamento usando o melhor gateway disponível
   */
  async createPayment(request: CreatePaymentRequest): Promise<PaymentResult> {
    // Idempotency (application-level): if the caller retries with the same transactionId,
    // return the previous result instead of creating a new charge.
    const existing = await this.getExistingTransactionResult(request.companyId, request.transactionId);
    if (existing) {
      return existing;
    }

    // 1. Busca configuração da empresa
    const config = await this.getCompanyConfig(request.companyId);
    
    // 2. Seleciona gateways ativos ordenados por prioridade
    const activeGateways = this.getActiveGateways(config, request.type);
    
    if (activeGateways.length === 0) {
      throw new Error(`Nenhum gateway ativo para ${request.type} na empresa ${request.companyId}`);
    }

    // 3. Tenta cada gateway (fallback automático)
    let lastError: Error | null = null;
    
    for (const gateway of activeGateways) {
      const provider = this.providers.get(gateway.provider);
      
      if (!provider) {
        appLogger.warn(`[PAYMENT] Provider ${gateway.provider} não registrado`);
        continue;
      }

      try {
        appLogger.log(`[PAYMENT] Tentando ${gateway.provider} para ${request.type}...`);
        
        // Aplica split se habilitado
        const paymentRequest = await this.applySplitRules(request, config);
        
        // Cria pagamento
        const result = await provider.createPayment(paymentRequest, gateway.credentials);
        
        // Salva transação no banco
        await this.saveTransaction(request, result);
        
        appLogger.log(`[PAYMENT] ✓ Pagamento criado via ${gateway.provider}`);
        return result;
        
      } catch (error) {
        lastError = error as Error;
        appLogger.error(`[PAYMENT] ✗ Falha em ${gateway.provider}:`, error);
        
        // Se não for o último, tenta próximo
        if (gateway !== activeGateways[activeGateways.length - 1]) {
          appLogger.log('[PAYMENT] Tentando próximo gateway...');
          continue;
        }
      }
    }

    // Todos falharam
    throw new Error(
      `Todos os ${activeGateways.length} gateway(s) falharam. ` +
      `Último erro: ${lastError?.message || 'Desconhecido'}`
    );
  }

  private async getExistingTransactionResult(companyId: string, transactionId: string): Promise<PaymentResult | null> {
    const cid = String(companyId || '').trim();
    const tid = String(transactionId || '').trim();
    if (!cid || !tid) return null;

    const pool = getDbPool();
    try {
      const result = await pool.query(
        `SELECT provider, status, payment_id, gateway_transaction_id, amount, fee, raw_response
         FROM payment_transactions
         WHERE company_id = $1 AND transaction_id = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [cid, tid]
      );

      const row = result.rows[0];
      if (!row) return null;

      let gatewayResponse: any = null;
      try {
        gatewayResponse = row.raw_response && typeof row.raw_response === 'string' ? JSON.parse(row.raw_response) : row.raw_response;
      } catch {
        gatewayResponse = row.raw_response;
      }

      return {
        success: true,
        provider: row.provider,
        paymentId: String(row.payment_id || ''),
        status: row.status,
        transactionId: tid,
        amount: Number(row.amount),
        fee: row.fee != null ? Number(row.fee) : undefined,
        gatewayResponse,
        createdAt: new Date(),
      } as PaymentResult;
    } catch {
      // If the table doesn't exist or query fails, just skip idempotency.
      return null;
    }
  }

  /**
   * Consulta status de um pagamento
   */
  async getPaymentStatus(
    paymentId: string, 
    provider: PaymentProvider,
    companyId: string
  ): Promise<PaymentStatus> {
    const config = await this.getCompanyConfig(companyId);
    const gateway = config.gateways.find(g => g.provider === provider);
    
    if (!gateway) {
      throw new Error(`Gateway ${provider} não configurado para empresa ${companyId}`);
    }

    const providerInstance = this.providers.get(provider);
    if (!providerInstance) {
      throw new Error(`Provider ${provider} não encontrado`);
    }

    return providerInstance.getPaymentStatus(paymentId, gateway.credentials);
  }

  /**
   * Busca configuração de pagamento da empresa
   */
  private async getCompanyConfig(companyId: string): Promise<CompanyPaymentConfig> {
    const pool = getDbPool();
    
    const result = await pool.query(
      'SELECT config_json FROM "Company" WHERE id = $1',
      [companyId]
    );

    if (result.rows.length === 0) {
      throw new Error(`Empresa ${companyId} não encontrada`);
    }

    const configJson = result.rows[0].config_json || {};
    
    return this.normalizeConfig(companyId, configJson);
  }

  /**
   * Normaliza configuração para o formato padronizado
   */
  private normalizeConfig(companyId: string, configJson: any): CompanyPaymentConfig {
    const segment = configJson.segment || 'other';
    
    // Extrai gateways
    const gateways = [];
    const paymentGateways = configJson.payment_gateways || {};
    
    for (const [name, config] of Object.entries(paymentGateways)) {
      if (this.isGatewayConfig(config)) {
        const gatewayConfig = config as any;
        gateways.push({
          provider: name as PaymentProvider,
          active: gatewayConfig.active || false,
          credentials: gatewayConfig.credentials || gatewayConfig,
          priority: gatewayConfig.priority || 999
        });
      }
    }

    // Ordena por prioridade
    gateways.sort((a, b) => a.priority - b.priority);

    return {
      companyId,
      segment,
      gateways,
      splitEnabled: configJson.split_enabled || false,
      splitRules: configJson.split_rules,
      channels: configJson.channels || {
        online: ['pix', 'credit_card'],
        totem: ['credit_card', 'debit_card'],
        whatsapp: ['pix']
      },
      routing: configJson.routing
    };
  }

  /**
   * Verifica se objeto é configuração de gateway
   */
  private isGatewayConfig(obj: any): boolean {
    return obj && typeof obj === 'object' && ('active' in obj || 'credentials' in obj);
  }

  /**
   * Seleciona gateways ativos para o tipo de pagamento
   */
  private getActiveGateways(config: CompanyPaymentConfig, paymentType: string) {
    return config.gateways.filter(g => {
      if (!g.active) return false;
      
      // PIX: manual_pix tem prioridade
      if (paymentType === 'pix') {
        if (g.provider === 'manual_pix') return true;
        return g.provider.includes('mercado_pago');
      }
      
      // Cartão: todos exceto manual_pix
      if (paymentType === 'credit_card' || paymentType === 'debit_card') {
        return g.provider !== 'manual_pix';
      }
      
      return true;
    });
  }

  /**
   * Aplica regras de split ao pagamento
   */
  private async applySplitRules(
    request: CreatePaymentRequest,
    config: CompanyPaymentConfig
  ): Promise<CreatePaymentRequest> {
    if (!config.splitEnabled || !config.splitRules) {
      return request;
    }

    const { type, value } = config.splitRules;
    let fee = 0;

    if (type === 'percentage') {
      fee = request.amount * value;
    } else {
      fee = value;
    }

    // Limites por segmento
    const maxFeeBySegment: Record<string, number> = {
      food: request.amount * 0.05,    // 5% max
      church: request.amount * 0.02,  // 2% max
      store: request.amount * 0.03,   // 3% max
      event: request.amount * 0.04,   // 4% max
      service: request.amount * 0.03  // 3% max
    };

    const maxFee = maxFeeBySegment[config.segment] || request.amount * 0.05;
    fee = Math.min(fee, maxFee);

    return {
      ...request,
      applicationFee: Math.round(fee * 100) / 100,
      platformAccountId: config.splitRules.platformAccountId
    };
  }

  /**
   * Salva transação no banco de dados
   */
  private async saveTransaction(
    request: CreatePaymentRequest,
    result: PaymentResult
  ): Promise<void> {
    const pool = getDbPool();

    // Use an upsert when unique constraints are present.
    // If constraints are not present yet, this behaves as a normal insert.
    const args = [
      request.companyId,
      request.transactionId,
      result.provider,
      request.type,
      request.amount,
      result.fee || null,
      result.status,
      result.paymentId,
      result.transactionId || null,
      request.customer.name,
      request.customer.email || null,
      request.customer.phone || null,
      request.customer.document || null,
      JSON.stringify(request.metadata || {}),
      JSON.stringify(result.gatewayResponse || {}),
    ];

    try {
      await pool.query(
        `INSERT INTO payment_transactions (
          company_id, transaction_id, provider, payment_type,
          amount, fee, status, payment_id, gateway_transaction_id,
          customer_name, customer_email, customer_phone, customer_document,
          metadata, raw_response, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), NOW())
        ON CONFLICT (company_id, transaction_id, provider)
        DO UPDATE SET
          status = EXCLUDED.status,
          payment_id = COALESCE(EXCLUDED.payment_id, payment_transactions.payment_id),
          gateway_transaction_id = COALESCE(EXCLUDED.gateway_transaction_id, payment_transactions.gateway_transaction_id),
          raw_response = COALESCE(EXCLUDED.raw_response, payment_transactions.raw_response),
          updated_at = NOW()`,
        args
      );
      return;
    } catch (err: any) {
      // If the unique constraint doesn't exist yet, ON CONFLICT will fail.
      const message = String(err?.message || '');
      const code = String(err?.code || '');
      const missingConstraint = code === '42P10' || message.toLowerCase().includes('no unique') || message.toLowerCase().includes('on conflict');
      if (!missingConstraint) throw err;
    }

    // Fallback (pre-migration): plain insert.
    await pool.query(
      `INSERT INTO payment_transactions (
        company_id, transaction_id, provider, payment_type,
        amount, fee, status, payment_id, gateway_transaction_id,
        customer_name, customer_email, customer_phone, customer_document,
        metadata, raw_response, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW(), NOW())`,
      args
    );
  }
}

// Singleton
export const paymentService = new PaymentService();
