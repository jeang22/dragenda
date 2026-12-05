import axios from 'axios';

export function normalizePhone(phone?: string | null) {
  const digits = String(phone || '').replace(/\D+/g, '');
  return digits || null;
}
export async function sendOfficialTemplate(
  settings: any,
  opts: {
    toPhone: string;
    templateName: string;
    languageCode?: string;
    components?: any[];
  }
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
