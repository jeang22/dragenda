import { appLogger } from '../infra/logger';
import { getDbPool } from '../database';

/**
 * Webhook do Mercado Pago (cobrança SaaS do plano e assinaturas do clube) (Studio Time).
 * Este produto só recebe pagamentos da assinatura do próprio plano ('saas_plan');
 * os demais fluxos de pagamento do sistema original (varejo, ingressos, doações,
 * clube de assinatura da agenda) não existem aqui.
 */

// Cache para prevenir processamento duplicado do mesmo payment_id
export const processingPaymentIds = new Set<string>();
export function maskEmail(email: unknown) {
  const v = String(email || '').trim();
  if (!v || !v.includes('@')) return null;
  const [u, d] = v.split('@');
  const user = u.length <= 2 ? `${u[0] || ''}*` : `${u.slice(0, 2)}***`;
  return `${user}@${d}`;
}
export function maskPhone(phone: unknown) {
  const digits = String(phone || '').replace(/\D+/g, '');
  if (!digits) return null;
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
}
export function safeLogWebhook(event: string, data: Record<string, any>) {
  // Intentionally do not log raw payload to avoid LGPD/PII exposure.
  appLogger.log(`[MP-WEBHOOK] ${event}`, JSON.stringify(data));
}
export async function markWebhookEventOnce(params: {
  provider: string;
  mpPaymentId: string;
  companyId?: string | null;
  externalReference?: string | null;
  status?: string | null;
  payload?: any;
}): Promise<boolean> {
  const pool = getDbPool();
  try {
    const resp = await pool.query(
      `INSERT INTO mp_webhook_events (provider, mp_payment_id, company_id, external_reference, status, payload)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (provider, mp_payment_id) DO NOTHING
       RETURNING id`,
      [
        params.provider,
        params.mpPaymentId,
        params.companyId || null,
        params.externalReference || null,
        params.status || null,
        params.payload ? JSON.stringify(params.payload) : null,
      ]
    );
    return (resp.rowCount ?? 0) > 0;
  } catch {
    // If table isn't present yet, fall back to in-memory lock only.
    return true;
  }
}
/**
 * Token de acesso usado nas cobranças do plano: configuração global da plataforma
 * (global_config.mercado_pago_split.access_token), a mesma lida por /api/billing.
 */
export async function getMercadoPagoToken(): Promise<string | null> {
  try {
    const pool = getDbPool();
    const r = await pool.query("SELECT value FROM global_config WHERE key = 'mercado_pago_split'");
    if (r.rows.length === 0) return null;
    const raw = r.rows[0].value;
    const cfg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const token = String(cfg?.access_token || '').trim();
    return token || null;
  } catch (err: any) {
    appLogger.warn('[MP-WEBHOOK] Erro ao buscar token do global_config:', err?.message || err);
    return null;
  }
}
export async function resolveCompanyIdForPaymentId(paymentId: string): Promise<string | null> {
  const pid = String(paymentId || '').trim();
  if (!pid) return null;
  try {
    const pool = getDbPool();
    const r = await pool.query(
      `SELECT company_id FROM payment_transactions
       WHERE payment_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [pid]
    );
    return String(r.rows[0]?.company_id || '').trim() || null;
  } catch {
    return null;
  }
}
