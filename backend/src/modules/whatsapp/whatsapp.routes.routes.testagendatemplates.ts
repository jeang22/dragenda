import { countPendingOutbox } from '../whatsapp-outbox/whatsappOutbox.service';
import type { Router } from 'express';
import { getCompanyIdFromAuth, formatDateBR, formatTimeBR, sendOfficialText, safeStringifyError } from './whatsapp.routes.shared';
import { z } from 'zod';
import { getProvider } from './whatsapp.routes.getProvider';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { getOfficialSettings } from './whatsapp.routes.saveOfficialSettings';
import { whatsappManager } from './whatsapp.manager';
import { sendTransactionalWhatsAppText } from './whatsappNotificationDispatcher.service';
import { prisma } from '../../infra/prisma';

export function registerTestagendatemplatesRoutes(router: Router) {
router.post('/test-agenda-templates', async (req, res) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z
      .object({
        to: z.string().trim().min(8).max(30),
        vars: z
          .object({
            nome: z.string().trim().max(120).optional(),
            data: z.string().trim().max(30).optional(),
            hora: z.string().trim().max(30).optional(),
            servico: z.string().trim().max(120).optional(),
            empresa: z.string().trim().max(120).optional(),
          })
          .partial()
          .optional(),
          awaitAckMs: z.number().int().min(0).max(60000).optional(),
      })
      .parse(req.body ?? {});

    const provider = await getProvider(companyId);
    const cfg = await getAgendaWhatsAppTemplates(companyId);
    const now = new Date();
    const empresaDefault = await getAgendaCompanyDisplayName(companyId);

    const vars = {
      nome: payload.vars?.nome ?? 'Cliente',
      data: payload.vars?.data ?? formatDateBR(now),
      hora: payload.vars?.hora ?? formatTimeBR(now),
      servico: payload.vars?.servico ?? 'Serviço',
      empresa: payload.vars?.empresa ?? empresaDefault,
    };

    const isEnabled = (key: 'bookingConfirmation' | 'bookingReminder') => {
      if ((cfg as any)?.autoMessagesEnabled === false) return false;
      const map = (cfg as any)?.autoMessagesEnabledByKey;
      if (map && typeof map === 'object' && !Array.isArray(map) && typeof (map as any)[key] === 'boolean') {
        return Boolean((map as any)[key]);
      }
      return true;
    };

    type AgendaTemplateMsg = { kind: 'bookingConfirmation' | 'bookingReminder'; text: string };
    const texts = [
      isEnabled('bookingConfirmation')
        ? ({ kind: 'bookingConfirmation', text: renderWhatsAppTemplate(cfg.templates.bookingConfirmation, vars) } satisfies AgendaTemplateMsg)
        : undefined,
      isEnabled('bookingReminder')
        ? ({ kind: 'bookingReminder', text: renderWhatsAppTemplate(cfg.templates.bookingReminder, vars) } satisfies AgendaTemplateMsg)
        : undefined,
    ].filter((m): m is AgendaTemplateMsg => !!m && !!String(m.text || '').trim());

    if (texts.length === 0) {
      return res.status(400).json({ ok: false, message: 'Templates de confirmação/lembrete estão vazios.' });
    }

    if (provider === 'official') {
      const settings = await getOfficialSettings(companyId);
      for (const m of texts) {
        await sendOfficialText(settings, payload.to, m.text);
      }
      return res.json({ ok: true, provider, sent: texts.map((t) => t.kind) });
    }

    let exists: boolean | null = null;
    try {
      exists = (await whatsappManager.checkNumber(companyId, payload.to)).exists;
    } catch {
      // ignore
    }

    const sends: any[] = [];
    for (const m of texts) {
        const r = await sendTransactionalWhatsAppText({
          companyId,
          to: payload.to,
          text: m.text,
          bypassThrottle: true,
          checkExists: true,
          allowSendToSelf: true,
          awaitAckMs: payload.awaitAckMs,
        });
        sends.push({ kind: m.kind, ...r });
    }

    return res.json({ ok: true, provider, exists, sent: texts.map((t) => t.kind), sends, status: whatsappManager.getStatus(companyId) });
  } catch (e) {
    const err = await safeStringifyError(e);
    return res.status(500).json({ ok: false, message: err.message, error: err });
  }
});
// GET /api/whatsapp/reminders/preview
// Helps debug why reminders are not being sent.
router.get('/reminders/preview', async (req, res) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const cfg = await getAgendaWhatsAppTemplates(companyId);
    const minutesBefore = Math.max(1, Math.round(Number((cfg as any)?.bookingReminderMinutesBefore || 60)));

    const now = new Date();

    const gracePastMinutesRaw = String(process.env.AGENDA_WHATSAPP_REMINDER_GRACE_PAST_MINUTES || '').trim();
    const gracePastMinutes = gracePastMinutesRaw ? Number(gracePastMinutesRaw) : 15;
    const gracePastMs = Number.isFinite(gracePastMinutes) && gracePastMinutes > 0 ? gracePastMinutes * 60_000 : 0;

    const windowFutureMinutesRaw = String(process.env.AGENDA_WHATSAPP_REMINDER_WINDOW_FUTURE_MINUTES || '').trim();
    const windowFutureMinutes = windowFutureMinutesRaw ? Number(windowFutureMinutesRaw) : 5;
    const futureMs = Number.isFinite(windowFutureMinutes) && windowFutureMinutes > 0 ? windowFutureMinutes * 60_000 : 5 * 60_000;

    const target = new Date(now.getTime() + minutesBefore * 60_000);
    const windowStart = new Date(target.getTime() - gracePastMs);
    const windowEnd = new Date(target.getTime() + futureMs);

    const rows = await prisma.agendaTotemBooking.findMany({
      where: {
        companyId,
        status: { notIn: ['CANCELLED', 'CANCELED'] },
        startsAt: { gte: windowStart, lt: windowEnd },
      },
      select: {
        id: true,
        phone: true,
        customerName: true,
        startsAt: true,
        serviceKey: true,
        status: true,
        metadata: true,
      },
      take: 25,
      orderBy: { startsAt: 'asc' },
    });

    const enabled = (key: 'bookingReminder') => {
      if ((cfg as any)?.autoMessagesEnabled === false) return false;
      const map = (cfg as any)?.autoMessagesEnabledByKey;
      if (map && typeof map === 'object' && !Array.isArray(map) && typeof (map as any)[key] === 'boolean') {
        return Boolean((map as any)[key]);
      }
      return true;
    };

    const out = rows.map((b) => {
      const metaRoot = b.metadata && typeof b.metadata === 'object' && !Array.isArray(b.metadata) ? (b.metadata as any) : {};
      const w = metaRoot.whatsapp && typeof metaRoot.whatsapp === 'object' && !Array.isArray(metaRoot.whatsapp) ? metaRoot.whatsapp : {};
      return {
        id: b.id,
        status: b.status,
        startsAt: b.startsAt.toISOString(),
        phone: b.phone,
        customerName: b.customerName,
        serviceKey: b.serviceKey,
        whatsapp: {
          reminderSentAt: w.reminderSentAt || null,
          reminderAttempts: w.reminderAttempts || 0,
          reminderLastAttemptAt: w.reminderLastAttemptAt || null,
          reminderLastReason: w.reminderLastReason || null,
          reminderLastProvider: w.reminderLastProvider || null,
          reminderLastMessageId: w.reminderLastMessageId || null,
        },
      };
    });

    return res.json({
      ok: true,
      enabled: enabled('bookingReminder'),
      minutesBefore,
      gracePastMinutes: Number.isFinite(gracePastMinutes) ? gracePastMinutes : null,
      windowFutureMinutes: Number.isFinite(windowFutureMinutes) ? windowFutureMinutes : null,
      now: now.toISOString(),
      target: target.toISOString(),
      windowStart: windowStart.toISOString(),
      windowEnd: windowEnd.toISOString(),
      count: out.length,
      bookings: out,
    });
  } catch (e: any) {
    const err = await safeStringifyError(e);
    return res.status(500).json({ ok: false, message: err.message, error: err });
  }
});
router.get('/status', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);

    if (provider === 'official') {
      const settings = await getOfficialSettings(companyId);
      const hasCreds = !!String(settings?.accessToken || '').trim() && !!String(settings?.phoneNumberId || '').trim();
      const phone = String(settings?.displayPhoneNumber || settings?.phoneNumberId || '').trim() || undefined;

      return res.json({
        provider,
        connected: hasCreds,
        connection: hasCreds ? 'official' : 'disconnected',
        phone,
        qrAvailable: false,
        lastError: hasCreds ? undefined : 'API oficial não configurada.',
        outboxPending: await countPendingOutbox(companyId),
        memory: {
          rssMB: 0,
          heapUsedMB: 0,
          heapTotalMB: 0,
        },
      });
    }

    const status = whatsappManager.getStatus(companyId);
    res.json({ provider, ...status, outboxPending: await countPendingOutbox(companyId) });
  } catch (e) {
    next(e);
  }
});
router.get('/qr', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);
    if (provider === 'official') return res.json({ qrDataUrl: null });
    const qrDataUrl = await whatsappManager.getQrDataUrl(companyId);
    res.json({ qrDataUrl });
  } catch (e) {
    next(e);
  }
});
}
