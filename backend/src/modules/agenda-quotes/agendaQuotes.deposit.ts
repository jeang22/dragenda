import { randomUUID } from 'crypto';
import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import { env } from '../../config/env';
import { formatDateTimePtBr } from '../../config/timezone';
import { ChannelWindowError, InstagramNotConnectedError, sendToContact } from '../channels/sendToContact';
import { isInstagramKey } from '../channels/contactKey';
import { appendInboxMessage } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { clearAgendaWhatsAppConversationState } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.state';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { createAgendaBooking } from '../agenda-bookings/agendaBookings.service';
import { paymentService } from '../payments/payments.service';
import { notifyAdminWhatsAppText } from '../whatsapp/whatsappSessionHealth.service';
import { getQuoteById, quoteBookingIds, quoteCustomerPhone, updateQuote } from './agendaQuotes.service';
import { getDepositSettings, type DepositSettings } from './agendaQuotes.settings';
import * as M from './agendaQuotes.messages';

export type DepositMode = 'none' | 'manual' | 'auto';
const PENDING = ['PENDING_PAYMENT', 'AWAITING_DEPOSIT'];
/** Mínimo aceito pelo Mercado Pago é 30 min; 1 de folga para a emissão. */
export const PIX_EXPIRES_MINUTES = 31;

export function depositStatusOverride(mode: DepositMode): string | null {
  if (mode === 'auto') return 'PENDING_PAYMENT';
  if (mode === 'manual') return 'AWAITING_DEPOSIT';
  return null;
}

export function resolveDepositMode(quote: { depositCents?: number | null }, settings: DepositSettings): DepositMode {
  if (!settings.enabled || !quote.depositCents || quote.depositCents <= 0) return 'none';
  return settings.mode;
}

function asObject(v: unknown): Record<string, any> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, any>) : {};
}

function when(startsAt: Date) {
  const d = formatDateTimePtBr(startsAt, { day: '2-digit', month: '2-digit' });
  const h = formatDateTimePtBr(startsAt, { hour: '2-digit', minute: '2-digit' });
  return `${d} às ${h}`;
}

/** Envia pela conversa; Instagram fora da janela (ou desconectado) cai no WhatsApp do agendamento. */
async function sendToCustomer(companyId: string, phone: string, text: string, fallbackPhone?: string | null) {
  try {
    await sendToContact(companyId, phone, text);
  } catch (err) {
    const channelBlocked = err instanceof ChannelWindowError || err instanceof InstagramNotConnectedError;
    if (!channelBlocked || !fallbackPhone || fallbackPhone === phone) throw err;
    await sendToContact(companyId, fallbackPhone, text);
  }
  await appendInboxMessage({ companyId, phone, direction: 'out', source: 'bot', text, lastCustomer: false });
}

/** Telefone para novo agendamento do orçamento: cliente do Instagram usa o WhatsApp da 1ª sessão. */
async function quoteBookingPhone(companyId: string, quote: Parameters<typeof quoteCustomerPhone>[0] & { bookingIds?: unknown }): Promise<string | null> {
  const key = await quoteCustomerPhone(quote);
  if (!isInstagramKey(key)) return key;
  const firstId = quoteBookingIds(quote as any)[0];
  if (!firstId) return null;
  const b = await prisma.agendaTotemBooking.findFirst({ where: { id: firstId, companyId }, select: { phone: true } });
  return b?.phone || null;
}

async function confirmationText(companyId: string, b: { startsAt: Date; customerName: string | null; metadata: unknown }) {
  const [templates, company] = await Promise.all([
    getAgendaWhatsAppTemplates(companyId),
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
  ]);
  const text = renderWhatsAppTemplate(templates.templates.bookingConfirmation, {
    nome: b.customerName || '',
    data: formatDateTimePtBr(b.startsAt, { day: '2-digit', month: '2-digit', year: 'numeric' }),
    hora: formatDateTimePtBr(b.startsAt, { hour: '2-digit', minute: '2-digit' }),
    servico: asObject(b.metadata).serviceLabel || 'Tatuagem',
    empresa: String(company?.name || '').trim(),
  });
  return text || 'Agendamento confirmado! ✅';
}

type CreateResult = { ok: true; reply: string; bookingId: string } | { ok: false; conflict: boolean };

