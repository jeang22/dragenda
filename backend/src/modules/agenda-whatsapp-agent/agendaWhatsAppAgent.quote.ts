import type { AgendaQuote } from '@prisma/client';
import { prisma } from '../../infra/prisma';
import { env } from '../../config/env';
import type { AgendaServiceItem, AgendaWhatsAppAgentResult, AgendaWhatsAppConversationState } from './agendaWhatsAppAgent.types';
import { saveState } from './agendaWhatsAppAgent.state';
import { detectNo, detectYes, normalizeText } from './agendaWhatsAppAgent.intents';
import { getSettingValue } from '../agenda-config/agendaConfig.routes.normalizeGoogleReview';
import { PRICE_MODE_SETTING_KEY, resolvePriceMode, type PriceMode } from '../agenda-whatsapp-inbox/kanbanStage';
import { appendQuoteNote, createQuote, getOpenQuote, syncQuoteStage, updateQuote } from '../agenda-quotes/agendaQuotes.service';
import { isRefsDone, parseBodyPart, parseQuoteKind, parseQuoteReply, parseSizeCm } from '../agenda-quotes/agendaQuotes.parse';
import * as M from '../agenda-quotes/agendaQuotes.messages';
import { notifyAdminWhatsAppText } from '../whatsapp/whatsappSessionHealth.service';
import { getAgendaProfessionals } from './agendaWhatsAppAgent.data';

/** Serviço sintético da sessão do orçamento: reaproveita o funil data → horário → confirmação. */
export const QUOTE_SERVICE_KEY = '__quote__';

export function isQuoteBooking(state: AgendaWhatsAppConversationState) {
  return Boolean(state.data.quoteId) && state.data.serviceKey === QUOTE_SERVICE_KEY;
}

/** Lista de serviços com a sessão do orçamento, só enquanto ela está sendo agendada (não mexe no cache). */
export function withQuoteService(services: AgendaServiceItem[], state: AgendaWhatsAppConversationState): AgendaServiceItem[] {
  if (!isQuoteBooking(state)) return services;
  return [...services, {
    id: QUOTE_SERVICE_KEY,
    name: state.data.serviceLabel || 'Sessão de tatuagem',
    durationMinutes: state.data.quoteSessionMinutes || 60,
    enabledProfessionalIds: state.data.professionalKey ? [state.data.professionalKey] : [],
  }];
}

type Ctx = {
  state: AgendaWhatsAppConversationState;
  text: string;
  companyId: string;
  phone: string;
  services: AgendaServiceItem[];
  logOutgoing: (companyId: string, reply: string, mode: 'bot' | 'agent') => void;
};

export async function getCompanyPriceMode(companyId: string): Promise<PriceMode> {
  const [company, setting] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { segment: true } }),
    getSettingValue(companyId, PRICE_MODE_SETTING_KEY),
  ]);
  return resolvePriceMode(company?.segment, setting?.value);
}

type Step = 'description' | 'size' | 'body' | 'first' | 'refs';

/** Próximo dado que falta; referências por último (encerra a triagem com "pronto"). */
export function nextQuoteStep(q: Pick<AgendaQuote, 'description' | 'sizeCm' | 'bodyPart' | 'firstTattoo'>): Step {
  if (!q.description) return 'description';
  if (!q.sizeCm) return 'size';
  if (!q.bodyPart) return 'body';
  if (q.firstTattoo == null) return 'first';
  return 'refs';
}

const ASK: Record<Step, () => string> = {
  description: M.askDescription, size: M.askSize, body: M.askBodyPart, first: M.askFirstTattoo, refs: M.askReferences,
};

function mentionsServiceByName(text: string, services: AgendaServiceItem[]) {
  const n = normalizeText(text);
  return services.some((s) => {
    const name = normalizeText(s.name);
    return name.length >= 3 && n.includes(name);
  });
}

