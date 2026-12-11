import { isInstagramKey } from '../channels/contactKey';
import fs from 'fs';

export function isSocketReady(sock: any): boolean {
  return !!(sock && sock.user);
}
export function estimateWhatsAppContentBytes(content: any) {
  try {
    if (Buffer.isBuffer(content)) return content.length;
    if (content && typeof content === 'object') {
      let bytes = 0;
      for (const value of Object.values(content)) {
        if (Buffer.isBuffer(value)) bytes += value.length;
        else if (typeof value === 'string') bytes += Buffer.byteLength(value);
      }
      return bytes || Buffer.byteLength(JSON.stringify(content));
    }
    return Buffer.byteLength(String(content || ''));
  } catch {
    return 0;
  }
}
export function getWhatsAppContentType(content: any) {
  if (content?.image) return 'image';
  if (content?.video) return 'video';
  if (content?.audio) return 'audio';
  if (content?.document) return 'document';
  if (content?.text) return 'text';
  return 'message';
}
export function extractSingleR2DocLinkForAutoSend(message: string): { url: string; caption: string; filenameHint: string } | null {
  const raw = String(message || '').trim();
  if (!raw) return null;

  const m = raw.match(/^\s*Link:\s*(https?:\/\/\S+)\s*$/im);
  if (!m?.[1]) return null;

  const url = String(m[1] || '').trim();
  if (!/^https?:\/\//i.test(url)) return null;
  if (!url.includes('r2.dev')) return null;
  if (!url.includes('/dr-obras/')) return null;

  // Guard: avoid surprising behavior when multiple links exist.
  const allLinks = raw.match(/https?:\/\/\S+/gi) || [];
  if (allLinks.length !== 1) return null;

  const caption = raw
    .split(/\r?\n/)
    .filter((line) => !/^\s*Link:\s*https?:\/\//i.test(line))
    .join('\n')
    .trim();

  const lastSeg = (() => {
    try {
      const u = new URL(url);
      const pathname = decodeURIComponent(u.pathname || '');
      const seg = pathname.split('/').filter(Boolean).slice(-1)[0] || 'arquivo';
      return seg.replace(/[^a-zA-Z0-9_.-]+/g, '_');
    } catch {
      return 'arquivo';
    }
  })();

  const filenameHint = lastSeg.length > 2 ? lastSeg : 'arquivo';
  return { url, caption, filenameHint };
}
/**
 * Funções Utilitárias de Normalização e Memória
 */
export function normalizePhoneToJid(phoneRaw: string): string {
  if (isInstagramKey(phoneRaw)) throw new Error(`Contato do Instagram não tem WhatsApp: "${phoneRaw}"`);
  const digits = String(phoneRaw || '').replace(/\D+/g, '');
  if (!digits) throw new Error(`Telefone inválido: "${phoneRaw}"`);

  // Some users type numbers with trunk prefix (ex: 0 + DDD + number)
  // or carrier selection (ex: 0 + operadora + DDD + number).
  // Strip leading zeros BEFORE deciding whether to add the country code.
  let normalized = digits.replace(/^0+/, '');
  if (!normalized) throw new Error(`Telefone inválido: "${phoneRaw}"`);

  // Brazil carrier selection prefix (0 + XX + DDD + number) is still common.
  // Example: 0 12 12 9 9999 9999 (Embratel 12 + DDD 12 + mobile)
  // After stripping leading zeros we may have: 12 12 9 9999 9999 (starts with carrier code)
  // Heuristic: if number doesn't start with 55 and begins with a known carrier code,
  // drop the carrier code when the remainder looks like a BR local number.
  if (!normalized.startsWith('55')) {
    const carrierCodes = new Set(['12', '13', '14', '15', '16', '17', '18', '19', '21', '23', '25', '31', '41', '43']);
    if (normalized.length >= 12) {
      const maybeCarrier = normalized.slice(0, 2);
      if (carrierCodes.has(maybeCarrier)) {
        const remainder = normalized.slice(2);
        if (remainder.length === 10 || remainder.length === 11) {
          normalized = remainder;
        }
      }
    }
  }

  if (!normalized.startsWith('55') && (normalized.length === 10 || normalized.length === 11)) {
    normalized = `55${normalized}`;
  }

  if (normalized.length < 10) throw new Error(`Telefone inválido (curto demais): ${normalized}`);
  return `${normalized}@s.whatsapp.net`;
}
export async function streamToBuffer(stream: AsyncIterable<Uint8Array>, maxBytes: number): Promise<{ buffer: Buffer; sizeBytes: number }> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const b = Buffer.from(chunk);
    total += b.length;
    if (total > maxBytes) {
      throw new Error(`Arquivo excede limite de ${(maxBytes / (1024 * 1024)).toFixed(0)}MB.`);
    }
    chunks.push(b);
  }
  return { buffer: Buffer.concat(chunks), sizeBytes: total };
}
export function previewForLog(text: string, max = 180) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max)}…`;
}
export function shouldLogPii() {
  return String(process.env.WHATSAPP_LOG_PII || '').trim() === '1';
}
export function safeReadJsonFile(filePath: string): any | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 2) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
export function safeUnlink(filePath: string) {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore
  }
}
export function sleep(ms: number) {
  const t = Math.max(0, Math.round(Number(ms) || 0));
  return new Promise((r) => setTimeout(r, t));
}
export function unwrapBaileysMessage(message: any): any {
  let m = message;
  // WhatsApp/Baileys pode encapsular conteúdo em vários wrappers.
  // Mantemos uma profundidade pequena pra evitar loop caso venha algo inesperado.
  for (let i = 0; i < 8; i++) {
    // Edição de mensagem (algumas versões chegam via protocolMessage)
    if (m?.protocolMessage?.editedMessage?.message) {
      m = m.protocolMessage.editedMessage.message;
      continue;
    }
    if (m?.ephemeralMessage?.message) {
      m = m.ephemeralMessage.message;
      continue;
    }
    if (m?.viewOnceMessageV2?.message) {
      m = m.viewOnceMessageV2.message;
      continue;
    }
    if (m?.viewOnceMessageV2Extension?.message) {
      m = m.viewOnceMessageV2Extension.message;
      continue;
    }
    if (m?.editedMessage?.message) {
      m = m.editedMessage.message;
      continue;
    }
    break;
  }
  return m;
}
