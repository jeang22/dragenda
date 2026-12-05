

import { prisma } from '../../infra/prisma';
import emailService from '../../services/email.service';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import { getWhatsAppProvider } from './avaliacaoMarketing.worker.getWhatsAppProvider';
import { getOfficialSettings } from './avaliacaoMarketing.worker.getOfficialSettings';
import { sendOfficialMediaByLink, sendOfficialTemplate, sendOfficialText } from './avaliacaoMarketing.worker.sendOfficialTemplate';
import { checkPromoGate, enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { applyMarketingOutboxStatus } from './avaliacaoMarketing.outbox';
import { applyTemplate, buildEmailAttachments, getSendDelayMs, sleep, toHtmlFromText } from './avaliacaoMarketing.worker.shared';

export async function runAvaliacaoMarketingSendTick(opts?: { limit?: number }) {
  const limit = Math.min(Math.max(opts?.limit ?? 30, 1), 200);
  const delayMs = getSendDelayMs();

  const batch = await prisma.avaliacaoSend.findMany({
    // lastAttemptAt no futuro = segurado pelo horário de silêncio até essa hora.
    where: { status: 'pending', tries: { lt: 5 }, OR: [{ lastAttemptAt: null }, { lastAttemptAt: { lte: new Date() } }] },
    orderBy: { createdAt: 'asc' },
    take: limit,
    select: {
      id: true,
      companyId: true,
      contactId: true,
      channel: true,
      toEmail: true,
      toPhone: true,
      payload: true,
      tries: true,
    },
  });

  if (batch.length === 0) return { processed: 0, sent: 0, failed: 0, skipped: 0 };

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  const waProviderCache = new Map<string, 'baileys' | 'official'>();
  const waSettingsCache = new Map<string, any>();
  const emailAttachmentsCache = new Map<string, any[] | undefined>();

  for (const job of batch) {
    const locked = await prisma.avaliacaoSend.updateMany({
      where: { id: job.id, status: 'pending' },
      data: {
        status: 'sending',
        tries: { increment: 1 },
        lastAttemptAt: new Date(),
        lastError: null,
      },
    });

    if (locked.count === 0) continue;

    const payload: any = job.payload && typeof job.payload === 'object' ? job.payload : {};
    const link = String(payload.publicLink || payload.link || '').trim();
    const name = payload.name ?? null;
    const attachments = Array.isArray(payload.attachments) ? payload.attachments : [];

    try {
      if (job.channel === 'email') {
        const to = String(job.toEmail || '').trim();
        const subject = String(payload.subject || '').trim();
        const messageText = String(payload.messageText || payload.message || '').trim();
        if (!to) {
          skipped++;
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Email ausente' } });
          continue;
        }
        if (!subject) {
          skipped++;
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Assunto ausente' } });
          continue;
        }
        if (!messageText) {
          skipped++;
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Mensagem vazia' } });
          continue;
        }

        const rendered = applyTemplate(messageText, { name, link });
        const html = payload.html ? String(payload.html) : toHtmlFromText(rendered);

        const attachKey = `${job.companyId}::${JSON.stringify((attachments || []).map((a: any) => a?.url).filter(Boolean))}`;
        let emailAttachments = emailAttachmentsCache.get(attachKey);
        if (typeof emailAttachments === 'undefined') {
          emailAttachments = await buildEmailAttachments(attachments);
          emailAttachmentsCache.set(attachKey, emailAttachments);
        }
        await emailService.sendEmail({
          to,
          subject,
          html,
          companyId: job.companyId,
          ...(emailAttachments ? { attachments: emailAttachments } : {}),
        });
        sent++;
        await prisma.avaliacaoSend.update({
          where: { id: job.id },
          data: { status: 'sent', provider: 'smtp', sentAt: new Date() },
        });
        continue;
      }

      // whatsapp
      const to = String(job.toPhone || '').trim();
      const messageText = String(payload.messageText || payload.message || '').trim();

      if (!to) {
        skipped++;
        await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Telefone ausente' } });
        continue;
      }

      let provider = waProviderCache.get(job.companyId);
      if (!provider) {
        provider = await getWhatsAppProvider(job.companyId);
        waProviderCache.set(job.companyId, provider);
      }

      // Com mídia ou pela API oficial o envio não passa pela fila: aplica aqui as regras de promoção.
      if (provider === 'official' || attachments.length > 0) {
        const gate = await checkPromoGate(job.companyId, to);
        if (!gate.ok && gate.reason === 'quiet_hours') {
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'pending', tries: { decrement: 1 }, lastAttemptAt: gate.until } });
          continue;
        }
        if (!gate.ok) {
          skipped++;
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: gate.reason } });
          continue;
        }
      }

      if (provider === 'official') {
        let settings = waSettingsCache.get(job.companyId);
        if (!settings) {
          settings = await getOfficialSettings(job.companyId);
          waSettingsCache.set(job.companyId, settings);
        }

        if (String(payload.waMessageKind || '').toLowerCase() === 'template') {
          const templateName = String(payload.waTemplateName || '').trim();
          const lang = String(payload.waTemplateLang || 'pt_BR').trim();
          const components = Array.isArray(payload.waTemplateComponents) ? payload.waTemplateComponents : undefined;

          await sendOfficialTemplate(settings, { toPhone: to, templateName, languageCode: lang, components });
          sent++;
          await prisma.avaliacaoSend.update({
            where: { id: job.id },
            data: { status: 'sent', provider: 'official', sentAt: new Date() },
          });
          if (delayMs > 0) await sleep(delayMs);
          continue;
        }

        if (attachments.length > 0) {
          const rendered = applyTemplate(messageText || '', { name, link });
          for (let i = 0; i < attachments.length; i++) {
            const a: any = attachments[i];
            await sendOfficialMediaByLink(settings, {
              toPhone: to,
              url: String(a?.url || '').trim(),
              mimetype: a?.mimetype,
              filename: a?.originalName || a?.filename,
              caption: i === 0 ? rendered : undefined,
            });
          }
        } else {
          if (!messageText) {
            skipped++;
            await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Mensagem vazia' } });
            continue;
          }
          const rendered = applyTemplate(messageText, { name, link });
          await sendOfficialText(settings, to, rendered);
        }
        sent++;
        await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'sent', provider: 'official', sentAt: new Date() } });
        if (delayMs > 0) await sleep(delayMs);
        continue;
      }

      // baileys
      if (attachments.length > 0) {
        const rendered = applyTemplate(messageText || '', { name, link });
        await whatsappManager.sendMediaBatch(job.companyId, to, attachments, rendered);
      } else {
        if (!messageText) {
          skipped++;
          await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'skipped', lastError: 'Mensagem vazia' } });
          continue;
        }
        const rendered = applyTemplate(messageText, { name, link });
        // Texto via Baileys vai pela fila (espaçamento, limites, silêncio, descadastro).
        // O job fica 'sending' até o tratador 'marketing' gravar sent/failed.
        const q = await enqueueWhatsAppMessage({
          companyId: job.companyId,
          to,
          text: rendered,
          priority: 2,
          kind: 'marketing',
          dedupeKey: `marketing:${job.id}`,
          metadata: { sendId: job.id },
        });
        if (q.status === 'CANCELLED') skipped++;
        await applyMarketingOutboxStatus(job.id, q.status, q.reason ?? null);
        continue;
      }
      sent++;
      await prisma.avaliacaoSend.update({ where: { id: job.id }, data: { status: 'sent', provider: 'baileys', sentAt: new Date() } });
      if (delayMs > 0) await sleep(delayMs);
    } catch (err: any) {
      failed++;
      await prisma.avaliacaoSend.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          lastError: String(err?.message || err || 'Erro ao enviar'),
        },
      });

      if (delayMs > 0) await sleep(delayMs);
    }
  }

  return { processed: batch.length, sent, failed, skipped };
}