async function findConversationId(companyId: string, phone: string): Promise<string | null> {
  const tail = String(phone).replace(/\D/g, '').slice(-8);
  const row = await prisma.agendaWhatsAppConversation.findFirst({
    where: { companyId, phone: { endsWith: tail } },
    orderBy: [{ lastCustomerMessageAt: { sort: 'desc', nulls: 'last' } }],
    select: { id: true },
  });
  return row?.id ?? null;
}

async function reply(ctx: Ctx, text: string): Promise<AgendaWhatsAppAgentResult> {
  ctx.state.lastUpdatedAt = new Date().toISOString();
  await saveState(ctx.companyId, ctx.phone, ctx.state);
  ctx.logOutgoing(ctx.companyId, text, 'agent');
  return { handled: true, companyId: ctx.companyId, reply: text };
}

/** Preenche o que a mensagem já trouxer (tamanho, local) sem perguntar de novo. */
function opportunisticFields(q: AgendaQuote, text: string) {
  const patch: { sizeCm?: number; bodyPart?: string } = {};
  const size = !q.sizeCm ? parseSizeCm(text) : null;
  if (size) patch.sizeCm = size;
  const body = !q.bodyPart ? parseBodyPart(text) : null;
  if (body) patch.bodyPart = body;
  return patch;
}

async function applyToStep(ctx: Ctx, q: AgendaQuote): Promise<AgendaWhatsAppAgentResult> {
  const { text, companyId } = ctx;
  const step = nextQuoteStep(q);
  const patch: Record<string, unknown> = { ...opportunisticFields(q, text) };

  if (step === 'description') patch.description = text.slice(0, 1000);
  if (step === 'size' && !patch.sizeCm) {
    const plain = text.trim().match(/^(\d{1,3})$/);
    if (plain) patch.sizeCm = Number(plain[1]);
    else return reply(ctx, M.askSize());
  }
  if (step === 'body' && !patch.bodyPart) patch.bodyPart = text.trim().slice(0, 80);
  if (step === 'first') {
    if (detectYes(text)) patch.firstTattoo = true;
    else if (detectNo(text)) patch.firstTattoo = false;
    else return reply(ctx, M.askFirstTattoo());
  }
  if (step === 'refs') {
    if (!isRefsDone(text)) {
      await appendQuoteNote(companyId, q.id, text);
      return reply(ctx, 'Anotado! Pode mandar as imagens de referência ou dizer *pronto* quando terminar.');
    }
    return finishTriage(ctx, q);
  }

  const updated = await updateQuote(companyId, q.id, patch);
  return reply(ctx, ASK[nextQuoteStep(updated)]());
}

async function finishTriage(ctx: Ctx, q: AgendaQuote): Promise<AgendaWhatsAppAgentResult> {
  const updated = await updateQuote(ctx.companyId, q.id, { status: 'aguardando_orcamento' });
  notifyAdminWhatsAppText(ctx.companyId, M.ownerSummary(updated, panelLink(updated.conversationId))).catch(() => undefined);
  ctx.state.data.awaitingField = null;
  return reply(ctx, M.sentToArtist());
}

async function startQuote(ctx: Ctx, firstText?: string): Promise<AgendaWhatsAppAgentResult> {
  const customer = await prisma.customer.findFirst({
    where: { companyId: ctx.companyId, phoneNorm: { endsWith: String(ctx.phone).slice(-8) } },
    select: { name: true },
  });
  let q = await createQuote({
    companyId: ctx.companyId,
    phone: ctx.phone,
    conversationId: await findConversationId(ctx.companyId, ctx.phone),
    customerName: customer?.name ?? ctx.state.data.customerName ?? null,
  });
  ctx.state.data.awaitingField = null;
  // Primeira mensagem já descritiva ("rosa fineline de 12cm no antebraço") vira a descrição.
  if (firstText && firstText.trim().length >= 15 && parseQuoteKind(firstText) == null) {
    q = await updateQuote(ctx.companyId, q.id, { description: firstText.slice(0, 1000), ...opportunisticFields(q, firstText) });
  }
  return reply(ctx, ASK[nextQuoteStep(q)]());
}

