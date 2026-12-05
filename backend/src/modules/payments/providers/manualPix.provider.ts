/**
 * ============================================
 * MANUAL PIX PROVIDER
 * ============================================
 * Provider para gerar PIX manual com chave estática
 */

import axios from 'axios';
import {
  IPaymentProvider,
  CreatePaymentRequest,
  PaymentResult,
  ManualPixCredentials,
  PaymentStatus,
  GatewayCredentials
} from '../../../types/payment.types';

export class ManualPixProvider implements IPaymentProvider {
  readonly name = 'manual_pix' as const;
  
  async createPayment(
    request: CreatePaymentRequest,
    credentials: GatewayCredentials
  ): Promise<PaymentResult> {
    const pixCreds = credentials as ManualPixCredentials;

    if (!pixCreds.pix_key) {
      throw new Error('Chave PIX não configurada');
    }

    // Gera código PIX estático
    const pixPayload = this.generateStaticPixPayload({
      pixKey: pixCreds.pix_key,
      pixKeyType: pixCreds.pix_key_type,
      merchantName: pixCreds.recipient_name || 'Merchant',
      merchantCity: 'SAO PAULO',
      amount: request.amount,
      transactionId: request.transactionId,
      description: request.description
    });

    return {
      success: true,
      provider: 'manual_pix',
      paymentId: request.transactionId,
      status: 'pending',
      transactionId: request.transactionId,
      pixCopyPaste: pixPayload,
      qrCode: pixPayload,
      amount: request.amount,
      createdAt: new Date()
    };
  }

  async getPaymentStatus(
    paymentId: string,
    credentials: GatewayCredentials
  ): Promise<PaymentStatus> {
    // PIX manual sempre fica como pending (precisa confirmação manual)
    return 'pending';
  }

  async validateCredentials(credentials: GatewayCredentials): Promise<boolean> {
    const pixCreds = credentials as ManualPixCredentials;
    return !!pixCreds.pix_key && !!pixCreds.pix_key_type;
  }

  async processWebhook(body: unknown, headers: Record<string, string>): Promise<any> {
    // PIX manual não tem webhook
    throw new Error('PIX manual não suporta webhooks');
  }

  /**
   * Gera payload PIX estático (EMV)
   */
  private generateStaticPixPayload(params: {
    pixKey: string;
    pixKeyType: string;
    merchantName: string;
    merchantCity: string;
    amount: number;
    transactionId: string;
    description?: string;
  }): string {
    // Implementação simplificada do PIX EMV
    const { pixKey, merchantName, merchantCity, amount, transactionId } = params;
    
    // Formata chave PIX baseado no tipo
    let formattedKey = pixKey;
    if (params.pixKeyType === 'cpf' || params.pixKeyType === 'cnpj') {
      formattedKey = pixKey.replace(/\D/g, '');
    }

    // Monta payload EMV simplificado
    const payload = `00020126${this.padLeft(59 + formattedKey.length)}0014BR.GOV.BCB.PIX01${this.padLeft(formattedKey.length)}${formattedKey}`;
    const merchantInfo = `52040000530398654${String(amount.toFixed(2)).padStart(2, '0')}5802BR59${this.padLeft(merchantName.length)}${merchantName}60${this.padLeft(merchantCity.length)}${merchantCity}`;
    const txId = `62${this.padLeft(transactionId.length + 4)}05${this.padLeft(transactionId.length)}${transactionId}`;
    const fullPayload = `${payload}${merchantInfo}${txId}6304`;
    
    // CRC seria calculado aqui (simplificado)
    return `${fullPayload}0000`;
  }

  private padLeft(num: number): string {
    return String(num).padStart(2, '0');
  }
}
