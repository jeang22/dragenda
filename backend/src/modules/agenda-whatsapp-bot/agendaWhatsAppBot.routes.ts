import { Router } from 'express';
import { z } from 'zod';

import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { prisma } from '../../infra/prisma';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import { appendInboxMessage, mergeInboxConversationMetadataByPhone } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { buildAgendaWhatsAppInitialMessage, buildAgendaWhatsAppInitialMessageNoSaudacao } from './agendaWhatsAppBot.service';

const router = Router();

function digitsOnly(raw: unknown) {
  return String(raw || '').replace(/\D+/g, '').trim();
}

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
}

function getBotFollowUpMinutes(): number {
  const rawGeneric = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_MINUTES || '').trim();
  const rawLegacy = String(process.env.AGENDA_WHATSAPP_BOT_FOLLOWUP_15M_MINUTES || '').trim();
  const raw = rawGeneric || rawLegacy;

  const n = raw ? Number(raw) : 20;
  if (!Number.isFinite(n)) return 20;
  return Math.max(1, Math.round(n));
}

function getWhatsappMeta(rawMetadata: unknown): any {
  const root = rawMetadata && typeof rawMetadata === 'object' && !Array.isArray(rawMetadata) ? (rawMetadata as any) : {};
  const whatsapp =
    root.whatsapp && typeof root.whatsapp === 'object' && !Array.isArray(root.whatsapp) ? (root.whatsapp as any) : {};
  return whatsapp;
}

async function armBotFollowUpIfNeeded(params: { companyId: string; phone: string }) {
  const companyId = String(params.companyId || '').trim();
  const phone = digitsOnly(params.phone);
  if (!companyId || !phone) return;

  const existing = await prisma.agendaWhatsAppConversation.findUnique({
    where: { companyId_phone: { companyId, phone } },
    select: { metadata: true },
  });

  const meta = getWhatsappMeta(existing?.metadata);
  const now = new Date();

  const patchWhatsapp: any = {
    botInitialMessageSentAt: now.toISOString(),
  };

  if (!meta?.botFollowUp15mArmedAt && !meta?.botFollowUp15mSentAt && !meta?.botFollowUp15mSkippedAt) {
    const minutes = getBotFollowUpMinutes();
    const dueAt = new Date(now.getTime() + minutes * 60_000);
    patchWhatsapp.botFollowUp15mArmedAt = now.toISOString();
    patchWhatsapp.botFollowUp15mDueAt = dueAt.toISOString();
  }

  await mergeInboxConversationMetadataByPhone({
    companyId,
    phone,
    patch: { whatsapp: patchWhatsapp },
  });
}

router.use(authenticateToken);

// POST /api/agenda/whatsapp/bot/send-initial
// Envia a mensagem inicial com o link de agendamento e arma um follow-up automático (20 min por padrão).
router.post('/whatsapp/bot/send-initial', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = z
      .object({
        to: z.string().trim().min(8).max(30),
        mode: z.enum(['bot', 'agent']).optional(),
        noSaudacao: z.boolean().optional(),
        armFollowUp: z.boolean().optional(),
      })
      .parse(req.body ?? {});

    const phone = digitsOnly(payload.to);
    if (!phone) return res.status(400).json({ success: false, message: 'Telefone inválido.' });

    const mode = payload.mode ?? 'bot';
    const text = payload.noSaudacao
      ? await buildAgendaWhatsAppInitialMessageNoSaudacao(companyId, phone, mode)
      : await buildAgendaWhatsAppInitialMessage(companyId, phone, mode);

    await whatsappManager.sendText(companyId, phone, text);

    const appended = await appendInboxMessage({
      companyId,
      phone,
      direction: 'out',
      source: 'bot',
      text,
      statusAfter: 'open',
      lastCustomer: false,
    });

    if (payload.armFollowUp !== false) {
      await armBotFollowUpIfNeeded({ companyId, phone });
    }

    return res.json({ success: true, conversation: appended.conversation, message: appended.message });
  } catch (e) {
    next(e);
  }
});

export default router;
