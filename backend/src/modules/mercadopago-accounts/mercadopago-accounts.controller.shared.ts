import { MercadoPagoAccountsService } from './mercadopago-accounts.service';

export const paymentService = new MercadoPagoAccountsService();
export const resolveBaseUrl = () => {
  return process.env.MP_URL || 'http://localhost:5050';
};
