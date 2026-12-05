import { type AuthenticatedRequest } from '../../middlewares/auth';
import axios from 'axios';
import { z } from 'zod';
import { MarketingMediaAttachment } from './avaliacaoMarketing.routes.types';

export function normalizeEmail(email?: string | null) {
  const raw = String(email || '').trim().toLowerCase();
  return raw || null;
}
export function getCompanyIdFromAuth(req: AuthenticatedRequest): string {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}
export async function sendOfficialText(settings: any, toPhone: string, text: string) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = String(toPhone || '').replace(/\D+/g, '');
  if (!digits) throw new Error('Telefone de destino inválido.');

  const message = String(text || '').trim();
  if (!message) throw new Error('Mensagem vazia.');

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(
    url,
    { messaging_product: 'whatsapp', to: digits, type: 'text', text: { body: message } },
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 20000 }
  );
}
export function applyTemplate(text: string, vars: { name?: string | null; link?: string | null }) {
  const safe = String(text || '');
  const name = String(vars.name || '').trim();
  const link = String(vars.link || '').trim();
  return safe
    .split('{nome}').join(name)
    .split('{link}').join(link);
}
export function toHtmlFromText(text: string) {
  const escaped = String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
  return `<!doctype html><html><body style="font-family: Arial, sans-serif; line-height: 1.5;">${escaped}</body></html>`;
}
export async function buildEmailAttachments(attachments: MarketingMediaAttachment[]) {
  const list = Array.isArray(attachments) ? attachments : [];
  if (list.length === 0) return undefined;

  const out: any[] = [];
  for (const a of list.slice(0, 5)) {
    const url = String(a?.url || '').trim();
    if (!url) continue;

    const filename = String(a?.originalName || a?.filename || 'arquivo').trim() || 'arquivo';

    const resp = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 20000,
      maxContentLength: 15 * 1024 * 1024,
    });

    const contentType = String(a?.mimetype || (resp.headers as any)?.['content-type'] || '').trim() || undefined;
    out.push({ filename, content: Buffer.from(resp.data), contentType });
  }

  return out.length > 0 ? out : undefined;
}
export async function sendOfficialMediaByLink(settings: any, opts: { toPhone: string; url: string; mimetype?: string; filename?: string; caption?: string }) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = String(opts.toPhone || '').replace(/\D+/g, '');
  if (!digits) throw new Error('Telefone de destino inválido.');

  const link = String(opts.url || '').trim();
  if (!link) throw new Error('Mídia sem URL.');

  const mime = String(opts.mimetype || '').toLowerCase();
  const caption = String(opts.caption || '').trim();
  const filename = String(opts.filename || '').trim();

  let type: 'image' | 'video' | 'audio' | 'document' = 'document';
  if (mime.startsWith('image/')) type = 'image';
  else if (mime.startsWith('video/')) type = 'video';
  else if (mime.startsWith('audio/')) type = 'audio';

  const payload: any = { messaging_product: 'whatsapp', to: digits, type };
  if (type === 'image') payload.image = { link, ...(caption ? { caption } : {}) };
  else if (type === 'video') payload.video = { link, ...(caption ? { caption } : {}) };
  else if (type === 'audio') payload.audio = { link };
  else payload.document = { link, ...(filename ? { filename } : {}), ...(caption ? { caption } : {}) };

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(url, payload, { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 20000 });
}
export const contactUpsertSchema = z
  .object({
    name: z.string().trim().max(200).optional(),
    email: z.string().trim().max(200).optional(),
    phone: z.string().trim().max(40).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(50).optional(),
    consent: z.boolean().optional(),
    consentOrigin: z.string().trim().max(200).optional(),
    marketingOptOut: z.boolean().optional(),
    optOutEmail: z.boolean().optional(),
    optOutWhatsApp: z.boolean().optional(),
  })
  .strict();
export const campaignQueueSchema = z
  .object({
    contactIds: z.array(z.string().uuid()).max(5000).optional(),
    tagsAny: z.array(z.string().trim().min(1).max(50)).max(50).optional(),
    limit: z.number().int().min(1).max(5000).optional(),
    dryRun: z.boolean().optional(),
  })
  .strict();
export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
export function getDirectSendDelayMs() {
  const raw = String(process.env.AVALIACAO_MARKETING_DIRECT_SEND_DELAY_MS || process.env.AVALIACAO_MARKETING_SEND_DELAY_MS || '').trim();
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(Math.round(n), 10 * 60 * 1000));
}