/** Cria a 1ª sessão do orçamento aceito e devolve a resposta do bot (confirmação ou instruções do sinal). */
export async function createQuoteBooking(p: {
  companyId: string; phone: string; quoteId: string; startsAt: Date; customerName: string | null; serviceLabel: string; professionalLabel: string | null;
}): Promise<CreateResult> {
  const quote = await getQuoteById(p.companyId, p.quoteId);
  if (!quote || quote.status !== 'aceito') return { ok: false, conflict: false };
  const settings = await getDepositSettings(p.companyId);
  let mode = resolveDepositMode(quote, settings);

  const r = await createAgendaBooking({
    companyId: p.companyId,
    phone: p.phone,
    startsAt: p.startsAt,
    serviceKey: null,
    professionalKey: quote.professionalKey,
    customerName: p.customerName,
    origin: 'whatsapp_booking',
    durationMinutesOverride: quote.sessionMinutes,
    statusOverride: depositStatusOverride(mode),
    metadata: {
      channel: 'whatsapp',
      quoteId: quote.id,
      session: 1,
      sessions: quote.sessions,
      priceCents: quote.totalPriceCents,
      depositCents: quote.depositCents,
      serviceLabel: p.serviceLabel,
      professionalLabel: p.professionalLabel,
    },
  });
  if (!r.ok) return { ok: false, conflict: true };
  const bookingId = r.bookingId;
  const deposit = quote.depositCents || 0;

  let reply: string;
  if (mode === 'auto') {
    const copyPaste = await startAutoDeposit(p.companyId, bookingId, deposit, p).catch((err) => {
      appLogger.warn('[quotes] auto deposit failed, falling back to manual', { quoteId: quote.id, err: String(err?.message || err) });
      return null;
    });
    if (copyPaste) reply = M.depositAutoMessage(deposit, copyPaste, when(p.startsAt));
    else {
      // Sem cobrança automática: segura a vaga até o dono validar, como no modo manual.
      mode = 'manual';
      await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { status: 'AWAITING_DEPOSIT' } });
      reply = M.depositManualMessage(deposit, settings.pixKey, when(p.startsAt));
    }
  } else if (mode === 'manual') {
    reply = M.depositManualMessage(deposit, settings.pixKey, when(p.startsAt));
  } else {
    reply = await confirmationText(p.companyId, { startsAt: p.startsAt, customerName: p.customerName, metadata: { serviceLabel: p.serviceLabel } });
  }

  const updated = await updateQuote(p.companyId, quote.id, {
    bookingIds: [...quoteBookingIds(quote), bookingId],
    depositMode: mode,
    depositStatus: mode === 'none' ? null : 'pendente',
    status: mode === 'none' ? 'agendado' : 'aguardando_sinal',
  });
  if (mode === 'manual') {
    const who = updated.customerName || updated.phoneNorm;
    notifyAdminWhatsAppText(p.companyId, `📌 ${who} reservou ${when(p.startsAt)} e vai mandar o sinal de ${M.formatBRL(deposit)}.\nConfirme no painel quando receber: ${panelLink(updated.conversationId)}`).catch(() => undefined);
  }
  return { ok: true, reply, bookingId };
}

function panelLink(conversationId: string | null) {
  const base = String(env.vitePublicUrl || '').replace(/\/+$/, '');
  return `${base}/painel/conversas${conversationId ? `?c=${conversationId}` : ''}`;
}

/** Cobra o sinal pelo gateway da empresa (Pix). Devolve o copia e cola, ou null se não veio. */
async function startAutoDeposit(companyId: string, bookingId: string, depositCents: number, p: { phone: string; customerName: string | null; serviceLabel: string; startsAt: Date }) {
  const amount = Number((depositCents / 100).toFixed(2));
  const transactionId = randomUUID();
  const payment = await paymentService.createPayment({
    companyId,
    transactionId,
    amount,
    type: 'pix',
    segment: 'service',
    customer: { name: p.customerName || 'Cliente', phone: p.phone },
    description: `Sinal - ${p.serviceLabel} (${when(p.startsAt)})`,
    items: [{ id: 'agenda_booking', title: `Sinal - ${p.serviceLabel}`, description: 'Pagamento de sinal', quantity: 1, unit_price: amount }],
    metadata: { kind: 'agenda_booking', bookingId, paymentMode: 'deposit' },
    // Vence antes da vaga cair (QUOTE_TTL_MINUTES = 35): sem Pix pago depois do horário liberado.
    pixExpiresAt: new Date(Date.now() + PIX_EXPIRES_MINUTES * 60_000),
  });
  const row = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
  await prisma.agendaTotemBooking.update({
    where: { id: bookingId },
    data: {
      metadata: {
        ...asObject(row?.metadata),
        payment: {
          provider: payment.provider, paymentId: payment.paymentId, status: payment.status, amount: payment.amount,
          method: 'pix', mode: 'deposit', transactionId, createdAt: new Date().toISOString(),
        },
      },
    },
  });
  const copyPaste = (payment as any).pixCopyPaste || (payment as any).qrCode;
  return copyPaste ? String(copyPaste) : null;
}

