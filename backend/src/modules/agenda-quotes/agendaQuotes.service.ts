import type { AgendaQuote, Prisma } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { buildPhoneCandidates, normalizePhone } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.data';
import { isInstagramKey } from '../channels/contactKey';
import { OPEN_STATUSES, stageForQuoteStatus } from './agendaQuotes.status';

export type QuoteReference = { key: string; mime: string; at: string };
export type QuoteNote = { at: string; text: string };

function asArray<T>(raw: unknown): T[] {
  return Array.isArray(raw) ? (raw as T[]) : [];
}

export function quoteReferences(q: Pick<AgendaQuote, 'references'>): QuoteReference[] {
  return asArray<QuoteReference>(q.references);
}

export function quoteNotes(q: Pick<AgendaQuote, 'notes'>): QuoteNote[] {
  return asArray<QuoteNote>(q.notes);
}

export function quoteBookingIds(q: Pick<AgendaQuote, 'bookingIds'>): string[] {
  return asArray<string>(q.bookingIds).map(String);
}

const STALE_MS = 14 * 86_400_000;
const isCancelled = (status: string | undefined) => !status || status === 'CANCELLED' || status === 'CANCELED';

/**
 * O orçamento acompanha o agendamento real: a vaga pode ser cancelada/confirmada por caminhos que não
 * conhecem o orçamento (agenda, bot, site). Também encerra triagem/aceite abandonados.
 * `bookingStatus`: status por id de agendamento (id ausente = apagado).
 */
export function reconcilePatch(
  q: Pick<AgendaQuote, 'status' | 'bookingIds' | 'updatedAt'>,
  bookingStatus: Record<string, string>,
  now = new Date(),
): Prisma.AgendaQuoteUpdateInput | null {
  const ids = quoteBookingIds(q);
  if (q.status === 'aguardando_sinal' && ids.length) {
    const last = bookingStatus[ids[ids.length - 1]];
    if (isCancelled(last)) return { status: 'aceito', depositStatus: 'liberado' };
    if (last === 'CONFIRMED') return { status: 'agendado', depositStatus: 'pago', depositPaidAt: now };
  }
  if (q.status === 'agendado' && ids.length && ids.every((id) => isCancelled(bookingStatus[id]))) return { status: 'aceito' };
  if ((q.status === 'coletando' || q.status === 'aceito') && now.getTime() - q.updatedAt.getTime() > STALE_MS) return { status: 'cancelado' };
  return null;
}

export async function reconcileQuote(quote: AgendaQuote): Promise<AgendaQuote> {
  const ids = quoteBookingIds(quote);
  const rows = ids.length
    ? await prisma.agendaTotemBooking.findMany({ where: { companyId: quote.companyId, id: { in: ids } }, select: { id: true, status: true } })
    : [];
  const patch = reconcilePatch(quote, Object.fromEntries(rows.map((r) => [r.id, String(r.status)])));
  return patch ? updateQuote(quote.companyId, quote.id, patch) : quote;
}

/** Formas do telefone a procurar: com/sem 55 e com/sem o 9 (o WhatsApp de muitos celulares chega sem o 9). */
export function quotePhoneKeys(phone: string): string[] {
  const keys = buildPhoneCandidates(phone);
  return keys.length ? keys : [normalizePhone(phone)];
}

