import axios from 'axios';

export async function buildEmailAttachments(attachments: any[]) {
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
export function applyTemplate(text: string, vars: { name?: string | null; link?: string | null }) {
  const safe = String(text || '');
  const name = String(vars.name || '').trim();
  const link = String(vars.link || '').trim();
  return safe.split('{nome}').join(name).split('{link}').join(link);
}
export function toHtmlFromText(text: string) {
  const escaped = String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
  return `<!doctype html><html><body style="font-family: Arial, sans-serif; line-height: 1.5;">${escaped}</body></html>`;
}
export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
export function getSendDelayMs() {
  const raw = String(process.env.AVALIACAO_MARKETING_SEND_DELAY_MS || '').trim();
  const n = Number(raw);
  if (!Number.isFinite(n)) return 2000;
  const clamped = Math.max(0, Math.min(Math.round(n), 10 * 60 * 1000));
  return clamped;
}
