

export interface MercadoPagoPayment {
  id: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  transaction_amount?: number;
  date_approved?: string;
  payment_method_id?: string;
  payment_type_id?: string;
  metadata?: any;
  payer?: {
    email?: string;
    phone?: { number?: string };
  };
}
