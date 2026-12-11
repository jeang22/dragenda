import { Router } from 'express';
import { z } from 'zod';

import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';
import { ChannelWindowError, InstagramNotConnectedError, sendToContact } from '../channels/sendToContact';
import {
  appendInboxMessage,
  getInboxConversation,
  listInboxConversations,
  listInboxMessages,
  setInboxConversationStatus,
  listKanbanCards,
  setInboxConversationStage,
  type InboxConversationStatus,
} from './agendaWhatsAppInbox.service';
import { clearAgendaWhatsAppConversationState } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.service';
import { appLogger } from '../../infra/logger';

import { PRICE_MODE_SETTING_KEY, STAGES, resolvePriceMode } from './kanbanStage';

const router = Router();

function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return String(companyId);
}

function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
    'company_operator',
    'clinic_admin',
    'super_admin',
    'superadmin',
    'master_admin',
    'franchise_admin',
  ].includes(role);
}

async function ensureAgendaCompany(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true, segment: true, active: true } });
  if (!company || !company.active) {
    const err = new Error('Empresa inválida.');
    (err as any).statusCode = 403;
    throw err;
  }
  const segment = String(company.segment || '').trim().toLowerCase();
  if (!isAgendaOrAvaliacaoSegment(segment)) {
    const err = new Error('Segmento inválido.');
    (err as any).statusCode = 403;
    throw err;
  }
  return segment;
}

async function getPriceMode(companyId: string) {
  const segment = await ensureAgendaCompany(companyId);
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: PRICE_MODE_SETTING_KEY } },
    select: { configValue: true },
  });
  return resolvePriceMode(segment, row?.configValue);
}

router.use(authenticateToken);

router.get('/whatsapp/kanban', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const mode = await getPriceMode(companyId);
    const enabled = mode !== 'fixo';
    // ?modeOnly=1: o menu só precisa saber se o quadro existe.
    const cards = enabled && !req.query.modeOnly ? await listKanbanCards(companyId) : [];
    res.json({ success: true, mode, enabled, cards });
  } catch (e) {
    next(e);
  }
});

router.patch('/whatsapp/inbox/conversations/:conversationId/stage', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    if ((await getPriceMode(companyId)) === 'fixo') return res.status(403).json({ success: false, message: 'Quadro desativado.' });
    if (!canWrite(String(req.user?.role || ''))) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);
    const body = z.object({ stage: z.enum(STAGES), lostReason: z.string().trim().max(300).optional() }).parse(req.body ?? {});
    const conversation = await setInboxConversationStage({ companyId, conversationId: params.conversationId, ...body });
    res.json({ success: true, conversation });
  } catch (e) {
    next(e);
  }
});

router.get('/whatsapp/inbox/conversations', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const query = z
      .object({
        status: z.enum(['open', 'handoff', 'in_progress', 'closed']).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      })
      .parse(req.query ?? {});

    const conversations = await listInboxConversations({
      companyId,
      status: query.status as InboxConversationStatus | undefined,
      limit: query.limit,
    });

    res.json({ success: true, conversations });
  } catch (e) {
    next(e);
  }
});

router.get('/whatsapp/inbox/conversations/:conversationId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);
    const conversation = await getInboxConversation({ companyId, conversationId: params.conversationId });
    res.json({ success: true, conversation });
  } catch (e) {
    next(e);
  }
});

router.get('/whatsapp/inbox/conversations/:conversationId/messages', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);
    const query = z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query ?? {});

    const result = await listInboxMessages({ companyId, conversationId: params.conversationId, limit: query.limit });
    res.json({ success: true, ...result });
  } catch (e) {
    next(e);
  }
});

router.post('/whatsapp/inbox/conversations/:conversationId/send', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);
    const payload = z.object({ text: z.string().trim().min(1).max(2000) }).parse(req.body ?? {});

    const convo = await getInboxConversation({ companyId, conversationId: params.conversationId });

    try {
      await sendToContact(companyId, convo.phone, payload.text, { human: true });
    } catch (err) {
      if (err instanceof ChannelWindowError || err instanceof InstagramNotConnectedError) {
        return res.status(409).json({ success: false, code: 'INSTAGRAM_UNAVAILABLE', message: err.message });
      }
      appLogger.warn('[agenda-whatsapp-inbox] envio falhou', { companyId, err: err instanceof Error ? err.message : String(err) });
      return res.status(409).json({
        success: false,
        code: 'WHATSAPP_UNAVAILABLE',
        message: 'WhatsApp desconectado. Conecte o número em WhatsApp > Conexão e tente de novo.',
      });
    }

    const appended = await appendInboxMessage({
      companyId,
      phone: convo.phone,
      direction: 'out',
      source: 'human',
      text: payload.text,
      statusAfter: 'in_progress',
      lastCustomer: false,
      assignedToUserId: String(req.user?.id || '') || null,
    });

    res.json({ success: true, conversation: appended.conversation, message: appended.message });
  } catch (e) {
    next(e);
  }
});

router.post('/whatsapp/inbox/conversations/:conversationId/close', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);

    const nextConvo = await setInboxConversationStatus({ companyId, conversationId: params.conversationId, status: 'closed' });
    res.json({ success: true, conversation: nextConvo });
  } catch (e) {
    next(e);
  }
});

router.post('/whatsapp/inbox/conversations/:conversationId/return-bot', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const params = z.object({ conversationId: z.string().uuid() }).parse(req.params);

    const convo = await getInboxConversation({ companyId, conversationId: params.conversationId });
    await clearAgendaWhatsAppConversationState(companyId, convo.phone);

    const nextConvo = await setInboxConversationStatus({ companyId, conversationId: params.conversationId, status: 'open' });
    res.json({ success: true, conversation: nextConvo });
  } catch (e) {
    next(e);
  }
});

export default router;