/** Sinal recebido (dono no painel ou webhook). Idempotente: só a primeira chamada confirma e avisa. */
export async function confirmQuoteDeposit(p: { companyId: string; bookingId: string; origin: 'owner' | 'webhook' }) {
  const r = await prisma.agendaTotemBooking.updateMany({
    where: { id: p.bookingId, companyId: p.companyId, status: { in: PENDING } },
    data: { status: 'CONFIRMED' },
  });
  if (!r.count) return { changed: false };

  const b = await prisma.agendaTotemBooking.findFirst({
    where: { id: p.bookingId, companyId: p.companyId },
    select: { id: true, phone: true, startsAt: true, customerName: true, metadata: true },
  });
  if (!b) return { changed: true };
  const quote = asObject(b.metadata).quoteId ? await getQuoteById(p.companyId, String(asObject(b.metadata).quoteId)) : null;
  if (quote) await updateQuote(p.companyId, quote.id, { status: 'agendado', depositStatus: 'pago', depositPaidAt: new Date() });
  const phone = quote ? await quoteCustomerPhone(quote) : b.phone;
  await sendToCustomer(p.companyId, phone, await confirmationText(p.companyId, b), b.phone).catch((err) =>
    appLogger.warn('[quotes] deposit confirmation not sent', { bookingId: b.id, origin: p.origin, err: String(err?.message || err) }),
  );
  return { changed: true };
}

/** Depois que a vaga segura caiu (dono liberou ou Pix expirou): orçamento volta a aceito e o bot oferece outro horário. */
export async function afterQuoteBookingReleased(companyId: string, bookingId: string) {
  const b = await prisma.agendaTotemBooking.findFirst({
    where: { id: bookingId, companyId },
    select: { id: true, phone: true, startsAt: true, customerName: true, metadata: true },
  });
  const quoteId = asObject(b?.metadata).quoteId;
  if (!b || !quoteId) return;
  const quote = await getQuoteById(companyId, String(quoteId));
  if (!quote || quote.status !== 'aguardando_sinal') return;
  await updateQuote(companyId, quote.id, { status: 'aceito', depositStatus: 'liberado' });
  const phone = await quoteCustomerPhone(quote);
  await clearAgendaWhatsAppConversationState(companyId, phone);
  await sendToCustomer(companyId, phone, M.depositReleased(), b.phone).catch(() => undefined);
}

/** Dono libera a vaga segura sem sinal. */
export async function releaseQuoteDeposit(p: { companyId: string; bookingId: string; reason: string }) {
  const r = await prisma.agendaTotemBooking.updateMany({
    where: { id: p.bookingId, companyId: p.companyId, status: { in: PENDING } },
    data: { status: 'CANCELLED' },
  });
  if (!r.count) return { changed: false };
  await afterQuoteBookingReleased(p.companyId, p.bookingId);
  return { changed: true };
}

const REMIND_AFTER_MS = 24 * 60 * 60_000;

/** Sinal manual parado há mais de 24h: lembra o dono uma vez (a vaga continua segura até ele decidir). */
export async function remindPendingManualDepositsTick() {
  const rows = await prisma.agendaTotemBooking.findMany({
    where: { status: 'AWAITING_DEPOSIT', createdAt: { lt: new Date(Date.now() - REMIND_AFTER_MS) } },
    take: 100,
    select: { id: true, companyId: true, startsAt: true, customerName: true, phone: true, metadata: true },
  });
  let reminded = 0;
  for (const row of rows) {
    const meta = asObject(row.metadata);
    if (meta.depositReminderAt) continue;
    await prisma.agendaTotemBooking.update({ where: { id: row.id }, data: { metadata: { ...meta, depositReminderAt: new Date().toISOString() } } });
    const quote = meta.quoteId ? await getQuoteById(row.companyId, String(meta.quoteId)) : null;
    const who = row.customerName || row.phone;
    notifyAdminWhatsAppText(row.companyId, `⏳ O sinal de ${who} (${when(row.startsAt)}) ainda não foi confirmado. Confirme ou libere o horário: ${panelLink(quote?.conversationId ?? null)}`).catch(() => undefined);
    reminded += 1;
  }
  return { reminded };
}

/** Próxima sessão marcada pelo tatuador no painel (sem sinal): numerada a partir das já marcadas. */
export async function createNextSession(companyId: string, quoteId: string, startsAt: Date) {
  const quote = await getQuoteById(companyId, quoteId);
  if (!quote || quote.status !== 'agendado') return { ok: false as const, reason: 'invalid' as const };
  const ids = quoteBookingIds(quote);
  const session = ids.length + 1;
  const desc = String(quote.description || '').trim();
  const phone = await quoteBookingPhone(companyId, quote);
  if (!phone) return { ok: false as const, reason: 'invalid' as const };
  const r = await createAgendaBooking({
    companyId,
    phone,
    startsAt,
    serviceKey: null,
    professionalKey: quote.professionalKey,
    customerName: quote.customerName,
    origin: 'whatsapp_booking',
    durationMinutesOverride: quote.sessionMinutes,
    statusOverride: null,
    metadata: {
      channel: 'panel',
      quoteId: quote.id,
      session,
      sessions: quote.sessions,
      serviceLabel: `Sessão ${session}${quote.sessions ? ` de ${quote.sessions}` : ''}${desc ? ` – ${desc.slice(0, 40)}` : ''}`,
    },
  });
  if (!r.ok) return { ok: false as const, reason: 'conflict' as const };
  await updateQuote(companyId, quote.id, { bookingIds: [...ids, r.bookingId] });
  return { ok: true as const, bookingId: r.bookingId };
}
