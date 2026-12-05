import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, ensureAgendaCompany, canWrite, anyArraySchema, saveSettingValue, anyObjectSchema, upsertReviewLinkSchema } from './agendaConfig.routes.shared';
import { z } from 'zod';
import { replaceBarberServices, listBarberProfessionals, replaceBarberProfessionals, listStockProducts, replaceStockProducts, listStockMovements, replaceStockMovements, getBarberDivergenceReport } from './barberRelationalCatalog.service';
import { getAgendaProfessionalLimit } from './agendaConfig.routes.getAgendaProfessionalLimit';
import { getSettingValue, REVIEW_LINK_SETTING_KEY, computeReviewLink, normalizeAbsoluteUrl } from './agendaConfig.routes.normalizeGoogleReview';

export function registerServicesRoutes(router: Router) {
// PUT /api/agenda/services
router.put('/services', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ services: anyArraySchema }).parse(req.body ?? {});
    const services = await replaceBarberServices(companyId, body.services);

    res.json({ success: true, services, updatedAt: new Date().toISOString(), source: 'relational' });
  } catch (error) {
    next(error);
  }
});
// ===== Professionals =====
router.get('/professionals', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const professionals = await listBarberProfessionals(companyId);
    res.json({ success: true, professionals, updatedAt: null, source: 'relational' });
  } catch (error) {
    next(error);
  }
});
router.put('/professionals', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ professionals: anyArraySchema }).parse(req.body ?? {});

    const professionals = Array.isArray(body.professionals) ? body.professionals.filter((x) => x != null) : [];
    const limit = await getAgendaProfessionalLimit(companyId);
    if (limit && professionals.length > limit) {
      return res.status(400).json({
        success: false,
        code: 'PROFESSIONAL_LIMIT_REACHED',
        message: `Limite de profissionais atingido. Seu plano permite até ${limit}.`,
        limit,
        current: professionals.length,
      });
    }

    const saved = await replaceBarberProfessionals(companyId, professionals);

    res.json({ success: true, professionals: saved, updatedAt: new Date().toISOString(), source: 'relational' });
  } catch (error) {
    next(error);
  }
});
// ===== Clients =====
router.get('/clients', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const { value, updatedAt } = await getSettingValue(companyId, 'agenda_clients');
    res.json({ success: true, clients: Array.isArray(value) ? value : [], updatedAt });
  } catch (error) {
    next(error);
  }
});
router.put('/clients', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ clients: anyArraySchema }).parse(req.body ?? {});
    const updatedAt = await saveSettingValue(companyId, 'agenda_clients', body.clients);

    res.json({ success: true, clients: body.clients, updatedAt });
  } catch (error) {
    next(error);
  }
});
// ===== UI =====
router.get('/ui', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const { value, updatedAt } = await getSettingValue(companyId, 'agenda_ui');
    const v = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    res.json({ success: true, ui: v, updatedAt });
  } catch (error) {
    next(error);
  }
});
router.put('/ui', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ ui: anyObjectSchema }).parse(req.body ?? {});
    const updatedAt = await saveSettingValue(companyId, 'agenda_ui', body.ui);

    res.json({ success: true, ui: body.ui, updatedAt });
  } catch (error) {
    next(error);
  }
});
// ===== Stock =====
router.get('/stock/products', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const products = await listStockProducts(companyId);
    res.json({ success: true, products, updatedAt: null, source: 'relational' });
  } catch (error) {
    next(error);
  }
});
router.put('/stock/products', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ products: anyArraySchema }).parse(req.body ?? {});
    const products = await replaceStockProducts(companyId, body.products);

    res.json({ success: true, products, updatedAt: new Date().toISOString(), source: 'relational' });
  } catch (error) {
    next(error);
  }
});
router.get('/stock/movements', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const movements = await listStockMovements(companyId);
    res.json({ success: true, movements, updatedAt: null, source: 'relational' });
  } catch (error) {
    next(error);
  }
});
router.put('/stock/movements', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = z.object({ movements: anyArraySchema }).parse(req.body ?? {});
    const movements = await replaceStockMovements(companyId, body.movements);

    res.json({ success: true, movements, updatedAt: new Date().toISOString(), source: 'relational' });
  } catch (error) {
    next(error);
  }
});
router.get('/hardening/divergence', async (req: AuthenticatedRequest, res, next) => {
  try {
    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });
    const report = await getBarberDivergenceReport();
    res.json({ success: true, report, mismatches: report.filter((r) => r.mismatch) });
  } catch (error) {
    next(error);
  }
});
// ===== Review Link (WhatsApp template: {{link_avaliacao}}) =====
// GET /api/agenda/review-link
router.get('/review-link', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);
    const { updatedAt } = await getSettingValue(companyId, REVIEW_LINK_SETTING_KEY);
    const link = await computeReviewLink(companyId);
    res.json({ success: true, link, updatedAt });
  } catch (error) {
    next(error);
  }
});
// PUT /api/agenda/review-link
router.put('/review-link', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    await ensureAgendaCompany(companyId);

    const role = String(req.user?.role || '');
    if (!canWrite(role)) return res.status(403).json({ success: false, message: 'Acesso negado.' });

    const body = upsertReviewLinkSchema.parse(req.body ?? {});
    const nextLink = normalizeAbsoluteUrl(body.link);

    const updatedAt = await saveSettingValue(companyId, REVIEW_LINK_SETTING_KEY, nextLink || '');
    const link = await computeReviewLink(companyId);
    res.json({ success: true, link, updatedAt });
  } catch (error) {
    next(error);
  }
});
}
