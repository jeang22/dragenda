import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { prisma } from '../../infra/prisma';
import { getAgendaCompanyDisplayName } from '../agenda-site/agendaSiteBranding.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import type { WhatsAppDispatchResult } from '../whatsapp/whatsappNotificationDispatcher.service';
import { enqueueWhatsAppMessage, type OutboxRow } from '../whatsapp-outbox/whatsappOutbox.service';
import { appLogger } from '../../infra/logger';
import { AGENDA_CLIENTS_SETTING_KEY, diffInCalendarDays, formatDateBR, formatTimeBR, getAgendaProfessionalsMap, getAgendaServicesMap, getLastClientServiceEvent, isAutoTemplateEnabled, loadInactiveDispatchLog, normalizeClientPhone, normalizeClients, parseDateSafe, saveInactiveDispatchLog } from './agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp';
import { BookingRow } from './agendaWhatsAppAutomation.service.types';
import { getBookingLink } from '../agenda-whatsapp-bot/agendaWhatsAppBot.service';
import { dayKeyAt, dayKeyInAppTimeZone, loadReturnProfiles } from '../agenda-retention/returnProfiles.service';
import { addDaysToKey, diffDayKeys } from '../agenda-retention/returnInterval';

export async function runAgendaWhatsAppInactiveNoBookingTick(companyId: string, now: Date): Promise<void> {
  const cfg = await getAgendaWhatsAppTemplates(companyId);
  if (!isAutoTemplateEnabled(cfg, 'inactiveNoBooking')) return;

  const inactiveDays = Math.max(1, Math.round(Number((cfg as any).inactiveNoBookingDays || 15)));

  if ((cfg as any).inactiveNoBookingMode === 'history') {
    await runReturnByHistory(companyId, now, cfg, inactiveDays);
    return;
  }

  const [clientsRow, serviceNameByKey, companyDisplayName, dispatchLog, bookingLink] = await Promise.all([
    prisma.companySetting.findUnique({
      where: {
        companyId_settingKey: { companyId, settingKey: AGENDA_CLIENTS_SETTING_KEY },
      },
      select: { configValue: true },
    }),
    getAgendaServicesMap(companyId),
    getAgendaCompanyDisplayName(companyId),
    loadInactiveDispatchLog(companyId),
    getBookingLink(companyId),
  ]);

  const clients = normalizeClients(clientsRow?.configValue);
  if (!clients.length) return;

  const nextLog = [...dispatchLog];
  let changed = false;

  for (const client of clients) {
    const phone = normalizeClientPhone(client.phone);
    if (!phone) continue;

    const lastVisitAtRaw = String(client.lastVisitAt || '').trim();
    const lastVisitAtDate = parseDateSafe(lastVisitAtRaw);
    if (!lastVisitAtDate) continue;

    const inactivityDays = diffInCalendarDays(now, lastVisitAtDate);
    if (inactivityDays !== inactiveDays) continue;

    const dedupAlreadySent = nextLog.some(
      (entry) => entry.phone === phone && entry.days === inactiveDays && entry.lastVisitAt === lastVisitAtRaw
    );
    if (dedupAlreadySent) continue;

    const lastEvent = getLastClientServiceEvent(client);
    const serviceKey = String(lastEvent?.serviceKey || '').trim();
    const servico = serviceKey ? serviceNameByKey.get(serviceKey) || serviceKey : 'atendimento';

    const text = renderWhatsAppTemplate((cfg.templates as any).inactiveNoBooking || '', {
      nome: client.name || '',
      dias: String(inactiveDays),
      dias_inativo: String(inactiveDays),
      servico,
      empresa: companyDisplayName,
      ultima_data: formatDateBR(lastVisitAtDate),
      link_agendamento: bookingLink,
    });

    if (!String(text || '').trim()) continue;

    try {
      // Promocional: vai pela fila (silêncio noturno, limite por cliente, descadastro).
      const q = await enqueueWhatsAppMessage({
        companyId,
        to: phone,
        text,
        priority: 2,
        kind: 'inactive_no_booking',
        dedupeKey: `inactive:${phone}:${lastVisitAtRaw}`,
      });
      // Cancelada por descadastro/limite também é decisão final para esta visita: registra para não reavaliar a cada minuto.
      if (q.status === 'CANCELLED') {
        appLogger.info('[agenda-whatsapp-inactive-no-booking] skipped by outbox', { companyId, reason: q.reason });
      }

      nextLog.push({
        phone,
        days: inactiveDays,
        lastVisitAt: lastVisitAtRaw,
        sentAt: new Date().toISOString(),
      });
      changed = true;
    } catch (error) {
      appLogger.warn('[agenda-whatsapp-inactive-no-booking] tick send exception', {
        companyId,
        to: phone,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!changed) return;

  const nowMs = now.getTime();
  const maxAgeMs = 180 * 24 * 60 * 60 * 1000;
  const trimmed = nextLog
    .filter((entry) => {
      const sentAt = parseDateSafe(entry.sentAt);
      if (!sentAt) return false;
      return nowMs - sentAt.getTime() <= maxAgeMs;
    })
    .slice(-10_000);

  await saveInactiveDispatchLog(companyId, trimmed);
}

// Dia (chave do fuso do app) em que o modo histórico já rodou por empresa. Agendadores rodam só na
// instância 0; num reinício roda de novo e o dedupe da fila evita mensagem repetida.
const historyRunDay = new Map<string, string>();
const RETURN_DUE_GRACE_DAYS = 2;

/** Modo histórico: cada cliente recebe o lembrete na data prevista pelo próprio intervalo de visitas. */
async function runReturnByHistory(companyId: string, now: Date, cfg: any, fallbackDays: number): Promise<void> {
  const today = dayKeyInAppTimeZone(now);
  if (historyRunDay.get(companyId) === today) return;
  try {
    const [profiles, serviceNameByKey, empresa, bookingLink] = await Promise.all([
      loadReturnProfiles(companyId, now, fallbackDays),
      getAgendaServicesMap(companyId),
      getAgendaCompanyDisplayName(companyId),
      getBookingLink(companyId),
    ]);
    const earliest = addDaysToKey(today, -RETURN_DUE_GRACE_DAYS);
    const notBefore = new Date(Math.max(now.getTime(), dayKeyAt(today, 10).getTime()));
    for (const p of profiles) {
      // Só quem venceu hoje ou há até 2 dias (folga para servidor parado): ligar o modo numa
      // barbearia antiga não dispara promoção para todos os atrasados de uma vez.
      if (p.dueKey > today || p.dueKey < earliest) continue;
      if (await hasActiveBookingByPhone(companyId, p.phone)) continue;
      const dias = String(diffDayKeys(today, p.lastVisitKey));
      const text = renderWhatsAppTemplate(cfg?.templates?.inactiveNoBooking || '', {
        nome: p.name || '',
        dias,
        dias_inativo: dias,
        intervalo: String(p.intervalDays),
        servico: p.lastServiceKey ? serviceNameByKey.get(p.lastServiceKey) || p.lastServiceKey : 'atendimento',
        empresa,
        ultima_data: formatDateBR(dayKeyAt(p.lastVisitKey, 12)),
        link_agendamento: bookingLink,
      });
      if (!text.trim()) continue;
      await enqueueWhatsAppMessage({
        companyId,
        to: p.phone,
        text,
        priority: 2,
        kind: 'inactive_no_booking',
        dedupeKey: `return:${p.phone}:${p.lastVisitKey}`,
        notBefore,
        metadata: { phone: p.phone, intervalDays: p.intervalDays, fromHistory: p.fromHistory },
      });
    }
    historyRunDay.set(companyId, today);
  } catch (error) {
    appLogger.warn('[agenda-whatsapp-return] history tick failed', {
      companyId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
export function getWhatsappMeta(metadata: any): any {
  const m = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const w = m.whatsapp && typeof m.whatsapp === 'object' && !Array.isArray(m.whatsapp) ? m.whatsapp : {};
  return { root: m, whatsapp: w };
}
export function normalizePhone(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}
export async function hasActiveBookingByPhone(companyId: string, phone: string): Promise<boolean> {
  const phoneNorm = normalizePhone(phone);
  if (!phoneNorm) return false;

  const since = new Date();
  since.setDate(since.getDate() - 1);

  const booking = await prisma.agendaTotemBooking.findFirst({
    where: {
      companyId,
      phone: phoneNorm,
      startsAt: { gte: since },
      status: { notIn: ['CANCELLED', 'CANCELED'] },
    },
    select: { id: true },
  });

  return Boolean(booking);
}
export async function buildBookingVars(
  companyId: string,
  companyDisplayName: string,
  booking: BookingRow,
  serviceNameByKey: Map<string, string>,
  professionalNameByKey?: Map<string, string>
) {
  const servico = booking.serviceKey ? serviceNameByKey.get(String(booking.serviceKey).trim()) || String(booking.serviceKey) : '';
  const proKey = booking.professionalKey ? String(booking.professionalKey).trim() : '';
  const profissional = proKey && professionalNameByKey ? professionalNameByKey.get(proKey) || proKey : '';

  return {
    nome: booking.customerName || '',
    data: formatDateBR(booking.startsAt),
    hora: formatTimeBR(booking.startsAt),
    servico,
    profissional,
    empresa: companyDisplayName,
  };
}
export async function sendBookingConfirmationWhatsApp(companyId: string, booking: BookingRow): Promise<{ sent: boolean; reason?: string }> {
  const { whatsapp } = getWhatsappMeta(booking.metadata);
  if (whatsapp?.confirmationSentAt) return { sent: false, reason: 'already_sent' };
  if (whatsapp?.confirmationQueuedAt) return { sent: false, reason: 'already_queued' };

  const [cfg, serviceNameByKey, professionalNameByKey, companyDisplayName] = await Promise.all([
    getAgendaWhatsAppTemplates(companyId),
    getAgendaServicesMap(companyId),
    getAgendaProfessionalsMap(companyId),
    getAgendaCompanyDisplayName(companyId),
  ]);

  if (!isAutoTemplateEnabled(cfg, 'bookingConfirmation')) {
    return { sent: false, reason: 'template_disabled' };
  }
  const vars = await buildBookingVars(companyId, companyDisplayName, booking, serviceNameByKey, professionalNameByKey);
  const text = renderWhatsAppTemplate(cfg.templates.bookingConfirmation, vars);

  // Vai pela fila; o resultado é gravado por applyBookingConfirmationOutboxResult quando sair.
  const q = await enqueueWhatsAppMessage({
    companyId,
    to: booking.phone,
    text,
    priority: 0,
    kind: 'booking_confirmation',
    dedupeKey: `confirm:${booking.id}`,
    // Confirmação depois do horário não serve.
    expiresAt: new Date(booking.startsAt),
    metadata: { bookingId: booking.id },
  });

  const meta = getWhatsappMeta(booking.metadata);
  await prisma.agendaTotemBooking.update({
    where: { id: booking.id },
    data: {
      metadata: {
        ...meta.root,
        whatsapp: { ...meta.whatsapp, confirmationQueuedAt: new Date().toISOString(), confirmationOutboxId: q.id },
      } as any,
    },
  });
  const queued = q.status === 'PENDING' || q.status === 'SENDING' || q.status === 'SENT';
  return queued ? { sent: true } : { sent: false, reason: q.reason || q.status.toLowerCase() };
}

/** Tratador da fila para 'booking_confirmation': grava o resultado no metadata do agendamento. */
export async function applyBookingConfirmationOutboxResult(msg: OutboxRow, r: WhatsAppDispatchResult | null): Promise<void> {
  const bookingId = String((msg.metadata as any)?.bookingId || '');
  if (!bookingId) return;
  const booking = await prisma.agendaTotemBooking.findUnique({ where: { id: bookingId }, select: { metadata: true } });
  if (!booking) return;
  const meta = getWhatsappMeta(booking.metadata);
  const sent = msg.status === 'SENT';
  const whatsapp: Record<string, unknown> = {
    ...meta.whatsapp,
    confirmationAttempts: Number(meta.whatsapp?.confirmationAttempts || 0) + 1,
    confirmationLastAttemptAt: new Date().toISOString(),
    confirmationLastProvider: r?.provider,
    confirmationLastMessageId: r?.messageId,
    confirmationLastReason: sent ? undefined : msg.lastError || r?.reason || 'send_failed',
  };
  if (sent) whatsapp.confirmationSentAt = (msg.sentAt ?? new Date()).toISOString();
  else {
    appLogger.warn('[agenda-whatsapp-confirmation] send failed', { bookingId, companyId: msg.companyId, reason: whatsapp.confirmationLastReason });
  }
  await prisma.agendaTotemBooking.update({ where: { id: bookingId }, data: { metadata: { ...meta.root, whatsapp } as any } });
}
