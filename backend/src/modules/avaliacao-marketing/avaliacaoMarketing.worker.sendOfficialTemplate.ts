import axios from 'axios';

export function normalizePhone(phone?: string | null) {
  const digits = String(phone || '').replace(/\D+/g, '');
  return digits || null;
}
export async function sendOfficialText(settings: any, toPhone: string, text: string) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = normalizePhone(toPhone);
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
export async function sendOfficialTemplate(
  settings: any,
  opts: { toPhone: string; templateName: string; languageCode?: string; components?: any[] }
) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = normalizePhone(opts.toPhone);
  if (!digits) throw new Error('Telefone de destino inválido.');

  const name = String(opts.templateName || '').trim();
  if (!name) throw new Error('Template WhatsApp inválido.');

  const languageCode = String(opts.languageCode || 'pt_BR').trim() || 'pt_BR';

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(
    url,
    {
      messaging_product: 'whatsapp',
      to: digits,
      type: 'template',
      template: {
        name,
        language: { code: languageCode },
        ...(Array.isArray(opts.components) && opts.components.length > 0 ? { components: opts.components } : {}),
      },
    },
    { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 20000 }
  );
}
export async function sendOfficialMediaByLink(settings: any, opts: { toPhone: string; url: string; mimetype?: string; filename?: string; caption?: string }) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = normalizePhone(opts.toPhone);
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
