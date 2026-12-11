import { randomUUID } from 'crypto';
import { uploadBuffer } from '../../utils/r2Client';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { appendQuoteNote, appendQuoteReference, getOpenQuote } from './agendaQuotes.service';

const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPTS_REFERENCES = ['coletando', 'aguardando_orcamento', 'negociando'];

type Upload = (p: { companyId: string; buffer: Buffer; mime: string; folder: string; filename: string }) => Promise<{ key: string }>;

const r2Upload: Upload = async ({ companyId, buffer, mime, folder, filename }) => {
  const r2Config = await getCompanyR2Account(companyId);
  return uploadBuffer({ buffer, contentType: mime, companyId, folder, filename, r2Config, private: true });
};

export type StoreResult = 'stored' | 'no_quote' | 'not_image' | 'no_storage';

/** Guarda a imagem enviada pelo cliente como referência do orçamento aberto. */
export async function storeQuoteReference(params: {
  companyId: string;
  phone: string;
  buffer: Buffer;
  mime: string;
  upload?: Upload;
  fallbackNote?: string;
}): Promise<StoreResult> {
  const mime = String(params.mime || '').toLowerCase();
  if (!mime.startsWith('image/') || !params.buffer?.length || params.buffer.length > MAX_BYTES) return 'not_image';

  const quote = await getOpenQuote(params.companyId, params.phone);
  if (!quote || !ACCEPTS_REFERENCES.includes(quote.status)) return 'no_quote';

  const ext = mime.split('/')[1]?.replace(/[^a-z0-9]/g, '') || 'jpg';
  try {
    const { key } = await (params.upload ?? r2Upload)({
      companyId: params.companyId,
      buffer: params.buffer,
      mime,
      folder: `quotes/${quote.id}`,
      filename: `${randomUUID()}.${ext}`,
    });
    await appendQuoteReference(params.companyId, quote.id, { key, mime });
    return 'stored';
  } catch {
    // Sem R2 configurado (ou falha no upload): o dono vê a imagem direto no WhatsApp.
    await appendQuoteNote(params.companyId, quote.id, params.fallbackNote ?? 'Cliente enviou uma imagem de referência (ver no WhatsApp).');
    return 'no_storage';
  }
}
