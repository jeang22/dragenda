import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, contactUpsertSchema, normalizeEmail } from './avaliacaoMarketing.routes.shared';
import { normalizePhone } from './avaliacaoMarketing.routes.sendOfficialTemplate';
import { prisma } from '../../infra/prisma';
import { campaignCreateSchema } from './avaliacaoMarketing.routes.sendSchema';

export function registerMarketing2Routes(router: Router) {
// POST /api/avaliacao/marketing/contacts
router.post('/marketing/contacts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const input = contactUpsertSchema.parse(req.body ?? {});

    const emailNorm = normalizeEmail(input.email);
    const phoneNorm = normalizePhone(input.phone);

    const baseData: any = {
      companyId,
      name: input.name ? String(input.name).trim() : undefined,
      email: input.email ? String(input.email).trim() : undefined,
      emailNorm,
      phone: input.phone ? String(input.phone).trim() : undefined,
      phoneNorm,
      tags: Array.isArray(input.tags) ? input.tags : undefined,
      consent: typeof input.consent === 'boolean' ? input.consent : undefined,
      consentOrigin: input.consentOrigin ? String(input.consentOrigin).trim() : undefined,
      marketingOptOut: typeof input.marketingOptOut === 'boolean' ? input.marketingOptOut : undefined,
      optOutEmail: typeof input.optOutEmail === 'boolean' ? input.optOutEmail : undefined,
      optOutWhatsApp: typeof input.optOutWhatsApp === 'boolean' ? input.optOutWhatsApp : undefined,
    };

    if (baseData.consent === true) {
      baseData.consentAt = new Date();
    }

    let contact;
    if (emailNorm) {
      contact = await prisma.avaliacaoContact.upsert({
        where: { companyId_emailNorm: { companyId, emailNorm } },
        create: baseData,
        update: baseData,
      });
    } else if (phoneNorm) {
      contact = await prisma.avaliacaoContact.upsert({
        where: { companyId_phoneNorm: { companyId, phoneNorm } },
        create: baseData,
        update: baseData,
      });
    } else {
      contact = await prisma.avaliacaoContact.create({ data: baseData });
    }

    res.json({ ok: true, contact });
  } catch (error) {
    next(error);
  }
});
// PUT /api/avaliacao/marketing/contacts/:id
router.put('/marketing/contacts/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, message: 'ID inválido' });

    const existing = await prisma.avaliacaoContact.findFirst({ where: { id, companyId }, select: { id: true } });
    if (!existing) return res.status(404).json({ ok: false, message: 'Contato não encontrado' });

    const input = contactUpsertSchema.parse(req.body ?? {});
    const emailNorm = typeof input.email !== 'undefined' ? normalizeEmail(input.email) : undefined;
    const phoneNorm = typeof input.phone !== 'undefined' ? normalizePhone(input.phone) : undefined;

    const data: any = {
      name: typeof input.name !== 'undefined' ? (input.name ? String(input.name).trim() : null) : undefined,
      email: typeof input.email !== 'undefined' ? (input.email ? String(input.email).trim() : null) : undefined,
      emailNorm,
      phone: typeof input.phone !== 'undefined' ? (input.phone ? String(input.phone).trim() : null) : undefined,
      phoneNorm,
      tags: typeof input.tags !== 'undefined' ? (Array.isArray(input.tags) ? input.tags : []) : undefined,
      consent: typeof input.consent === 'boolean' ? input.consent : undefined,
      consentOrigin: typeof input.consentOrigin !== 'undefined' ? (input.consentOrigin ? String(input.consentOrigin).trim() : null) : undefined,
      marketingOptOut: typeof input.marketingOptOut === 'boolean' ? input.marketingOptOut : undefined,
      optOutEmail: typeof input.optOutEmail === 'boolean' ? input.optOutEmail : undefined,
      optOutWhatsApp: typeof input.optOutWhatsApp === 'boolean' ? input.optOutWhatsApp : undefined,
    };

    if (data.consent === true) {
      data.consentAt = new Date();
    }

    const contact = await prisma.avaliacaoContact.update({ where: { id }, data });
    res.json({ ok: true, contact });
  } catch (error) {
    next(error);
  }
});
// POST /api/avaliacao/marketing/campaigns
router.post('/marketing/campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const input = campaignCreateSchema.parse(req.body ?? {});

    if (input.channel === 'email' && !input.subject) {
      return res.status(400).json({ ok: false, message: 'Assunto é obrigatório para campanhas de email.' });
    }
    if (input.channel === 'whatsapp' && input.waMessageKind === 'template' && !input.waTemplateName) {
      return res.status(400).json({ ok: false, message: 'TemplateName é obrigatório para WhatsApp template.' });
    }

    const created = await prisma.avaliacaoCampaign.create({
      data: {
        companyId,
        name: input.name,
        channel: input.channel,
        subject: input.subject,
        messageText: input.messageText,
        publicLink: input.publicLink,
        attachments: typeof input.attachments !== 'undefined' ? input.attachments : undefined,
        waMessageKind: input.waMessageKind,
        waTemplateName: input.waTemplateName,
        waTemplateLang: input.waTemplateLang,
        waTemplateVars: typeof input.waTemplateVars !== 'undefined' ? input.waTemplateVars : undefined,
        filters: typeof input.filters !== 'undefined' ? input.filters : undefined,
        status: input.status ?? 'draft',
      },
    });

    res.json({ ok: true, campaign: created });
  } catch (error) {
    next(error);
  }
});
// GET /api/avaliacao/marketing/campaigns
router.get('/marketing/campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const take = Math.min(Math.max(Number(req.query.limit || 50) || 50, 1), 200);
    const skip = Math.max(Number(req.query.offset || 0) || 0, 0);

    const includeStats = String(req.query.includeStats || '').trim() === '1';

    const [items, total] = await Promise.all([
      prisma.avaliacaoCampaign.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
        take,
        skip,
      }),
      prisma.avaliacaoCampaign.count({ where: { companyId } }),
    ]);

    if (!includeStats || items.length === 0) {
      return res.json({ ok: true, total, items, limit: take, offset: skip });
    }

    const campaignIds = items.map((c) => c.id).filter(Boolean);
    const grouped = await prisma.avaliacaoSend.groupBy({
      by: ['campaignId', 'status'],
      where: { companyId, campaignId: { in: campaignIds } },
      _count: { _all: true },
    });

    const statsById: Record<
      string,
      {
        total: number;
        pending: number;
        sending: number;
        sent: number;
        failed: number;
        skipped: number;
      }
    > = {};

    for (const row of grouped as any[]) {
      const cid = String(row?.campaignId || '').trim();
      if (!cid) continue;
      const status = String(row?.status || '').trim();
      const n = Number(row?._count?._all || 0) || 0;

      if (!statsById[cid]) {
        statsById[cid] = { total: 0, pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 };
      }

      statsById[cid].total += n;
      if (status === 'pending') statsById[cid].pending += n;
      else if (status === 'sending') statsById[cid].sending += n;
      else if (status === 'sent') statsById[cid].sent += n;
      else if (status === 'failed') statsById[cid].failed += n;
      else if (status === 'skipped') statsById[cid].skipped += n;
    }

    const enriched = items.map((c: any) => ({
      ...c,
      stats: statsById[String(c.id)] || { total: 0, pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 },
    }));

    return res.json({ ok: true, total, items: enriched, limit: take, offset: skip });
  } catch (error) {
    next(error);
  }
});
}
