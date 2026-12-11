import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import companyUsersRoutes from '../modules/company-users/companyUsers.routes';
import adminAuthRoutes from '../modules/superadmin/adminAuth.routes';
import adminRoutes from '../modules/superadmin/admin.routes';
import companySettingsRoutes from '../modules/company-settings/companySettings.routes';
import aiSettingsRoutes from '../modules/company-settings/aiSettings.routes';
import billingRoutes from './billing.routes';
import { companyInfoRoutes } from '../modules/company-info/company-info.routes';
import uploadRoutes from './upload.routes';
import devicesRoutes from '../modules/devices/devices.routes';
import totemPagesRoutes from '../modules/totem-pages/totemPages.routes';
import whatsappRoutes from '../modules/whatsapp/whatsapp.routes';
import mercadoPagoAccountsRoutes from '../modules/mercadopago-accounts/mercadopago-accounts.routes';
import { MercadoPagoAccountsController } from '../modules/mercadopago-accounts/mercadopago-accounts.controller';
import avaliacaoMarketingRoutes from '../modules/avaliacao-marketing/avaliacaoMarketing.routes';
import agendaAttendanceRoutes from '../modules/agenda-attendance/agendaAttendance.routes';
import agendaQueueRoutes from '../modules/agenda-queue/agendaQueue.routes';
import agendaCouponsRoutes from '../modules/agenda-coupons/agendaCoupons.routes';
import agendaFinanceRoutes from '../modules/agenda-finance/agendaFinance.routes';
import financeAgentsRoutes from '../modules/agenda-finance/financeAgents.routes';
import agendaWhatsAppTemplatesRoutes from '../modules/agenda-whatsapp-templates/agendaWhatsAppTemplates.routes';
import agendaLoyaltyRoutes from '../modules/agenda-loyalty/loyalty.routes';
import agendaWeakDayRoutes from '../modules/agenda-weak-day/weakDay.routes';
import agendaAttentionRoutes from '../modules/agenda-dashboard/attention.routes';
import agendaWhatsAppModeRoutes from '../modules/agenda-whatsapp-mode/agendaWhatsAppMode.routes';
import agendaWhatsAppInboxRoutes from '../modules/agenda-whatsapp-inbox/agendaWhatsAppInbox.routes';
import agendaQuotesRoutes from '../modules/agenda-quotes/agendaQuotes.routes';
import instagramAgendaRoutes from '../modules/instagram/instagram.agendaRoutes';
import agendaWhatsAppBotRoutes from '../modules/agenda-whatsapp-bot/agendaWhatsAppBot.routes';
import agendaConfigRoutes from '../modules/agenda-config/agendaConfig.routes';
import agendaReviewsRoutes from '../modules/agenda-reviews/agendaReviews.routes';
import agendaClubRoutes from '../modules/agenda-club/agendaClub.routes';
import { handleMercadoPagoWebhook } from '../services/mercado-pago-webhook.service';
import { createManagedRateLimit } from '../infra/rateLimit';

const router = Router();
const mercadoPagoAccountsController = new MercadoPagoAccountsController();

const publicMercadoPagoCallbackLimiter = createManagedRateLimit({
  scope: 'public_write:mercado_pago_callback',
  windowMs: 10 * 60 * 1000,
  max: 60,
});

router.use('/', authRoutes);
router.use('/admin', adminAuthRoutes);
router.use('/admin', adminRoutes); // depois do login: tudo exige token de super admin
router.use('/billing', billingRoutes); // Billing SaaS (Plano / Assinatura)
router.use('/company/info', companyInfoRoutes); // Nome, logo e dados da empresa
router.use('/company/users', companyUsersRoutes);
router.use('/company/settings', companySettingsRoutes);
router.use('/company/ai', aiSettingsRoutes);
router.use('/upload', uploadRoutes); // Uploads (R2)
router.use('/', devicesRoutes); // Totens (CRUD, ativação, mídia)
router.use('/', totemPagesRoutes); // Páginas dinâmicas do totem
router.use('/whatsapp', whatsappRoutes); // WhatsApp (Baileys)

// Agenda
router.use('/agenda', agendaAttendanceRoutes);
router.use('/agenda', agendaQueueRoutes); // Fila por ordem de chegada
router.use('/agenda', agendaCouponsRoutes);
router.use('/agenda', agendaFinanceRoutes);
router.use('/agenda', financeAgentsRoutes);
router.use('/agenda', agendaConfigRoutes);
router.use('/agenda', agendaClubRoutes);
router.use('/agenda', agendaReviewsRoutes);
router.use('/agenda', agendaWhatsAppTemplatesRoutes);
router.use('/agenda', agendaLoyaltyRoutes);
router.use('/agenda', agendaWeakDayRoutes);
router.use('/agenda', agendaAttentionRoutes);
router.use('/agenda', agendaWhatsAppModeRoutes);
router.use('/agenda', agendaWhatsAppInboxRoutes);
router.use('/agenda', agendaQuotesRoutes);
router.use('/agenda', instagramAgendaRoutes);
router.use('/agenda', agendaWhatsAppBotRoutes);
router.use('/agenda/payments', mercadoPagoAccountsRoutes); // Conexão Mercado Pago (OAuth) da empresa

// Marketing (campanhas e públicos) — módulo de avaliação reaproveitado pela agenda
router.use('/avaliacao', avaliacaoMarketingRoutes);

// Mercado Pago: retorno do OAuth e webhooks
router.get('/mp/callback', publicMercadoPagoCallbackLimiter, (req, res) => mercadoPagoAccountsController.handleOAuthCallback(req as any, res));
router.post('/mp/callback', publicMercadoPagoCallbackLimiter, handleMercadoPagoWebhook);
router.post('/mp/webhook/:companyId', publicMercadoPagoCallbackLimiter, handleMercadoPagoWebhook);

export default router;
