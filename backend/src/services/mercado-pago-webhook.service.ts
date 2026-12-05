import { Request, Response } from 'express';
import { getDbPool } from '../database';
import { appLogger } from '../infra/logger';
import { verifyMercadoPagoSignature } from './mercado-pago-webhook.service.verifyMercadoPagoSignature';
import { activateCompanyBillingFromSaasPayment } from './mercado-pago-webhook.service.activateCompanyBillingFromSaasPayment';
import { fetchPaymentWithPolling } from './mercado-pago-webhook.service.fetchPaymentWithPolling';
import { getMercadoPagoToken, markWebhookEventOnce, maskEmail, maskPhone, processingPaymentIds, resolveCompanyIdForPaymentId, safeLogWebhook } from './mercado-pago-webhook.service.shared';

/**
 * Handler principal do webhook do Mercado Pago
 */
export async function handleMercadoPagoWebhook(req: Request, res: Response): Promise<Response> {
  safeLogWebhook('received', {
    path: req.path,
    hasBody: !!req.body,
    queryKeys: Object.keys((req.query as any) || {}),
  });

  let paymentId: string | null = null;

  try {
    const topic = String((req.body as any)?.topic || (req.query as any)?.topic || (req.body as any)?.type || '').trim().toLowerCase();

    // Eventos de assinatura (preapproval) não alteram o estado local: o acesso é
    // liberado pelos pagamentos aprovados de cada ciclo.
    if (topic === 'preapproval') {
      return res.status(200).json({ received: true, ignored: 'preapproval' });
    }

    const body = req.body || {};
    paymentId = body.data?.id || body['data.id'] || body.id || req.query?.['data.id'] || req.query?.id || null;

    // Formato: /v1/payments/12345
    if (!paymentId && body.resource && body.topic === 'payment') {
      const parts = String(body.resource).split('/');
      paymentId = parts[parts.length - 1];
    }

    if (!paymentId) {
      appLogger.warn('[MP-WEBHOOK] PaymentId não encontrado no webhook, ignorando');
      return res.status(200).json({ received: true, ignored: 'no_payment_id' });
    }

    paymentId = String(paymentId);

    // Valida a assinatura ANTES de qualquer chamada externa.
    const sig = verifyMercadoPagoSignature(req, paymentId);
    if (!sig.ok) {
      safeLogWebhook('invalid_signature', {
        paymentId,
        reason: sig.reason || 'invalid',
        hasXSignature: !!req.header('x-signature'),
        hasXRequestId: !!req.header('x-request-id'),
      });
      return res.status(401).json({ received: true, ignored: 'invalid_signature' });
    }

    if (processingPaymentIds.has(paymentId)) {
      appLogger.log(`[MP-WEBHOOK] Webhook duplicado para payment ${paymentId}, ignorando`);
      return res.status(200).json({ received: true, ignored: 'duplicate' });
    }
    processingPaymentIds.add(paymentId);

    let companyId: string | null = (req.params as any)?.companyId ? String((req.params as any).companyId).trim() : null;
    if (!companyId && (req.body as any)?.companyId) {
      companyId = String((req.body as any).companyId).trim() || null;
    }
    if (!companyId) {
      companyId = await resolveCompanyIdForPaymentId(paymentId);
      safeLogWebhook('companyId_resolved', { paymentId, companyId: companyId || null });
    }
    if (!companyId) {
      appLogger.warn('[MP-WEBHOOK] CompanyId não encontrado, não é possível processar');
      return res.status(200).json({ received: true, ignored: 'no_company_id' });
    }

    const token = await getMercadoPagoToken();
    if (!token) {
      appLogger.error('[MP-WEBHOOK] Token do Mercado Pago não configurado (global_config.mercado_pago_split)');
      return res.status(200).json({ received: true, ignored: 'no_token' });
    }

    const payment = await fetchPaymentWithPolling(paymentId, token);
    if (!payment) {
      appLogger.error(`[MP-WEBHOOK] Não foi possível obter dados do pagamento ${paymentId}`);
      return res.status(200).json({ received: true, error: 'payment_not_found' });
    }

    // Idempotência persistida: só o primeiro evento de cada payment_id é processado.
    const inserted = await markWebhookEventOnce({
      provider: 'mercado_pago',
      mpPaymentId: String(payment.id),
      companyId: String(companyId),
      externalReference: payment.external_reference ? String(payment.external_reference) : null,
      status: payment.status ? String(payment.status) : null,
      payload: {
        topic,
        action: String((req.body as any)?.action || '').trim() || null,
        payment: {
          id: String(payment.id),
          status: String(payment.status || ''),
          external_reference: payment.external_reference ? String(payment.external_reference) : null,
          transaction_amount: payment.transaction_amount ?? null,
          payer: {
            email: maskEmail((payment as any)?.payer?.email),
            phone: maskPhone((payment as any)?.payer?.phone?.number),
          },
        },
      },
    });
    if (!inserted) {
      safeLogWebhook('duplicate_db', { paymentId: String(payment.id) });
      return res.status(200).json({ received: true, ignored: 'duplicate_db' });
    }

    safeLogWebhook('fetched', {
      paymentId: String(payment.id),
      status: String(payment.status || ''),
      externalReference: payment.external_reference ? String(payment.external_reference) : null,
      amount: payment.transaction_amount ?? null,
    });

    if (payment.status === 'approved') {
      const externalRef = payment.external_reference;
      if (!externalRef) {
        appLogger.warn('[MP-WEBHOOK] Pagamento aprovado mas sem external_reference');
        return res.status(200).json({ received: true, ignored: 'no_external_reference' });
      }

      const metaKind = String((payment as any)?.metadata?.kind || '').trim().toLowerCase();
      const isSaasPlan = metaKind === 'saas_plan' || String(externalRef).startsWith('saas_plan:');
      if (!isSaasPlan) {
        return res.status(200).json({ received: true, ignored: 'unsupported_payment_kind' });
      }

      const planId = String((payment as any)?.metadata?.planId || (payment as any)?.metadata?.plan_id || '').trim();
      if (!planId) {
        appLogger.warn('[MP-WEBHOOK] saas_plan aprovado sem planId no metadata', { paymentId, externalRef });
        return res.status(200).json({ received: true, processed: false, ignored: 'missing_plan_id' });
      }

      const pool = getDbPool();
      const approvedAt = payment.date_approved ? new Date(payment.date_approved) : new Date();
      const amount = payment.transaction_amount != null ? Number(payment.transaction_amount) : null;

      try {
        await pool.query(
          `UPDATE payment_transactions
           SET status = 'approved', payment_id = $1, amount = COALESCE($2, amount), raw_response = $3, updated_at = NOW()
           WHERE company_id = $4 AND transaction_id = $5 AND provider = 'mercado_pago'`,
          [String(payment.id), amount, JSON.stringify(payment), String(companyId), String(externalRef)]
        );
      } catch (e: any) {
        appLogger.warn('[MP-WEBHOOK] Falha ao atualizar payment_transactions (saas_plan):', e?.message || e);
      }

      try {
        await activateCompanyBillingFromSaasPayment({
          companyId: String(companyId),
          planId,
          mpPaymentId: String(payment.id),
          transactionId: String(externalRef),
          amount,
          approvedAt,
          mpAccessToken: token,
        });
      } catch (e: any) {
        appLogger.warn('[MP-WEBHOOK] Falha ao ativar billing (saas_plan):', e?.message || e);
      }

      appLogger.log('[MP-WEBHOOK] ✅ SaaS Plano ativado', { companyId, planId, externalRef, paymentId });
      return res.status(200).json({ received: true, processed: true, kind: 'saas_plan', status: 'approved' });
    }

    appLogger.log(`[MP-WEBHOOK] Pagamento ${paymentId} com status ${payment.status}`);
    return res.status(200).json({ received: true, status: payment.status });
  } catch (error: any) {
    appLogger.error('[MP-WEBHOOK] Erro ao processar webhook:', error);
    return res.status(500).json({ error: 'Internal server error' });
  } finally {
    if (paymentId && processingPaymentIds.has(paymentId)) {
      processingPaymentIds.delete(paymentId);
    }
  }
}
