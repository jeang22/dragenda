import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, campaignQueueSchema, normalizeEmail } from './avaliacaoMarketing.routes.shared';
import { prisma } from '../../infra/prisma';
import { getAgendaReactivationAudience } from './avaliacaoMarketing.routes.getAgendaReactivationAudience';
import { normalizePhone } from './avaliacaoMarketing.routes.sendOfficialTemplate';

export function registerMarketing3Routes(router: Router) {
// POST /api/avaliacao/marketing/campaigns/:id/queue
router.post('/marketing/campaigns/:id/queue', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const campaignId = String(req.params.id || '').trim();
    if (!campaignId) return res.status(400).json({ ok: false, message: 'CampaignId inválido' });

    const input = campaignQueueSchema.parse(req.body ?? {});
    const limit = input.limit ?? 500;

    const campaign = await prisma.avaliacaoCampaign.findFirst({ where: { id: campaignId, companyId } });
    if (!campaign) return res.status(404).json({ ok: false, message: 'Campanha não encontrada' });

    const filters: any = (campaign as any)?.filters && typeof (campaign as any).filters === 'object' ? (campaign as any).filters : {};
    const filterKind = String(filters?.kind || '').trim();

    let contacts: Array<{
      id: string;
      name: string | null;
      email: string | null;
      emailNorm: string | null;
      phone: string | null;
      phoneNorm: string | null;
    }> = [];

    if (filterKind === 'agenda_reactivation') {
      const inactiveDays = Math.max(0, Math.floor(Number(filters?.inactiveDays || 0) || 0));
      const audienceLimit = input.limit ?? 5000;
      const audience = (await getAgendaReactivationAudience(companyId, { inactiveDays })).slice(0, audienceLimit);
      const phoneNorms = audience.map((a) => a.phoneNorm);

      if (phoneNorms.length === 0) {
        if (input.dryRun) return res.json({ ok: true, dryRun: true, count: 0, items: [] });
        return res.json({ ok: true, queued: 0 });
      }

      const existing = await prisma.avaliacaoContact.findMany({
        where: { companyId, phoneNorm: { in: phoneNorms } },
        select: { id: true, phoneNorm: true, name: true },
      });
      const existingByPhone = new Map<string, { id: string; phoneNorm: string | null; name: string | null }>();
      for (const c of existing) {
        if (c.phoneNorm) existingByPhone.set(c.phoneNorm, c);
      }

      const toCreate: any[] = [];
      for (const a of audience) {
        if (!existingByPhone.has(a.phoneNorm)) {
          toCreate.push({
            companyId,
            name: a.name,
            phone: a.phoneNorm,
            phoneNorm: a.phoneNorm,
            consent: false,
            marketingOptOut: false,
            optOutWhatsApp: false,
            optOutEmail: false,
          });
        }
      }

      if (toCreate.length > 0) {
        await prisma.avaliacaoContact.createMany({ data: toCreate, skipDuplicates: true });
      }

      const where: any = { companyId, marketingOptOut: false, phoneNorm: { in: phoneNorms, not: null } };
      if (campaign.channel === 'email') {
        where.optOutEmail = false;
        where.emailNorm = { not: null };
      } else {
        where.optOutWhatsApp = false;
      }

      contacts = await prisma.avaliacaoContact.findMany({
        where,
        take: audienceLimit,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, emailNorm: true, phone: true, phoneNorm: true },
      });
    } else {
      const where: any = { companyId, marketingOptOut: false };
      if (campaign.channel === 'email') {
        where.optOutEmail = false;
        where.emailNorm = { not: null };
      } else {
        where.optOutWhatsApp = false;
        where.phoneNorm = { not: null };
      }

      if (Array.isArray(input.contactIds) && input.contactIds.length > 0) {
        where.id = { in: input.contactIds };
      }

      if (Array.isArray(input.tagsAny) && input.tagsAny.length > 0) {
        where.tags = { hasSome: input.tagsAny };
      }

      contacts = await prisma.avaliacaoContact.findMany({
        where,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, emailNorm: true, phone: true, phoneNorm: true },
      });
    }

    if (input.dryRun) {
      return res.json({
        ok: true,
        dryRun: true,
        count: contacts.length,
        items: contacts.slice(0, 200).map((c) => ({ id: c.id, name: c.name, email: c.emailNorm || c.email, phone: c.phoneNorm || c.phone })),
      });
    }

    const payloadBase: any = {
      campaignId: campaign.id,
      publicLink: campaign.publicLink || null,
      messageText: campaign.messageText,
      subject: campaign.subject || null,
      attachments: (campaign as any).attachments || null,
      waMessageKind: campaign.waMessageKind || null,
      waTemplateName: campaign.waTemplateName || null,
      waTemplateLang: campaign.waTemplateLang || null,
      waTemplateVars: campaign.waTemplateVars || null,
    };

    const created = await prisma.avaliacaoSend.createMany({
      data: contacts.map((c) => ({
        companyId,
        campaignId: campaign.id,
        contactId: c.id,
        channel: campaign.channel,
        toEmail: campaign.channel === 'email' ? (c.emailNorm || normalizeEmail(c.email)) : null,
        toPhone: campaign.channel === 'whatsapp' ? (c.phoneNorm || normalizePhone(c.phone)) : null,
        status: 'pending',
        tries: 0,
        payload: { ...payloadBase, name: c.name || null },
      })),
      skipDuplicates: false,
    });

    res.json({ ok: true, queued: created.count });
  } catch (error) {
    next(error);
  }
});
// GET /api/avaliacao/marketing/sends
router.get('/marketing/sends', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const status = String(req.query.status || '').trim();
    const campaignId = String(req.query.campaignId || '').trim();
    const take = Math.min(Math.max(Number(req.query.limit || 50) || 50, 1), 200);
    const skip = Math.max(Number(req.query.offset || 0) || 0, 0);

    const where: any = { companyId };
    if (status) where.status = status;
    if (campaignId) where.campaignId = campaignId;

    const [items, total] = await Promise.all([
      prisma.avaliacaoSend.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        select: {
          id: true,
          campaignId: true,
          contactId: true,
          channel: true,
          provider: true,
          toEmail: true,
          toPhone: true,
          status: true,
          tries: true,
          lastError: true,
          lastAttemptAt: true,
          sentAt: true,
          createdAt: true,
        },
      }),
      prisma.avaliacaoSend.count({ where }),
    ]);

    res.json({ ok: true, total, items, limit: take, offset: skip });
  } catch (error) {
    next(error);
  }
});
}
