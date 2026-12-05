/**
 * ============================================
 * PAYMENT PROVIDERS REGISTRY (TypeScript)
 * ============================================
 * Exporta e registra todos os providers disponíveis
 */

import { IPaymentProvider } from '../../../types/payment.types';

// Importa apenas os providers utilizados
import { MercadoPagoSplitProvider } from './mercadoPagoSplit.provider';
import { MercadoPagoProvider } from './mercadoPago.provider';
import { ManualPixProvider } from './manualPix.provider';

/**
 * Registry de todos os providers disponíveis
 */
export const PAYMENT_PROVIDERS = new Map<string, IPaymentProvider>([
  ['mercado_pago_split', new MercadoPagoSplitProvider()],
  ['mercado_pago', new MercadoPagoProvider()],
  ['manual_pix', new ManualPixProvider()]
]);

/**
 * Obtém provider por nome
 */
export function getProvider(name: string): IPaymentProvider | undefined {
  return PAYMENT_PROVIDERS.get(name);
}

/**
 * Lista todos os providers disponíveis
 */
export function listProviders(): string[] {
  return Array.from(PAYMENT_PROVIDERS.keys());
}

/**
 * Exporta providers individualmente
 */
export {
  MercadoPagoSplitProvider,
  MercadoPagoProvider,
  ManualPixProvider
};

export type PaymentProviderName = 
  | 'mercado_pago_split'
  | 'mercado_pago'
  | 'manual_pix';
