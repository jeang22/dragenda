import { Router, type Response } from 'express';
import { z } from 'zod';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { isAgendaSegment } from '../../utils/segment';
import { prisma } from '../../infra/prisma';
import { validateBookable } from '../public-agenda/publicAgenda.routes';
import {
  QueueError, buildBoard, callNext, finishService, getServiceSettings, joinQueue, leaveQueue, markNoShow, saveServiceSettings, startService,
} from './agendaQueue.service';

const router = Router();
router.use(authenticateToken);

const WRITE_ROLES = ['admin', 'company_admin', 'company_operator', 'clinic_admin', 'super_admin', 'superadmin', 'master_admin', 'franchise_admin'];

async function ctx(req: AuthenticatedRequest, write: boolean) {
  const companyId = req.user?.companyId;
  if (!companyId) throw new QueueError(401, 'Usuário sem empresa no token.');
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { segment: true, active: true } });
  if (!company?.active || !isAgendaSegment(String(company.segment || '').toLowerCase())) throw new QueueError(403, 'Segmento inválido.');
  if (write && !WRITE_ROLES.includes(String(req.user?.role || ''))) throw new QueueError(403, 'Acesso negado.');
  return companyId;
}

const isOpenFor = (companyId: string) => async (professionalKey: string) =>
  (await validateBookable(companyId, null, professionalKey, new Date(), { openIfNoHours: true })) === null;

function fail(res: Response, err: unknown, next: (e: unknown) => void) {
  if (err instanceof QueueError) return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
  return next(err);
}

// GET /api/agenda/queue  (fila do dia + configuração)
router.get('/queue', async (req: AuthenticatedRequest, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const companyId = await ctx(req, false);
    const [board, settings] = await Promise.all([buildBoard(companyId, { isOpen: isOpenFor(companyId) }), getServiceSettings(companyId)]);
    res.json({ ...board, settings });
  } catch (e) {
    fail(res, e, next);
  }
});

// PUT /api/agenda/queue/settings  (modo de atendimento e profissionais em pausa)
router.put('/queue/settings', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = await ctx(req, true);
    const body = z.object({
      mode: z.enum(['appointments', 'walkin']).optional(),
      pausedProfessionalKeys: z.array(z.string().trim().max(120)).max(200).optional(),
    }).parse(req.body ?? {});
    res.json({ success: true, settings: await saveServiceSettings(companyId, body) });
  } catch (e) {
    fail(res, e, next);
  }
});

// POST /api/agenda/queue/tickets  (cliente que chegou no balcão)
router.post('/queue/tickets', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = await ctx(req, true);
    const body = z.object({
      customerName: z.string().trim().min(1).max(120),
      phone: z.string().trim().max(30).optional().nullable(),
      serviceKey: z.string().trim().min(1).max(120),
      professionalKey: z.string().trim().max(120).optional().nullable(),
    }).parse(req.body ?? {});
    const ticket = await joinQueue({
      companyId, customer: null, customerName: body.customerName, phone: body.phone?.replace(/\D/g, '') || null,
      serviceKey: body.serviceKey, professionalKey: body.professionalKey || null, origin: 'counter', isOpen: isOpenFor(companyId),
    });
    res.status(201).json({ success: true, ticketId: ticket.id, number: ticket.number });
  } catch (e) {
    fail(res, e, next);
  }
});

// POST /api/agenda/queue/call  { professionalKey, ticketId? }
router.post('/queue/call', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = await ctx(req, true);
    const body = z.object({ professionalKey: z.string().trim().min(1).max(120), ticketId: z.string().trim().max(120).optional().nullable() }).parse(req.body ?? {});
    const t = await callNext(companyId, body.professionalKey, body.ticketId || null);
    res.json({ success: true, ticketId: t.id, number: t.number });
  } catch (e) {
    fail(res, e, next);
  }
});

const action = (name: string, run: (companyId: string, id: string) => Promise<unknown>) =>
  router.post(`/queue/tickets/:id/${name}`, async (req: AuthenticatedRequest, res, next) => {
    try {
      const companyId = await ctx(req, true);
      await run(companyId, String(req.params.id || '').trim());
      res.json({ success: true });
    } catch (e) {
      fail(res, e, next);
    }
  });

action('start', startService);
action('finish', finishService);
action('no-show', markNoShow);
action('cancel', (companyId, id) => leaveQueue(companyId, id));

export default router;
