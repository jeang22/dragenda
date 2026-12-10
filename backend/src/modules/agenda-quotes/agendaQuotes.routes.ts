import { Router } from 'express';
import { z } from 'zod';
import type { Readable } from 'stream';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { getObject } from '../../utils/r2Client';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { getQuoteById, getQuoteForConversation, quoteBookingIds, quoteReferences, reconcileQuote, syncQuoteStage, updateQuote } from './agendaQuotes.service';
import { confirmQuoteDeposit, createNextSession, releaseQuoteDeposit } from './agendaQuotes.deposit';
import { getDepositSettings, suggestDepositCents } from './agendaQuotes.settings';
import { canResendQuote } from './agendaQuotes.status';
import { QuoteError, sendQuoteOffer } from './agendaQuotes.send';

const router = Router();

export function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}

export function canWrite(role: string) {
  return ['admin', 'company_admin', 'company_operator', 'clinic_admin', 'super_admin', 'superadmin', 'master_admin', 'franchise_admin'].includes(role);
}

router.use(authenticateToken);

// Foto de referência: só pelo painel autenticado da empresa (nunca URL pública).
router.get('/quotes/:id/references/:index', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const params = z.object({ id: z.string().uuid(), index: z.coerce.number().int().min(0) }).parse(req.params);
    const quote = await getQuoteById(companyId, params.id);
    const ref = quote ? quoteReferences(quote)[params.index] : undefined;
    if (!ref) return res.status(404).json({ success: false, message: 'Referência não encontrada.' });

    const obj = await getObject({ key: ref.key, r2Config: await getCompanyR2Account(companyId) });
    res.setHeader('Content-Type', ref.mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    (obj.Body as Readable).pipe(res);
  } catch (e) {
    next(e);
  }
});

function forbidIfReadOnly(req: AuthenticatedRequest) {
  if (!canWrite(String(req.user?.role || ''))) throw new QuoteError('Acesso negado.', 403);
}

function sendError(res: any, next: any, e: unknown) {
  if (e instanceof QuoteError) return res.status(e.statusCode).json({ success: false, message: e.message });
  return next(e);
}

router.get('/quotes/by-conversation/:conversationId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const { conversationId } = z.object({ conversationId: z.string().uuid() }).parse(req.params);
    const [quote, depositSettings] = await Promise.all([getQuoteForConversation(companyId, conversationId), getDepositSettings(companyId)]);
    res.json({
      success: true,
      quote: quote ? { ...quote, referencesCount: quoteReferences(quote).length } : null,
      canResend: quote ? canResendQuote(quote.status) : false,
      depositSettings: { ...depositSettings, pixKey: undefined },
      suggestedDepositCents: quote?.totalPriceCents ? suggestDepositCents(depositSettings, quote.totalPriceCents) : null,
    });
  } catch (e) {
    next(e);
  }
});

const offerSchema = z.object({
  professionalKey: z.string().trim().min(1),
  totalPriceCents: z.number().int().positive().max(100_000_000),
  sessions: z.number().int().min(1).max(20),
  sessionMinutes: z.number().int().min(15).max(720),
  depositCents: z.number().int().min(0),
  messageToCustomer: z.string().trim().max(500).optional().nullable(),
});

router.post('/quotes/:id/send', async (req: AuthenticatedRequest, res, next) => {
  try {
    forbidIfReadOnly(req);
    const companyId = getCompanyIdFromAuth(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const quote = await sendQuoteOffer(companyId, id, offerSchema.parse(req.body ?? {}));
    res.json({ success: true, quote });
  } catch (e) {
    sendError(res, next, e);
  }
});

/** Vaga segura esperando sinal: a última sessão marcada pelo bot. */
async function pendingDepositBooking(companyId: string, id: string) {
  const found = await getQuoteById(companyId, id);
  if (!found) throw new QuoteError('Orçamento não encontrado.', 404);
  const quote = await reconcileQuote(found);
  const bookingId = quoteBookingIds(quote).at(-1);
  if (quote.status !== 'aguardando_sinal' || !bookingId) throw new QuoteError('Este orçamento não está esperando sinal.', 409);
  return bookingId;
}

router.post('/quotes/:id/deposit-received', async (req: AuthenticatedRequest, res, next) => {
  try {
    forbidIfReadOnly(req);
    const companyId = getCompanyIdFromAuth(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const r = await confirmQuoteDeposit({ companyId, bookingId: await pendingDepositBooking(companyId, id), origin: 'owner' });
    if (!r.changed) throw new QuoteError('Este horário não está mais esperando sinal. Atualize a tela.', 409);
    res.json({ success: true, ...r, quote: await getQuoteById(companyId, id) });
  } catch (e) {
    sendError(res, next, e);
  }
});

router.post('/quotes/:id/release', async (req: AuthenticatedRequest, res, next) => {
  try {
    forbidIfReadOnly(req);
    const companyId = getCompanyIdFromAuth(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const quote = await getQuoteById(companyId, id);
    if (quote?.depositMode === 'auto') throw new QuoteError('Pix automático: o horário é liberado sozinho quando o Pix vence (até 35 min).', 409);
    const r = await releaseQuoteDeposit({ companyId, bookingId: await pendingDepositBooking(companyId, id), reason: 'owner' });
    if (!r.changed) throw new QuoteError('Este horário não está mais esperando sinal. Atualize a tela.', 409);
    res.json({ success: true, ...r, quote: await getQuoteById(companyId, id) });
  } catch (e) {
    sendError(res, next, e);
  }
});

router.post('/quotes/:id/sessions', async (req: AuthenticatedRequest, res, next) => {
  try {
    forbidIfReadOnly(req);
    const companyId = getCompanyIdFromAuth(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { startsAt } = z.object({ startsAt: z.coerce.date() }).parse(req.body ?? {});
    const r = await createNextSession(companyId, id, startsAt);
    if (!r.ok && r.reason === 'conflict') throw new QuoteError('Horário indisponível para o tatuador.', 409);
    if (!r.ok) throw new QuoteError('Só dá para marcar sessões de um orçamento já agendado.', 409);
    res.json({ success: true, bookingId: r.bookingId, quote: await getQuoteById(companyId, id) });
  } catch (e) {
    sendError(res, next, e);
  }
});

/** Encerra o orçamento (cliente desistiu fora do WhatsApp, pedido duplicado...). Sessões já marcadas ficam na agenda. */
router.post('/quotes/:id/cancel', async (req: AuthenticatedRequest, res, next) => {
  try {
    forbidIfReadOnly(req);
    const companyId = getCompanyIdFromAuth(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const quote = await getQuoteById(companyId, id);
    if (!quote) throw new QuoteError('Orçamento não encontrado.', 404);
    if (quote.status === 'aguardando_sinal') throw new QuoteError('Libere a vaga do sinal antes de cancelar o orçamento.', 409);
    const updated = await updateQuote(companyId, id, { status: 'cancelado' });
    await syncQuoteStage(updated, 'Orçamento cancelado pelo estúdio');
    res.json({ success: true, quote: updated });
  } catch (e) {
    sendError(res, next, e);
  }
});

export default router;
