import { Router, type Response } from 'express';
import { z } from 'zod';
import { createManagedRateLimit } from '../../infra/rateLimit';
import { ensureAgendaCompany, getCustomerFromRequest, validateBookable } from '../public-agenda/publicAgenda.routes';
import { QueueError, buildBoard, joinQueue, leaveQueue, myTicket, skipTurn } from './agendaQueue.service';

const router = Router();

const writeLimiter = createManagedRateLimit({
  scope: 'public_write:agenda_queue',
  windowMs: 10 * 60 * 1000,
  max: 120,
  message: { success: false, message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' },
});

const isOpenFor = (companyId: string) => async (professionalKey: string) =>
  (await validateBookable(companyId, null, professionalKey, new Date(), { openIfNoHours: true })) === null;

function fail(res: Response, err: unknown, next: (e: unknown) => void) {
  if (err instanceof QueueError) return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
  return next(err);
}

/** Visão pública da fila: só senhas, nunca nomes ou telefones de outros clientes. */
function publicBoard(board: Awaited<ReturnType<typeof buildBoard>>) {
  const waitingBy = (key: string | null) =>
    board.items.filter((i) => i.status === 'WAITING' && i.professionalKey === key).map((i) => i.number);
  return {
    mode: board.mode,
    open: board.open,
    totalWaiting: board.totalWaiting,
    professionals: board.professionals.map((p) => ({ ...p, waitingNumbers: waitingBy(p.key) })),
    general: { ...board.general, waitingNumbers: waitingBy(null) },
  };
}

// GET /api/public/agenda/:companyId/queue?serviceKey=
router.get('/agenda/:companyId/queue', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const companyId = String(req.params.companyId || '').trim();
    await ensureAgendaCompany(companyId);
    const board = await buildBoard(companyId, { isOpen: isOpenFor(companyId), serviceKey: String(req.query.serviceKey || '').trim() || null });
    res.json({ success: true, ...publicBoard(board) });
  } catch (e) {
    fail(res, e, next);
  }
});

// GET /api/public/agenda/:companyId/queue/me
router.get('/agenda/:companyId/queue/me', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const companyId = String(req.params.companyId || '').trim();
    await ensureAgendaCompany(companyId);
    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Faça login.' });
    const r = await myTicket(companyId, customer.id, { isOpen: isOpenFor(companyId) });
    res.json({ success: true, ticket: r.ticket, recent: r.recent, queue: publicBoard(r.board) });
  } catch (e) {
    fail(res, e, next);
  }
});

const joinSchema = z.object({
  serviceKey: z.string().trim().min(1).max(120),
  /** vazio/null = "geral": o primeiro profissional que ficar livre atende */
  professionalKey: z.string().trim().max(120).optional().nullable(),
});

// POST /api/public/agenda/:companyId/queue/join
router.post('/agenda/:companyId/queue/join', writeLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    await ensureAgendaCompany(companyId);
    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Faça login para entrar na fila.' });
    const body = joinSchema.parse(req.body ?? {});
    const ticket = await joinQueue({
      companyId,
      customer: { id: customer.id, name: customer.name, phone: customer.phoneNorm || customer.phone },
      serviceKey: body.serviceKey,
      professionalKey: body.professionalKey || null,
      origin: 'site',
      isOpen: isOpenFor(companyId),
    });
    res.status(201).json({ success: true, ticketId: ticket.id, number: ticket.number });
  } catch (e) {
    fail(res, e, next);
  }
});

// POST /api/public/agenda/:companyId/queue/:id/skip  (ceder a vez)
router.post('/agenda/:companyId/queue/:id/skip', writeLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    await ensureAgendaCompany(companyId);
    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Faça login.' });
    const r = await skipTurn(companyId, String(req.params.id || '').trim(), customer.id);
    res.json({ success: true, ...r });
  } catch (e) {
    fail(res, e, next);
  }
});

// DELETE /api/public/agenda/:companyId/queue/:id  (sair da fila)
router.delete('/agenda/:companyId/queue/:id', writeLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    await ensureAgendaCompany(companyId);
    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) return res.status(401).json({ success: false, message: 'Faça login.' });
    await leaveQueue(companyId, String(req.params.id || '').trim(), customer.id);
    res.json({ success: true });
  } catch (e) {
    fail(res, e, next);
  }
});

export default router;