export function panelLink(conversationId: string | null) {
  const base = String(env.vitePublicUrl || '').replace(/\/+$/, '');
  return `${base}/painel/conversas${conversationId ? `?c=${conversationId}` : ''}`;
}

async function handleQuoteReply(ctx: Ctx, quote: AgendaQuote): Promise<AgendaWhatsAppAgentResult> {
  const answer = parseQuoteReply(ctx.text);
  if (answer === 'accept') {
    const accepted = await updateQuote(ctx.companyId, quote.id, { status: 'aceito' });
    return startQuoteBooking(ctx, accepted);
  }
  if (answer === 'negotiate') {
    await appendQuoteNote(ctx.companyId, quote.id, ctx.text);
    await updateQuote(ctx.companyId, quote.id, { status: 'negociando' });
    const who = quote.customerName || quote.phoneNorm;
    notifyAdminWhatsAppText(ctx.companyId, `💬 ${who} quer conversar sobre o orçamento:
"${ctx.text}"

Responder/novo orçamento: ${panelLink(quote.conversationId)}`).catch(() => undefined);
    return reply(ctx, M.quoteNegotiatingReply());
  }
  if (answer === 'decline') {
    const declined = await updateQuote(ctx.companyId, quote.id, { status: 'recusado' });
    await syncQuoteStage(declined, ctx.text.slice(0, 300));
    return reply(ctx, M.quoteDeclinedReply());
  }
  return reply(ctx, M.quoteReplyOptions());
}

/** Orçamento aceito: prepara o funil normal (data → horário) com o tatuador e a duração do orçamento. */
export async function startQuoteBooking(ctx: Ctx, quote: AgendaQuote): Promise<AgendaWhatsAppAgentResult> {
  const pro = (await getAgendaProfessionals(ctx.companyId)).find((p) => p.id === quote.professionalKey);
  const desc = String(quote.description || '').trim();
  const label = `Sessão 1${quote.sessions && quote.sessions > 1 ? ` de ${quote.sessions}` : ''}${desc ? ` – ${desc.slice(0, 40)}` : ''}`;
  Object.assign(ctx.state.data, {
    quoteId: quote.id,
    serviceKey: QUOTE_SERVICE_KEY,
    serviceLabel: label,
    professionalKey: quote.professionalKey,
    professionalLabel: pro?.name ?? null,
    anyProfessional: false,
    quoteSessionMinutes: quote.sessionMinutes || 60,
    date: null,
    time: null,
    startsAt: null,
    awaitingField: null,
  });
  ctx.state.step = 'collecting';
  const minutes = M.formatDuration(quote.sessionMinutes || 60);
  return reply(ctx, `Oba! 🙌 Vamos marcar a primeira sessão${pro ? ` com ${pro.name}` : ''} (${minutes}). Qual dia fica melhor pra você?`);
}

/** Remarcar sessão de orçamento: a sessão não tem serviço; fixa nome, tatuador e duração do próprio agendamento. */
async function pinQuoteReschedule(ctx: Ctx) {
  if (isQuoteBooking(ctx.state)) return;
  const b = await prisma.agendaTotemBooking.findFirst({
    where: { id: String(ctx.state.data.rescheduleFromBookingId), companyId: ctx.companyId },
    select: { id: true, professionalKey: true, metadata: true },
  });
  const meta = (b?.metadata && typeof b.metadata === 'object' ? b.metadata : {}) as Record<string, any>;
  if (!b || !meta.quoteId) return;
  Object.assign(ctx.state.data, {
    quoteId: String(meta.quoteId),
    serviceKey: QUOTE_SERVICE_KEY,
    serviceLabel: meta.serviceLabel || 'Sessão de tatuagem',
    professionalKey: b.professionalKey,
    professionalLabel: meta.professionalLabel ?? null,
    anyProfessional: false,
    quoteSessionMinutes: Number(meta.durationMinutes) || 60,
  });
}

