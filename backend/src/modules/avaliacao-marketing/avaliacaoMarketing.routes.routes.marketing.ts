import { checkPromoGate, enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { applyMarketingOutboxStatus } from './avaliacaoMarketing.outbox';
import type { Router } from 'express';
import { type AuthenticatedRequest } from '../../middlewares/auth';
import { getCompanyIdFromAuth, getDirectSendDelayMs, applyTemplate, sendOfficialMediaByLink, sendOfficialText, sleep, buildEmailAttachments, toHtmlFromText, normalizeEmail } from './avaliacaoMarketing.routes.shared';
import { getAgendaReactivationAudience } from './avaliacaoMarketing.routes.getAgendaReactivationAudience';
import { sendSchema } from './avaliacaoMarketing.routes.sendSchema';
import { getWhatsAppProvider } from './avaliacaoMarketing.routes.getWhatsAppProvider';
import { getOfficialSettings } from './avaliacaoMarketing.routes.getOfficialSettings';
import { prisma } from '../../infra/prisma';
import { normalizePhone } from './avaliacaoMarketing.routes.sendOfficialTemplate';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import emailService from '../../services/email.service';

export function registerMarketingRoutes(router: Router) {
// GET /api/avaliacao/marketing/audience/agenda-reactivation
router.get('/marketing/audience/agenda-reactivation', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const inactiveDays = Math.max(0, Math.floor(Number(req.query.inactiveDays || 0) || 0));
    const take = Math.min(Math.max(Number(req.query.limit || 100) || 100, 1), 500);
    const skip = Math.max(Number(req.query.offset || 0) || 0, 0);

    const all = await getAgendaReactivationAudience(companyId, { inactiveDays });
    const page = all.slice(skip, skip + take).map((i) => ({
      name: i.name,
      phone: i.phone,
      phoneNorm: i.phoneNorm,
      lastAt: i.lastAt.toISOString(),
      daysInactive: i.daysInactive,
    }));

    res.json({ ok: true, total: all.length, items: page, limit: take, offset: skip });
  } catch (error) {
    next(error);
  }
});
// POST /api/avaliacao/marketing/send
router.post('/marketing/send', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = sendSchema.parse(req.body ?? {});
    const directDelayMs = getDirectSendDelayMs();

    const link = payload.publicLink ? String(payload.publicLink).trim() : '';
    const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];
    const campaignId = payload.campaignId ? String(payload.campaignId).trim() : null;

    if (payload.channel === 'whatsapp') {
      const provider = await getWhatsAppProvider(companyId);
      const settings = provider === 'official' ? await getOfficialSettings(companyId) : null;

      const results: Array<{ to: string; ok: boolean; error?: string; queued?: boolean }> = [];

      for (const r of payload.recipients) {
        const to = String(r.phone || '').trim();
        if (!to) {
          results.push({ to: '', ok: false, error: 'Telefone ausente' });
          continue;
        }
        const text = applyTemplate(payload.message, { name: r.name, link });

        const created = await prisma.avaliacaoSend.create({
          data: {
            companyId,
            campaignId,
            contactId: r.contactId ? String(r.contactId).trim() : null,
            channel: 'whatsapp',
            toPhone: normalizePhone(to),
            status: 'sending',
            tries: 1,
            lastAttemptAt: new Date(),
            payload: {
              name: r.name || null,
              message: text,
              publicLink: link || null,
              attachments,
            },
          },
          select: { id: true },
        });

        // Com mídia ou pela API oficial o envio não passa pela fila: aplica aqui as regras de promoção.
        if (provider === 'official' || attachments.length > 0) {
          const gate = await checkPromoGate(companyId, to);
          if (!gate.ok && gate.reason === 'quiet_hours') {
            // O worker de campanhas envia quando o silêncio acabar.
            await prisma.avaliacaoSend.update({ where: { id: created.id }, data: { status: 'pending', tries: 0, lastAttemptAt: gate.until, provider } });
            results.push({ to, ok: true, queued: true });
            continue;
          }
          if (!gate.ok) {
            await prisma.avaliacaoSend.update({ where: { id: created.id }, data: { status: 'skipped', provider, lastError: gate.reason } });
            results.push({ to, ok: false, error: gate.reason });
            continue;
          }
        }

        try {
          if (attachments.length > 0) {
            // 1ª mídia com caption; demais sem caption.
            if (provider === 'official') {
              for (let i = 0; i < attachments.length; i++) {
                const a: any = attachments[i];
                await sendOfficialMediaByLink(settings, {
                  toPhone: to,
                  url: String(a?.url || '').trim(),
                  mimetype: a?.mimetype,
                  filename: a?.originalName || a?.filename,
                  caption: i === 0 ? text : undefined,
                });
              }
            } else {
              await whatsappManager.sendMediaBatch(companyId, to, attachments as any[], text);
            }
          } else {
            if (provider === 'official') {
              await sendOfficialText(settings, to, text);
            } else {
              // Texto via Baileys vai pela fila; o tratador 'marketing' grava sent/failed.
              const q = await enqueueWhatsAppMessage({
                companyId,
                to,
                text,
                priority: 2,
                kind: 'marketing',
                dedupeKey: `marketing:${created.id}`,
                metadata: { sendId: created.id },
              });
              await applyMarketingOutboxStatus(created.id, q.status, q.reason ?? null);
              const failed = q.status === 'CANCELLED' || q.status === 'FAILED' || q.status === 'EXPIRED';
              results.push(failed ? { to, ok: false, error: q.reason || 'cancelled' } : { to, ok: true, queued: q.status !== 'SENT' });
              continue;
            }
          }

          await prisma.avaliacaoSend.update({
            where: { id: created.id },
            data: { status: 'sent', sentAt: new Date(), provider },
          });
          results.push({ to, ok: true });
        } catch (err: any) {
          await prisma.avaliacaoSend.update({
            where: { id: created.id },
            data: {
              status: 'failed',
              provider,
              lastError: String(err?.message || err || 'Erro ao enviar'),
            },
          });
          results.push({ to, ok: false, error: String(err?.message || err || 'Erro ao enviar') });
        }

        if (directDelayMs > 0) await sleep(directDelayMs);
      }

      return res.json({ ok: true, channel: 'whatsapp', provider, results });
    }

    // email
    if (!payload.subject) {
      return res.status(400).json({ ok: false, message: 'Assunto é obrigatório para email.' });
    }

    const emailAttachments = await buildEmailAttachments(attachments as any[]);

    const results: Array<{ to: string; ok: boolean; error?: string }> = [];

    for (const r of payload.recipients) {
      const to = String(r.email || '').trim();
      if (!to) {
        results.push({ to: '', ok: false, error: 'Email ausente' });
        continue;
      }

      const text = applyTemplate(payload.message, { name: r.name, link });
      const html = toHtmlFromText(text);

      const created = await prisma.avaliacaoSend.create({
        data: {
          companyId,
          campaignId,
          contactId: r.contactId ? String(r.contactId).trim() : null,
          channel: 'email',
          toEmail: normalizeEmail(to),
          status: 'sending',
          tries: 1,
          lastAttemptAt: new Date(),
          payload: {
            name: r.name || null,
            subject: payload.subject,
            html,
            publicLink: link || null,
            attachments,
          },
        },
        select: { id: true },
      });

      try {
        const ok = await emailService.sendEmail({
          to,
          subject: payload.subject,
          html,
          ...(emailAttachments ? { attachments: emailAttachments } : {}),
        });
        await prisma.avaliacaoSend.update({
          where: { id: created.id },
          data: { status: 'sent', sentAt: new Date(), provider: 'smtp' },
        });
        results.push({ to, ok: !!ok });
      } catch (err: any) {
        await prisma.avaliacaoSend.update({
          where: { id: created.id },
          data: { status: 'failed', provider: 'smtp', lastError: String(err?.message || err || 'Erro ao enviar') },
        });
        results.push({ to, ok: false, error: String(err?.message || err || 'Erro ao enviar') });
      }

      if (directDelayMs > 0) await sleep(directDelayMs);
    }

    return res.json({ ok: true, channel: 'email', results });
  } catch (error) {
    next(error);
  }
});
// GET /api/avaliacao/marketing/contacts
router.get('/marketing/contacts', async (req: AuthenticatedRequest, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const q = String(req.query.search || '').trim().toLowerCase();
    const take = Math.min(Math.max(Number(req.query.limit || 50) || 50, 1), 200);
    const skip = Math.max(Number(req.query.offset || 0) || 0, 0);

    const where: any = { companyId };
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.avaliacaoContact.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          tags: true,
          consent: true,
          marketingOptOut: true,
          optOutEmail: true,
          optOutWhatsApp: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.avaliacaoContact.count({ where }),
    ]);

    res.json({ ok: true, total, items, limit: take, offset: skip });
  } catch (error) {
    next(error);
  }
});
}
