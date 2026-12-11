/**
 * Chave de contato: o telefone do WhatsApp (só dígitos) ou `ig:<IGSID>` para o Instagram.
 * Conversa, estado do bot, orçamento e opt-out usam essa string como identidade do cliente.
 */
export const INSTAGRAM_PREFIX = 'ig:';

export type ContactChannel = 'whatsapp' | 'instagram';

export function isInstagramKey(key: unknown): boolean {
  return String(key ?? '').trim().startsWith(INSTAGRAM_PREFIX);
}

export function instagramKey(igsid: string): string {
  return `${INSTAGRAM_PREFIX}${String(igsid).trim()}`;
}

export function igsidFromKey(key: string): string | null {
  if (!isInstagramKey(key)) return null;
  const id = String(key).trim().slice(INSTAGRAM_PREFIX.length);
  return id || null;
}

export function contactKeyOrDigits(raw: unknown): string {
  const value = String(raw ?? '').trim();
  if (isInstagramKey(value)) return value;
  return value.replace(/\D+/g, '');
}

export function channelOfKey(key: string): ContactChannel {
  return isInstagramKey(key) ? 'instagram' : 'whatsapp';
}
