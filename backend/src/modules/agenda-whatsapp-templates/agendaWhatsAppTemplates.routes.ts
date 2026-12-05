import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../../infra/prisma';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { isAgendaOrAvaliacaoSegment } from '../../utils/segment';

import {
  AGENDA_WHATSAPP_TEMPLATES_SETTING_KEY as SETTING_KEY,
  DEFAULT_AGENDA_WHATSAPP_TEMPLATES as DEFAULT_TEMPLATES,
  STUDIO_AGENDA_WHATSAPP_TEMPLATES,
  getAgendaWhatsAppTemplates,
  normalizeAgendaWhatsAppTemplates as normalizeTemplates,
} from './agendaWhatsAppTemplates.service';

const router = Router();


function getCompanyIdFromAuth(req: AuthenticatedRequest) {
  const companyId = req.user?.companyId;
  if (!companyId) {
    const err = new Error('Usuário sem companyId no token');
    (err as any).statusCode = 401;
    throw err;
  }
  return companyId;
}

function canWrite(role: string) {
  return [
    'admin',
    'company_admin',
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

  return { segment };
}

const saveSchema = z.object({
  templates: z
    .object({
      couponAfterReview: z.string().optional(),
      reviewLink: z.string().optional(),
      bookingConfirmation: z.string().optional(),
      bookingConfirmationBatch: z.string().optional(),
      bookingReminder: z.string().optional(),
      initialMessage: z.string().optional(),
      initialMessageBot: z.string().optional(),
      initialMessageAgent: z.string().optional(),

      botFollowUp15m: z.string().optional(),

      waitlistOffer: z.string().optional(),
      waitlistOfferNoReply: z.string().optional(),
      inactiveNoBooking: z.string().optional(),
      waitlistAutoReturnOffer: z.string().optional(),
    })
    .optional()
    .default({}),
  bookingReminderMinutesBefore: z.number().int().min(1).max(43200).optional(),
  inactiveNoBookingDays: z.number().int().min(1).max(3650).optional(),
  inactiveNoBookingMode: z.enum(['fixed', 'history']).optional(),
  waitlistAutoReturnMax: z.number().int().min(1).max(10).optional(),

  waitlistOfferTtlMinutes: z.number().int().min(1).max(43200).optional(),

  autoMessagesEnabled: z.boolean().optional(),
  autoMessagesEnabledByKey: z
    .object({
      couponAfterReview: z.boolean().optional(),
      reviewLink: z.boolean().optional(),
      bookingConfirmation: z.boolean().optional(),
      bookingReminder: z.boolean().optional(),
      inactiveNoBooking: z.boolean().optional(),
      waitlistAutoReturnOffer: z.boolean().optional(),
    })
    .partial()
    .optional(),
});

router.use(authenticateToken);

// GET /api/agenda/whatsapp/templates
router.get('/whatsapp/templates', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    // Segment-aware defaults + upgrade logic (Studio gets new padrão)
    const normalized = await getAgendaWhatsAppTemplates(companyId);
    return res.json({ success: true, ...normalized });
  } catch (error) {
    next(error);
  }
});

// PUT /api/agenda/whatsapp/templates
router.put('/whatsapp/templates', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const { segment } = await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const payload = saveSchema.parse(req.body ?? {});

    const defaults =
      segment === 'studio'
        ? ({ ...DEFAULT_TEMPLATES, ...STUDIO_AGENDA_WHATSAPP_TEMPLATES } as any)
        : DEFAULT_TEMPLATES;
    const nextValue = normalizeTemplates(payload, defaults);

    await prisma.companySetting.upsert({
      where: { companyId_settingKey: { companyId, settingKey: SETTING_KEY } },
      create: { companyId, settingKey: SETTING_KEY, configValue: nextValue as any },
      update: { configValue: nextValue as any },
    });

    return res.json({ success: true, ...nextValue });
  } catch (error) {
    next(error);
  }
});

export default router;
