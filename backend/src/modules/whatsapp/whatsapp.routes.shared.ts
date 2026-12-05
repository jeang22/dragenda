import axios from 'axios';

export function getCompanyIdFromAuth(req: any): string {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}
export async function validateOfficialSettings(settings: any): Promise<{ displayPhoneNumber?: string; verifiedName?: string }> {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('Configuração da API oficial incompleta (phoneNumberId/accessToken).');

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}?fields=display_phone_number,verified_name`;
  const resp = await axios.get(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    timeout: 15000,
  });
  const data = resp?.data || {};
  return {
    displayPhoneNumber: typeof data.display_phone_number === 'string' ? data.display_phone_number : undefined,
    verifiedName: typeof data.verified_name === 'string' ? data.verified_name : undefined,
  };
}
export async function sendOfficialText(settings: any, toPhone: string, text: string) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('Configuração da API oficial incompleta (phoneNumberId/accessToken).');

  const digits = String(toPhone || '').replace(/\D+/g, '');
  if (!digits) throw new Error('Telefone de destino inválido.');

  const message = String(text || '').trim();
  if (!message) throw new Error('Mensagem vazia.');

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(
    url,
    {
      messaging_product: 'whatsapp',
      to: digits,
      type: 'text',
      text: { body: message },
    },
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 20000,
    }
  );
}
export async function safeStringifyError(err: any) {
  const anyErr = err as any;
  return {
    message: String(anyErr?.message || anyErr || 'Erro'),
    name: typeof anyErr?.name === 'string' ? anyErr.name : undefined,
    status: anyErr?.response?.status,
    data: anyErr?.response?.data,
    stack: typeof anyErr?.stack === 'string' ? anyErr.stack : undefined,
  };
}
export function formatDateBR(date: Date): string {
  try {
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
export function formatTimeBR(date: Date): string {
  try {
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return date.toISOString().slice(11, 16);
  }
}
