import { z } from 'zod';
import { createQuote, getOpenQuote, getQuoteById, updateQuote } from './agendaQuotes.service';
import { storeQuoteReference } from './agendaQuotes.media';
import * as M from './agendaQuotes.messages';
import { upsertInboxConversation } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { notifyAdminWhatsAppText } from '../whatsapp/whatsappSessionHealth.service';
import { panelLink } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.quote';

export const MAX_SITE_QUOTE_IMAGES = 5;
const SITE_NO_STORAGE_NOTE = 'Cliente mandou uma foto de referência pelo site, mas o armazenamento de arquivos não está configurado. Peça a foto no WhatsApp.';

export class SiteQuoteError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const schema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome.').max(80),
  phone: z.string().transform((v) => v.replace(/\D/g, '')).refine((d) => /^(55)?\d{10,11}$/.test(d), 'WhatsApp inválido.'),
  description: z.string().trim().min(5, 'Conte a sua ideia.').max(1000),
  sizeCm: z.coerce.number().int().min(1, 'Tamanho inválido.').max(200, 'Tamanho inválido.'),
  bodyPart: z.string().trim().min(2, 'Informe o local do corpo.').max(80),
  firstTattoo: z.enum(['sim', 'nao']).optional(),
  serviceName: z.string().trim().max(120).optional(),
});

export type SiteQuoteInput = {
  name: string; phone: string; description: string; sizeCm: number; bodyPart: string;
  firstTattoo: boolean | null; serviceName: string | null;
};

export function parseSiteQuoteInput(raw: unknown): SiteQuoteInput {
  const r = schema.safeParse(raw ?? {});
  if (!r.success) throw new SiteQuoteError(r.error.issues[0]?.message || 'Dados inválidos.');
  const d = r.data;
  return {
    name: d.name,
    phone: d.phone.length <= 11 ? `55${d.phone}` : d.phone,
    description: d.description,
    sizeCm: d.sizeCm,
    bodyPart: d.bodyPart,
    firstTattoo: d.firstTattoo ? d.firstTattoo === 'sim' : null,
    serviceName: d.serviceName || null,
  };
}

/** Pedido de orçamento feito pelo site: entra no Quadro igual ao do robô e segue pelo WhatsApp. */
export async function createSiteQuoteRequest(params: {
  companyId: string;
  input: SiteQuoteInput;
  images: Array<{ buffer: Buffer; mime: string }>;
}): Promise<{ quoteId: string; references: number }> {
  const { companyId, input } = params;
  if (await getOpenQuote(companyId, input.phone)) {
    throw new SiteQuoteError('Você já tem um pedido de orçamento em andamento. Vamos te responder pelo WhatsApp.', 409);
  }

  const conversation = await upsertInboxConversation({ companyId, phone: input.phone, lastMessagePreview: 'Pedido de orçamento pelo site' });
  const quote = await createQuote({ companyId, phone: input.phone, conversationId: conversation.id, customerName: input.name });
  await updateQuote(companyId, quote.id, {
    status: 'aguardando_orcamento',
    description: input.serviceName ? `${input.serviceName}: ${input.description}` : input.description,
    sizeCm: input.sizeCm,
    bodyPart: input.bodyPart,
    firstTattoo: input.firstTattoo,
  });

  let references = 0;
  for (const img of params.images.slice(0, MAX_SITE_QUOTE_IMAGES)) {
    if ((await storeQuoteReference({ companyId, phone: input.phone, buffer: img.buffer, mime: img.mime, fallbackNote: SITE_NO_STORAGE_NOTE })) === 'stored') references++;
  }

  const final = (await getQuoteById(companyId, quote.id))!;
  notifyAdminWhatsAppText(companyId, M.ownerSummary(final, panelLink(final.conversationId), 'no site')).catch(() => undefined);
  await enqueueWhatsAppMessage({
    companyId,
    to: input.phone,
    text: M.siteQuoteReceived(input.name),
    priority: 0,
    kind: 'site_quote_received',
    dedupeKey: `site_quote:${quote.id}`,
  }).catch(() => undefined);

  return { quoteId: quote.id, references };
}
