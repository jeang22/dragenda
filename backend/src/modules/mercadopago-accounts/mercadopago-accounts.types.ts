/**
 * ============================================
 * IGREJA PAYMENTS TYPES
 * ============================================
 * Tipos para pagamentos de igrejas (dízimos, ofertas, doações)
 */

export type PaymentMethodType = 'pix' | 'credit_card' | 'debit_card' | 'boleto';

export type PaymentStatusType = 
  | 'pending'      // Aguardando pagamento
  | 'processing'   // Processando
  | 'approved'     // Aprovado
  | 'rejected'     // Rejeitado
  | 'cancelled'    // Cancelado
  | 'refunded';    // Estornado

export type DonationType = 'dizimo' | 'oferta' | 'doacao_livre' | 'campanha';

// ============================================
// MERCADO PAGO OAUTH
// ============================================
export interface MercadoPagoOAuthTokens {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
  user_id: number;
  public_key: string;
  live_mode: boolean;
}

export interface MercadoPagoAccountData {
  id: string;
  companyId: string;
  accessToken: string;
  refreshToken: string | null;
  publicKey: string;
  collectorId: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// PAYMENT CREATION
// ============================================
export interface CreateIgrejaPaymentRequest {
  companyId: string;
  paymentType: DonationType;
  paymentMethod: PaymentMethodType;
  amount: number;
  
  // Doador (opcional para doações anônimas)
  donor?: {
    name?: string;
    email?: string;
    phone?: string;
    document?: string;
  };
  
  // Para cartão
  cardToken?: string;
  installments?: number;
  
  // Metadata
  notes?: string;
  campaign?: string;
  deviceId?: string;
}

export interface IgrejaPaymentResult {
  id: string;
  mpPaymentId?: string;
  status: PaymentStatusType;
  paymentMethod: PaymentMethodType;
  amount: number;
  
  // PIX
  qrCode?: string;
  qrCodeBase64?: string;
  pixExpiresAt?: Date;
  
  // Cartão/Link
  checkoutUrl?: string;
  
  // Boleto
  boletoUrl?: string;
  boletoBarcode?: string;
  
  createdAt: Date;
}

// ============================================
// WEBHOOK
// ============================================
export interface MercadoPagoWebhookPayload {
  id: number;
  live_mode: boolean;
  type: string;
  date_created: string;
  application_id: number;
  user_id: number;
  version: number;
  api_version: string;
  action: string;
  data: {
    id: string;
  };
}

export interface WebhookProcessingResult {
  processed: boolean;
  paymentId: string;
  newStatus: PaymentStatusType;
  error?: string;
}
