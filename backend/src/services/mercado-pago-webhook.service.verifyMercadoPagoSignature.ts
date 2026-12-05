import crypto from 'crypto';
import { Request } from 'express';

export function getMpWebhookSecret() {
  return (
    process.env.MP_WEBHOOK_SIGNATURE_SECRET ||
    process.env.MERCADO_PAGO_WEBHOOK_SIGNATURE_SECRET ||
    process.env.MERCADO_PAGO_WEBHOOK_SECRET ||
    ''
  ).trim();
}
export function parseKeyValueHeader(headerValue: string): Record<string, string> {
  const out: Record<string, string> = {};
  String(headerValue || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((pair) => {
      const idx = pair.indexOf('=');
      if (idx <= 0) return;
      const k = pair.slice(0, idx).trim();
      const v = pair.slice(idx + 1).trim();
      if (k) out[k] = v;
    });
  return out;
}
export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  const a = Buffer.from(String(aHex || ''), 'hex');
  const b = Buffer.from(String(bHex || ''), 'hex');
  if (a.length === 0 || b.length === 0) return false;
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
export function computeMpSignature(params: { secret: string; id: string; requestId: string; ts: string }): string {
  const manifest = `id:${params.id};request-id:${params.requestId};ts:${params.ts};`;
  return crypto.createHmac('sha256', params.secret).update(manifest).digest('hex');
}
export function getWebhookCandidateIds(req: Request, paymentId: string | null): string[] {
  const body: any = req.body || {};
  const query: any = (req.query as any) || {};

  const candidates = new Set<string>();

  const resource = String(body?.resource || '').trim();
  if (resource) candidates.add(resource);

  const dataIdUrl = String(body?.data?.id_url || body?.['data.id_url'] || '').trim();
  if (dataIdUrl) candidates.add(dataIdUrl);

  const dataId = String(body?.data?.id || body?.['data.id'] || query?.['data.id'] || query?.id || body?.id || '').trim();
  if (dataId) candidates.add(dataId);

  if (paymentId) {
    candidates.add(String(paymentId));
    candidates.add(`https://api.mercadopago.com/v1/payments/${paymentId}`);
  }

  return Array.from(candidates).filter(Boolean);
}
export function verifyMercadoPagoSignature(req: Request, paymentId: string | null): { ok: boolean; reason?: string } {
  const secret = getMpWebhookSecret();
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  if (!secret) {
    if (isProd) return { ok: false, reason: 'missing_secret' };
    return { ok: true, reason: 'skipped_no_secret_nonprod' };
  }

  const xSignature = String(req.header('x-signature') || '').trim();
  const xRequestId = String(req.header('x-request-id') || '').trim();
  if (!xSignature) return { ok: false, reason: 'missing_x_signature' };
  if (!xRequestId) return { ok: false, reason: 'missing_x_request_id' };

  const parsed = parseKeyValueHeader(xSignature);
  const ts = String(parsed.ts || '').trim();
  const v1 = String(parsed.v1 || '').trim();
  if (!ts || !v1) return { ok: false, reason: 'invalid_x_signature_format' };

  const candidates = getWebhookCandidateIds(req, paymentId);
  if (candidates.length === 0) return { ok: false, reason: 'missing_id' };

  for (const id of candidates) {
    const expected = computeMpSignature({ secret, id, requestId: xRequestId, ts });
    if (timingSafeEqualHex(expected, v1)) {
      return { ok: true };
    }
  }

  return { ok: false, reason: 'signature_mismatch' };
}