/** Orçamento em andamento do telefone (já reconciliado com o agendamento real). */
export async function getOpenQuote(companyId: string, phone: string): Promise<AgendaQuote | null> {
  const found = await prisma.agendaQuote.findFirst({
    where: { companyId, phoneNorm: { in: quotePhoneKeys(phone) }, status: { in: [...OPEN_STATUSES, 'agendado'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (!found) return null;
  const quote = await reconcileQuote(found);
  return (OPEN_STATUSES as string[]).includes(quote.status) ? quote : null;
}

export async function getLatestQuoteForPhone(companyId: string, phone: string): Promise<AgendaQuote | null> {
  const found = await prisma.agendaQuote.findFirst({
    where: { companyId, phoneNorm: { in: quotePhoneKeys(phone) } },
    orderBy: { createdAt: 'desc' },
  });
  return found ? reconcileQuote(found) : null;
}

export async function getQuoteById(companyId: string, id: string): Promise<AgendaQuote | null> {
  return prisma.agendaQuote.findFirst({ where: { companyId, id } });
}

export async function createQuote(params: { companyId: string; phone: string; conversationId?: string | null; customerName?: string | null }): Promise<AgendaQuote> {
  return prisma.agendaQuote.create({
    data: {
      companyId: params.companyId,
      phoneNorm: normalizePhone(params.phone),
      conversationId: params.conversationId ?? null,
      customerName: params.customerName ?? null,
    },
  });
}

export async function updateQuote(companyId: string, id: string, patch: Prisma.AgendaQuoteUpdateInput): Promise<AgendaQuote> {
  const res = await prisma.agendaQuote.updateMany({ where: { companyId, id }, data: patch as Prisma.AgendaQuoteUpdateManyMutationInput });
  if (!res.count) throw new Error('Orçamento não encontrado.');
  const quote = (await getQuoteById(companyId, id))!;
  if (typeof patch.status === 'string') await syncQuoteStage(quote);
  return quote;
}

/** Leva a etapa do Quadro junto com o status do orçamento (mover à mão depois continua valendo). */
export async function syncQuoteStage(quote: Pick<AgendaQuote, 'companyId' | 'conversationId' | 'phoneNorm' | 'status'>, lostReason?: string | null) {
  const stage = stageForQuoteStatus(quote.status);
  const tail = quote.phoneNorm.slice(-8);
  await prisma.agendaWhatsAppConversation.updateMany({
    where: { companyId: quote.companyId, ...(quote.conversationId ? { id: quote.conversationId } : { phone: { endsWith: tail } }) },
    data: { stage, stageChangedAt: new Date(), ...(stage === 'perdido' ? { lostReason: lostReason ?? null } : {}) },
  });
}

export async function appendQuoteNote(companyId: string, id: string, text: string): Promise<AgendaQuote> {
  const q = await getQuoteById(companyId, id);
  if (!q) throw new Error('Orçamento não encontrado.');
  const notes = [...quoteNotes(q), { at: new Date().toISOString(), text: String(text).slice(0, 2000) }];
  return updateQuote(companyId, id, { notes });
}

export async function appendQuoteReference(companyId: string, id: string, ref: { key: string; mime: string }): Promise<AgendaQuote> {
  const q = await getQuoteById(companyId, id);
  if (!q) throw new Error('Orçamento não encontrado.');
  const references = [...quoteReferences(q), { ...ref, at: new Date().toISOString() }];
  return updateQuote(companyId, id, { references });
}

/** Telefone completo para enviar mensagem (phoneNorm fica sem o 55). */
export async function quoteCustomerPhone(q: Pick<AgendaQuote, 'companyId' | 'conversationId' | 'phoneNorm'>): Promise<string> {
  if (q.conversationId) {
    const convo = await prisma.agendaWhatsAppConversation.findFirst({ where: { id: q.conversationId, companyId: q.companyId }, select: { phone: true } });
    if (convo?.phone) return convo.phone;
  }
  if (isInstagramKey(q.phoneNorm)) return q.phoneNorm;
  return q.phoneNorm.length <= 11 ? `55${q.phoneNorm}` : q.phoneNorm;
}

export async function getQuoteForConversation(companyId: string, conversationId: string): Promise<AgendaQuote | null> {
  const convo = await prisma.agendaWhatsAppConversation.findFirst({ where: { id: conversationId, companyId }, select: { phone: true } });
  if (!convo) return null;
  return getLatestQuoteForPhone(companyId, convo.phone);
}