async function handleDepositProof(ctx: Ctx, quote: AgendaQuote): Promise<AgendaWhatsAppAgentResult> {
  await updateQuote(ctx.companyId, quote.id, { depositProof: { text: ctx.text.slice(0, 500), at: new Date().toISOString() } });
  const who = quote.customerName || quote.phoneNorm;
  notifyAdminWhatsAppText(ctx.companyId, `💸 ${who} disse sobre o sinal:\n"${ctx.text}"\n\nConfira e confirme no painel: ${panelLink(quote.conversationId)}`).catch(() => undefined);
  return reply(ctx, M.depositProofReceived());
}

/**
 * Funil de orçamento (empresas `misto`/`orcamento`). Retorna null para seguir o funil normal de serviços.
 * O passo vem dos campos do orçamento, não do estado da conversa (que expira em 30 min).
 */
export async function handleQuoteFlow(ctx: Ctx): Promise<AgendaWhatsAppAgentResult | null> {
  const mode = await getCompanyPriceMode(ctx.companyId);
  if (mode === 'fixo') return null;
  if (ctx.state.data.rescheduleFromBookingId) {
    await pinQuoteReschedule(ctx);
    return null;
  }

  const quote = await getOpenQuote(ctx.companyId, ctx.phone);

  if (quote?.status === 'coletando') return applyToStep(ctx, quote);

  if (quote && ['aguardando_orcamento', 'negociando', 'aguardando_sinal', 'enviado', 'aceito'].includes(quote.status)) {
    if (quote.status === 'enviado') return handleQuoteReply(ctx, quote);
    if (quote.status === 'aceito') return ctx.state.data.quoteId === quote.id ? null : startQuoteBooking(ctx, quote);
    if (quote.status === 'aguardando_sinal') return handleDepositProof(ctx, quote);
    await appendQuoteNote(ctx.companyId, quote.id, ctx.text);
    return reply(ctx, M.stillWithArtist());
  }

  if (ctx.state.data.awaitingField === 'quote_kind') {
    const kind = parseQuoteKind(ctx.text);
    if (kind === 'custom') return startQuote(ctx);
    if (kind === 'flash') {
      ctx.state.data.awaitingField = null;
      ctx.state.data.quoteKind = 'flash';
      await saveState(ctx.companyId, ctx.phone, ctx.state);
      return null;
    }
    return reply(ctx, M.askKind());
  }

  if (ctx.state.data.quoteKind === 'flash' || ctx.state.data.serviceKey) return null;
  if (mode === 'orcamento') return startQuote(ctx, ctx.text);
  if (mentionsServiceByName(ctx.text, ctx.services)) return null;

  ctx.state.data.awaitingField = 'quote_kind';
  return reply(ctx, M.askKind());
}

/**
 * Vaga segura esperando sinal: a mensagem do cliente ("paguei", comprovante) é do orçamento, antes de qualquer
 * outra triagem (a vaga conta como agendamento ativo e cairia no "encontrei um agendamento seu").
 */
export async function handleQuoteHoldMessage(p: {
  companyId: string; phone: string; state: AgendaWhatsAppConversationState | null; text: string;
  logOutgoing: Ctx['logOutgoing'];
}): Promise<AgendaWhatsAppAgentResult | null> {
  const quote = await getOpenQuote(p.companyId, p.phone);
  if (quote?.status !== 'aguardando_sinal') return null;
  const state = p.state ?? { step: 'collecting', data: {}, lastUpdatedAt: new Date().toISOString() } as AgendaWhatsAppConversationState;
  return handleDepositProof({ state, text: p.text, companyId: p.companyId, phone: p.phone, services: [], logOutgoing: p.logOutgoing }, quote);
}
