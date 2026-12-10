/**
 * ============================================
 * PAYMENT TYPES - VIA UNIVERSAL
 * ============================================
 * Sistema genérico de pagamentos multi-segmento
 * Suporta: Igrejas, Lojas, Eventos, Serviços, Food
 */

export type PaymentSegment = 'food' | 'church' | 'store' | 'event' | 'service' | 'other';

export type PaymentType = 'pix' | 'credit_card' | 'debit_card' | 'boleto' | 'cash' | 'link';

export type PaymentStatus = 'pending' | 'processing' | 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'error';

export type PaymentProvider = 
  | 'mercado_pago' 
  | 'mercado_pago_split' 
  | 'stone' 
  | 'cielo' 
  | 'rede' 
  | 'getnet' 
  | 'sumup' 
  | 'ton' 
  | 'pagseguro' 
  | 'infinitypay' 
  | 'stripe' 
  | 'manual_pix';

// ============================================
// CUSTOMER DATA
// ============================================
export interface CustomerData {
  name: string;
  email?: string;
  phone?: string;
  document?: string;
  documentType?: 'CPF' | 'CNPJ' | 'OTHER';
  address?: {
    zipCode?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
  };
}

// ============================================
// PAYMENT ITEMS
// ============================================
export interface PaymentItem {
  id: string;
  title: string;
  description?: string;
  quantity: number;
  unit_price: number;
  category?: string;
  metadata?: Record<string, unknown>;
}

// ============================================
// CREATE PAYMENT REQUEST
// ============================================
export interface CreatePaymentRequest {
  companyId: string;
  transactionId: string;
  amount: number;
  type: PaymentType;
  items?: PaymentItem[];
  customer: CustomerData;
  segment: PaymentSegment;
  
  // Optional fields
  description?: string;
  metadata?: Record<string, unknown>;
  
  /** Pix: vencimento do código (Mercado Pago aceita de 30 min a 30 dias). */
  pixExpiresAt?: Date;

  // Card payments
  cardToken?: string;
  installments?: number;
  
  // Split/Marketplace
  applicationFee?: number;
  platformAccountId?: string;
  
  // Device info (totem)
  deviceId?: string;
  ipAddress?: string;
}

// ============================================
// PAYMENT RESULT
// ============================================
export interface PaymentResult {
  success: boolean;
  provider: PaymentProvider;
  paymentId: string;
  status: PaymentStatus;
  transactionId?: string;
  
  // PIX specific
  qrCode?: string;
  qrCodeBase64?: string;
  pixCopyPaste?: string;
  pixExpiresAt?: Date;
  
  // Card/Link specific
  checkoutUrl?: string;
  
  // Boleto specific
  boletoUrl?: string;
  boletoBarcode?: string;
  boletoExpiresAt?: Date;
  
  // Additional info
  amount: number;
  fee?: number;
  gatewayResponse?: unknown;
  createdAt: Date;
  
  // Multi-account
  accountId?: string;
}

// ============================================
// GATEWAY CREDENTIALS
// ============================================
export interface BaseGatewayCredentials {
  active: boolean;
  test_mode?: boolean;
}

export interface MercadoPagoCredentials extends BaseGatewayCredentials {
  access_token: string;
  public_key?: string;
  refresh_token?: string;
  collector_id?: string;
  application_fee_percent?: number;
  application_fee_fixed?: number;
}

export interface StoneCredentials extends BaseGatewayCredentials {
  stone_code: string;
  stone_account_id: string;
}

export interface ManualPixCredentials extends BaseGatewayCredentials {
  pix_key: string;
  pix_key_type: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  recipient_name: string;
  custom_message?: string;
}

export type GatewayCredentials = 
  | MercadoPagoCredentials 
  | StoneCredentials 
  | ManualPixCredentials 
  | BaseGatewayCredentials;

// ============================================
// COMPANY CONFIG
// ============================================
export interface PaymentGatewayConfig {
  provider: PaymentProvider;
  active: boolean;
  credentials: GatewayCredentials;
  priority?: number;
}

export interface CompanyPaymentConfig {
  companyId: string;
  segment: PaymentSegment;
  gateways: PaymentGatewayConfig[];
  
  // Split configuration
  splitEnabled: boolean;
  splitRules?: {
    type: 'percentage' | 'fixed';
    value: number;
    platformAccountId: string;
  };
  
  // Channel-specific methods
  channels: {
    online: PaymentType[];
    totem: PaymentType[];
    whatsapp: PaymentType[];
  };
  
  // Multi-account routing (Mercado Pago)
  routing?: {
    strategy: 'round_robin' | 'annual_limit' | 'manual';
    annual_limit_amount?: number;
  };
}

// ============================================
// PAYMENT TRANSACTION (Database)
// ============================================
export interface PaymentTransaction {
  id: number;
  company_id: string;
  transaction_id: string;
  
  // Payment details
  provider: PaymentProvider;
  payment_type: PaymentType;
  amount: number;
  fee?: number;
  status: PaymentStatus;
  
  // Gateway info
  payment_id?: string;
  gateway_transaction_id?: string;
  authorization_code?: string;
  
  // Customer
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_document?: string;
  
  // Card info (masked)
  card_brand?: string;
  card_last_digits?: string;
  
  // Metadata
  metadata?: Record<string, unknown>;
  raw_request?: unknown;
  raw_response?: unknown;
  error_message?: string;
  
  // Timestamps
  created_at: Date;
  updated_at: Date;
  approved_at?: Date;
}

// ============================================
// WEBHOOK DATA
// ============================================
export interface WebhookData {
  provider: PaymentProvider;
  event: string;
  paymentId: string;
  status: PaymentStatus;
  transactionId?: string;
  amount?: number;
  metadata?: Record<string, unknown>;
  rawBody: unknown;
}

// ============================================
// PROVIDER INTERFACE
// ============================================
export interface IPaymentProvider {
  readonly name: PaymentProvider;
  
  /**
   * Cria um pagamento
   */
  createPayment(request: CreatePaymentRequest, credentials: GatewayCredentials): Promise<PaymentResult>;
  
  /**
   * Consulta status de um pagamento
   */
  getPaymentStatus(paymentId: string, credentials: GatewayCredentials): Promise<PaymentStatus>;
  
  /**
   * Cancela um pagamento
   */
  cancelPayment?(paymentId: string, credentials: GatewayCredentials): Promise<void>;
  
  /**
   * Valida credenciais
   */
  validateCredentials(credentials: GatewayCredentials): Promise<boolean>;
  
  /**
   * Processa webhook
   */
  processWebhook(body: unknown, headers: Record<string, string>): Promise<WebhookData>;
}
