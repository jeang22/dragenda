import type { Router } from 'express';
import { publicAgendaWriteLimiter } from './publicAgenda.http';
import { ensureAgendaCompany, getAgendaServiceName, getAgendaProfessionalName } from './publicAgenda.catalog';
import { getCustomerFromRequest } from './publicAgenda.customer';
import { waitlistCreateSchema } from './publicAgenda.booking';
import { parseYYYYMMDD, parseHHMMToMinutes, clampMinuteWindow, normalizePhone, normalizePhoneForWhatsapp, getWaitlistMetaRoot, formatDateBR, minutesToHHMM, isWaitlistTableMissingError } from './publicAgenda.format';
import { makeDateInAppTimeZone, startOfDayInAppTimeZone } from '../../config/timezone';
import { prisma } from '../../infra/prisma';
import { enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';

export function registerWaitlistRoutes(router: Router) {
// POST /api/public/agenda/:companyId/waitlist
router.post('/agenda/:companyId/waitlist', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login para entrar na fila de espera.' });
    }

    const payload = waitlistCreateSchema.parse(req.body ?? {});

    const parsed = parseYYYYMMDD(payload.date);
    if (!parsed) return res.status(400).json({ success: false, message: 'date inválido (YYYY-MM-DD).' });

    const startMinRaw = parseHHMMToMinutes(payload.windowStart);
    const endMinRaw = parseHHMMToMinutes(payload.windowEnd);
    if (startMinRaw == null || endMinRaw == null) {
      return res.status(400).json({ success: false, message: 'Janela inválida (HH:MM).' });
    }

    const { startMin, endMin } = clampMinuteWindow({ startMin: startMinRaw, endMin: endMinRaw });
    if (endMin <= startMin) {
      return res.status(400).json({ success: false, message: 'A janela de horário deve ter início < fim.' });
    }

    const dayMid = makeDateInAppTimeZone({
      year: parsed.year,
      month: parsed.month,
      day: parsed.day,
      hour: 12,
      minute: 0,
      second: 0,
    });
    const day = startOfDayInAppTimeZone(dayMid);

    const serviceKey = String(payload.serviceKey || '').trim();
    const professionalKey = payload.professionalKey != null ? String(payload.professionalKey || '').trim() || null : null;

    const phoneNorm = normalizePhone((customer as any)?.phoneNorm) || normalizePhone((customer as any)?.phone) || null;
    const phone = phoneNorm || String((customer as any)?.phone || '').trim() || null;

    const created = await prisma.agendaWaitlistEntry.create({
      data: {
        companyId,
        customerId: customer.id,
        phone,
        phoneNorm,
        serviceKey,
        professionalKey,
        day,
        windowStartMin: startMin,
        windowEndMin: endMin,
        status: 'WAITING',
        metadata: {
          channel: 'site',
          notes: payload.notes || null,
        },
      },
      select: {
        id: true,
        status: true,
        day: true,
        serviceKey: true,
        professionalKey: true,
        windowStartMin: true,
        windowEndMin: true,
        createdAt: true,
        metadata: true,
      },
    });

    let whatsappSent = false;
    let whatsappReason: string | undefined;
    try {
      const to = normalizePhoneForWhatsapp(phone) || normalizePhoneForWhatsapp((customer as any)?.phone) || null;
      const meta = getWaitlistMetaRoot((created as any)?.metadata);
      if (to && !meta.whatsapp?.waitlistJoinSentAt) {
        const [company, serviceName, proName] = await Promise.all([
          prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
          getAgendaServiceName(companyId, serviceKey),
          professionalKey ? getAgendaProfessionalName(companyId, professionalKey) : Promise.resolve(''),
        ]);

        const companyName = String(company?.name || '').trim() || 'Agenda';
        const date = formatDateBR(day);
        const windowStr = `${minutesToHHMM(startMin)}–${minutesToHHMM(endMin)}`;
        const profLabel = professionalKey ? (proName || professionalKey) : 'Qualquer profissional';

        const text = [
          `✅ Você entrou na fila de espera - ${companyName}`,
          serviceName ? `Serviço: ${serviceName}` : `Serviço: ${serviceKey}`,
          `Dia: ${date}`,
          `Janela: ${windowStr}`,
          `Profissional: ${profLabel}`,
          '',
          'Dica: você pode ficar na fila e também agendar outro horário para garantir atendimento.',
        ].join('\n');

        const q = await enqueueWhatsAppMessage({ companyId, to, text, priority: 0, kind: 'waitlist_joined' });
        whatsappSent = q.status !== 'CANCELLED';
        whatsappReason = q.reason;

        const nowIso = new Date().toISOString();
        const nextMeta = {
          ...meta.root,
          whatsapp: {
            ...meta.whatsapp,
            waitlistJoinAttempts: Number(meta.whatsapp?.waitlistJoinAttempts || 0) + 1,
            waitlistJoinLastAttemptAt: nowIso,
            waitlistJoinOutboxId: q.id,
            waitlistJoinQueuedAt: nowIso,
          },
        };

        await prisma.agendaWaitlistEntry.update({
          where: { id: created.id },
          data: { metadata: nextMeta as any },
          select: { id: true },
        });
      }
    } catch (err) {
      whatsappSent = false;
      whatsappReason = err instanceof Error ? err.message : String(err);
    }

    return res.status(201).json({ success: true, entry: created, notifications: { whatsappSent, whatsappReason } });
  } catch (error) {
    if (isWaitlistTableMissingError(error)) {
      return res.status(503).json({
        success: false,
        message: 'Fila de espera indisponível no momento (migração pendente).',
        code: 'WAITLIST_NOT_READY',
      });
    }
    next(error);
  }
});
// GET /api/public/agenda/:companyId/waitlist/me
router.get('/agenda/:companyId/waitlist/me', async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const rows = await prisma.agendaWaitlistEntry.findMany({
      where: {
        companyId,
        customerId: customer.id,
        status: { notIn: ['CANCELLED', 'EXPIRED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        day: true,
        serviceKey: true,
        professionalKey: true,
        windowStartMin: true,
        windowEndMin: true,
        createdAt: true,
      },
    });

    return res.json({ success: true, entries: rows });
  } catch (error) {
    if (isWaitlistTableMissingError(error)) {
      return res.status(503).json({
        success: false,
        message: 'Fila de espera indisponível no momento (migração pendente).',
        code: 'WAITLIST_NOT_READY',
      });
    }
    next(error);
  }
});
// DELETE /api/public/agenda/:companyId/waitlist/:id
router.delete('/agenda/:companyId/waitlist/:id', publicAgendaWriteLimiter, async (req, res, next) => {
  try {
    const companyId = String(req.params.companyId || '').trim();
    const id = String(req.params.id || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId inválido' });
    if (!id) return res.status(400).json({ success: false, message: 'id inválido' });

    await ensureAgendaCompany(companyId);

    const customer = await getCustomerFromRequest(req, companyId);
    if (!customer) {
      return res.status(401).json({ success: false, message: 'Faça login.' });
    }

    const row = await prisma.agendaWaitlistEntry.findUnique({
      where: { id },
      select: {
        id: true,
        companyId: true,
        customerId: true,
        status: true,
        day: true,
        serviceKey: true,
        professionalKey: true,
        windowStartMin: true,
        windowEndMin: true,
        metadata: true,
      },
    });
    if (!row || row.companyId !== companyId || row.customerId !== customer.id) {
      return res.status(404).json({ success: false, message: 'Entrada não encontrada.' });
    }

    await prisma.agendaWaitlistEntry.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    let whatsappSent = false;
    let whatsappReason: string | undefined;
    try {
      const to = normalizePhoneForWhatsapp((customer as any)?.phoneNorm) || normalizePhoneForWhatsapp((customer as any)?.phone) || null;
      const meta = getWaitlistMetaRoot((row as any)?.metadata);
      if (to && !meta.whatsapp?.waitlistCancelSentAt) {
        const [company, serviceName, proName] = await Promise.all([
          prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
          getAgendaServiceName(companyId, row.serviceKey),
          row.professionalKey ? getAgendaProfessionalName(companyId, row.professionalKey) : Promise.resolve(''),
        ]);

        const companyName = String(company?.name || '').trim() || 'Agenda';
        const date = formatDateBR(row.day);
        const windowStr = `${minutesToHHMM(row.windowStartMin)}–${minutesToHHMM(row.windowEndMin)}`;
        const profLabel = row.professionalKey ? (proName || row.professionalKey) : 'Qualquer profissional';

        const text = [
          `❌ Fila de espera cancelada - ${companyName}`,
          serviceName ? `Serviço: ${serviceName}` : (row.serviceKey ? `Serviço: ${row.serviceKey}` : ''),
          `Dia: ${date}`,
          `Janela: ${windowStr}`,
          `Profissional: ${profLabel}`,
        ].filter(Boolean).join('\n');

        const q = await enqueueWhatsAppMessage({ companyId, to, text, priority: 0, kind: 'waitlist_cancelled' });
        whatsappSent = q.status !== 'CANCELLED';
        whatsappReason = q.reason;

        const nowIso = new Date().toISOString();
        const nextMeta = {
          ...meta.root,
          whatsapp: {
            ...meta.whatsapp,
            waitlistCancelAttempts: Number(meta.whatsapp?.waitlistCancelAttempts || 0) + 1,
            waitlistCancelLastAttemptAt: nowIso,
            waitlistCancelOutboxId: q.id,
            waitlistCancelQueuedAt: nowIso,
          },
        };

        await prisma.agendaWaitlistEntry.update({
          where: { id: row.id },
          data: { metadata: nextMeta as any },
          select: { id: true },
        });
      }
    } catch (err) {
      whatsappSent = false;
      whatsappReason = err instanceof Error ? err.message : String(err);
    }

    return res.json({ success: true, notifications: { whatsappSent, whatsappReason } });
  } catch (error) {
    if (isWaitlistTableMissingError(error)) {
      return res.status(503).json({
        success: false,
        message: 'Fila de espera indisponível no momento (migração pendente).',
        code: 'WAITLIST_NOT_READY',
      });
    }
    next(error);
  }
});
}
