import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, createReviewCampaignSchema, activateReviewCampaignParamsSchema, updateReviewCampaignParamsSchema, updateReviewCampaignBodySchema } from './agendaConfig.routes.shared';
import { listAgendaReviewCampaigns, normalizeReviewForm, getActiveAgendaReviewCampaign, AGENDA_REVIEW_CAMPAIGN_KIND, isAgendaReviewCampaign } from './agendaConfig.routes.normalizeGoogleReview';
import { prisma } from '../../infra/prisma';
import { listBarberServices } from './barberRelationalCatalog.service';

export function registerReviewcampaignsRoutes(router: Router) {
// GET /api/agenda/review-campaigns
router.get('/review-campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    const items = await listAgendaReviewCampaigns(companyId);
    res.json({
      success: true,
      items: items.map((c) => {
        const filters = (c.filters && typeof c.filters === 'object' && !Array.isArray(c.filters) ? c.filters : {}) as any;
        const reviewForm = normalizeReviewForm(filters.reviewForm);
        return {
          id: c.id,
          name: c.name,
          status: c.status,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
          reviewForm,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
});
// GET /api/agenda/review-campaigns/active
router.get('/review-campaigns/active', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    const active = await getActiveAgendaReviewCampaign(companyId);
    if (!active) return res.json({ success: true, campaign: null });
    const filters = (active.filters && typeof active.filters === 'object' && !Array.isArray(active.filters) ? active.filters : {}) as any;
    const reviewForm = normalizeReviewForm(filters.reviewForm);
    return res.json({
      success: true,
      campaign: {
        id: active.id,
        name: active.name,
        status: active.status,
        createdAt: active.createdAt.toISOString(),
        updatedAt: active.updatedAt.toISOString(),
        reviewForm,
      },
    });
  } catch (error) {
    next(error);
  }
});
// POST /api/agenda/review-campaigns
router.post('/review-campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = createReviewCampaignSchema.parse(req.body ?? {});
    const reviewForm = normalizeReviewForm(body.reviewForm);
    const status = body.active ? 'active' : 'draft';

    const created = await prisma.avaliacaoCampaign.create({
      data: {
        companyId,
        name: body.name,
        channel: 'whatsapp',
        messageText: 'reviewLink',
        status,
        filters: {
          kind: AGENDA_REVIEW_CAMPAIGN_KIND,
          reviewForm,
        } as any,
      },
      select: { id: true, name: true, status: true, createdAt: true, updatedAt: true, filters: true },
    });

    if (body.active) {
      const all = await listAgendaReviewCampaigns(companyId);
      const idsToDeactivate = all
        .filter((c) => c.id !== created.id && String(c.status || '').trim().toLowerCase() === 'active')
        .map((c) => c.id);
      if (idsToDeactivate.length) {
        await prisma.avaliacaoCampaign.updateMany({ where: { id: { in: idsToDeactivate } }, data: { status: 'inactive' } });
      }
    }

    const filters = (created.filters && typeof created.filters === 'object' && !Array.isArray(created.filters) ? created.filters : {}) as any;
    res.json({
      success: true,
      campaign: {
        id: created.id,
        name: created.name,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        reviewForm: normalizeReviewForm(filters.reviewForm),
      },
    });
  } catch (error) {
    next(error);
  }
});
// PATCH /api/agenda/review-campaigns/:id/activate
router.patch('/review-campaigns/:id/activate', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const { id } = activateReviewCampaignParamsSchema.parse(req.params);
    const all = await listAgendaReviewCampaigns(companyId);
    const target = all.find((c) => c.id === id);
    if (!target) return res.status(404).json({ success: false, message: 'Avaliação não encontrada.' });

    const idsToDeactivate = all
      .filter((c) => c.id !== id && String(c.status || '').trim().toLowerCase() === 'active')
      .map((c) => c.id);

    await prisma.$transaction(async (tx) => {
      if (idsToDeactivate.length) {
        await tx.avaliacaoCampaign.updateMany({ where: { id: { in: idsToDeactivate } }, data: { status: 'inactive' } });
      }
      await tx.avaliacaoCampaign.update({ where: { id }, data: { status: 'active' } });
    });

    const active = await getActiveAgendaReviewCampaign(companyId);
    if (!active) return res.json({ success: true, campaign: null });
    const filters = (active.filters && typeof active.filters === 'object' && !Array.isArray(active.filters) ? active.filters : {}) as any;
    return res.json({
      success: true,
      campaign: {
        id: active.id,
        name: active.name,
        status: active.status,
        createdAt: active.createdAt.toISOString(),
        updatedAt: active.updatedAt.toISOString(),
        reviewForm: normalizeReviewForm(filters.reviewForm),
      },
    });
  } catch (error) {
    next(error);
  }
});
// PATCH /api/agenda/review-campaigns/:id
// Atualiza somente campos do reviewForm (ex.: textos das perguntas)
router.patch('/review-campaigns/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const { id } = updateReviewCampaignParamsSchema.parse(req.params);
    const body = updateReviewCampaignBodySchema.parse(req.body ?? {});

    const current = await prisma.avaliacaoCampaign.findFirst({
      where: { id, companyId },
      select: { id: true, name: true, status: true, createdAt: true, updatedAt: true, filters: true },
    });
    if (!current) return res.status(404).json({ success: false, message: 'Avaliação não encontrada.' });
    if (!isAgendaReviewCampaign(current)) return res.status(404).json({ success: false, message: 'Avaliação não encontrada.' });

    const currentFilters =
      current.filters && typeof current.filters === 'object' && !Array.isArray(current.filters) ? (current.filters as any) : {};
    const currentReviewForm = normalizeReviewForm(currentFilters.reviewForm);

    const incoming = body.reviewForm && typeof body.reviewForm === 'object' ? body.reviewForm : null;
    const nextRaw = {
      ...currentReviewForm,
      ...(incoming ? { askServiceProfessional: (incoming as any).askServiceProfessional } : null),
      ...(incoming ? { askService: (incoming as any).askService } : null),
      ...(incoming ? { askProfessional: (incoming as any).askProfessional } : null),
      googleReview: {
        ...currentReviewForm.googleReview,
        ...(incoming?.googleReview && typeof incoming.googleReview === 'object' ? (incoming.googleReview as any) : null),
      },
      questions: {
        ...currentReviewForm.questions,
        ...(incoming?.questions && typeof incoming.questions === 'object' ? (incoming.questions as any) : null),
      },
    };

    // Se askServiceProfessional não veio, não sobrescreve
    if (incoming && !Object.prototype.hasOwnProperty.call(incoming, 'askServiceProfessional')) {
      (nextRaw as any).askServiceProfessional = currentReviewForm.askServiceProfessional;
    }

    if (incoming && !Object.prototype.hasOwnProperty.call(incoming, 'askService')) {
      (nextRaw as any).askService = currentReviewForm.askService;
    }

    if (incoming && !Object.prototype.hasOwnProperty.call(incoming, 'askProfessional')) {
      (nextRaw as any).askProfessional = currentReviewForm.askProfessional;
    }

    const nextReviewForm = normalizeReviewForm(nextRaw);

    const updated = await prisma.avaliacaoCampaign.update({
      where: { id },
      data: {
        filters: {
          ...currentFilters,
          kind: AGENDA_REVIEW_CAMPAIGN_KIND,
          reviewForm: nextReviewForm,
        } as any,
      },
      select: { id: true, name: true, status: true, createdAt: true, updatedAt: true, filters: true },
    });

    const updatedFilters =
      updated.filters && typeof updated.filters === 'object' && !Array.isArray(updated.filters) ? (updated.filters as any) : {};
    return res.json({
      success: true,
      campaign: {
        id: updated.id,
        name: updated.name,
        status: updated.status,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        reviewForm: normalizeReviewForm(updatedFilters.reviewForm),
      },
    });
  } catch (error) {
    next(error);
  }
});
// ===== Services =====
// GET /api/agenda/services
router.get('/services', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const services = await listBarberServices(companyId);
    res.json({ success: true, services, updatedAt: null, source: 'relational' });
  } catch (error) {
    next(error);
  }
});
}
