import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

import { appLogger } from './logger';

let warnedFallback = false;

// Cifra segredos de empresas (ex.: chaves de IA) antes de gravar no banco.
// Trocar SETTINGS_ENCRYPTION_KEY (ou JWT_SECRET, se ela não existir) invalida os segredos já salvos.
function key(): Buffer {
  const own = String(process.env.SETTINGS_ENCRYPTION_KEY || '').trim();
  if (!own && !warnedFallback) {
    warnedFallback = true;
    appLogger.warn('[secretBox] SETTINGS_ENCRYPTION_KEY ausente: usando JWT_SECRET para cifrar segredos.');
  }
  const raw = own || String(process.env.JWT_SECRET || '').trim();
  if (!raw) throw new Error('SETTINGS_ENCRYPTION_KEY/JWT_SECRET ausente para cifrar segredos.');
  return createHash('sha256').update(raw).digest();
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

/** null se a cifra estiver corrompida ou for de outra chave; texto sem prefixo `v1:` (legado) volta como está. */
export function openSecret(sealed: string): string | null {
  const s = String(sealed || '');
  if (!s.startsWith('v1:')) return s;
  const [, iv, tag, data] = s.split(':');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'), { authTagLength: 16 });
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
