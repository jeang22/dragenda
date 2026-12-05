import { prisma } from '../../infra/prisma';
import { getPartsInAppTimeZone, startOfDayInAppTimeZone } from '../../config/timezone';
import { getAgendaWhatsAppTemplates } from '../agenda-whatsapp-templates/agendaWhatsAppTemplates.service';
import { isAutoTemplateEnabled } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service.sendReviewLinkWhatsApp';
import { hasActiveBookingByPhone } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { isOptedOut } from '../whatsapp-outbox/whatsappOptOut';
import { addDaysToKey } from './returnInterval';
import { dayKeyInAppTimeZone, loadReturnProfiles, normalizeVisitPhone } from './returnProfiles.service';

export const AUTO_RETURN_SOURCE = 'auto_return_due';
const MIN_LEAD_MS = 2 * 60 * 60 * 1000;
const DUE_DAYS_BEFORE = 7;
const DUE_DAYS_AFTER = 3;

/**
 * Horário desmarcado e ninguém na lista de espera: coloca na lista até N clientes "na época" de voltar
 * (data prevista entre 7 dias antes e 3 dias depois da vaga, mesmo serviço da última visita, sem agendamento,
 * não descadastrados), do mais atrasado ao menos. O fluxo de oferta da lista de espera faz o resto.
 * Retorna quantas entradas criou; 0 se a vaga já foi preenchida assim antes (evita laço com a oferta).
 */
export async function fillWaitlistWithReturnDueClients(params: { companyId: string; startsAt: Date; serviceKey: string; now?: Date }): Promise<number> {
  const { companyId, startsAt, serviceKey } = params;
  const now = params.now ?? new Date();
  if (startsAt.getTime() - now.getTime() < MIN_LEAD_MS) return 0;

  const cfg = await getAgendaWhatsAppTemplates(companyId);
  if (!isAutoTemplateEnabled(cfg, 'waitlistAutoReturnOffer')) return 0;

  const day = startOfDayInAppTimeZone(startsAt);
  const p = getPartsInAppTimeZone(startsAt);
  const minuteOfDay = p.hour * 60 + p.minute;
  const sameDay = await prisma.agendaWaitlistEntry.findMany({
    where: { companyId, day, serviceKey },
    select: { phoneNorm: true, status: true, windowStartMin: true, metadata: true },
  });
  if (sameDay.some((e) => e.windowStartMin === minuteOfDay && (e.metadata as any)?.source === AUTO_RETURN_SOURCE)) return 0;
  const busy = new Set(sameDay.filter((e) => e.status === 'WAITING' || e.status === 'OFFERED').map((e) => e.phoneNorm));
  // Quem tinha agendamento neste horário (inclusive quem acabou de desmarcar) não recebe a vaga de volta.
  const bookedHere = await prisma.agendaTotemBooking.findMany({ where: { companyId, startsAt }, select: { phone: true } });
  for (const b of bookedHere) busy.add(normalizeVisitPhone(b.phone));

  // Quem tem menos de 3 visitas usa o prazo fixo do lembrete de retorno (30 se o modo fixo estiver em uso).
  const fallbackDays = cfg.inactiveNoBookingMode === 'history' ? cfg.inactiveNoBookingDays : 30;
  const slotKey = dayKeyInAppTimeZone(startsAt);
  const from = addDaysToKey(slotKey, -DUE_DAYS_BEFORE);
  const to = addDaysToKey(slotKey, DUE_DAYS_AFTER);
  const candidates = (await loadReturnProfiles(companyId, now, fallbackDays))
    .filter((c) => c.lastServiceKey === serviceKey && c.dueKey >= from && c.dueKey <= to && !busy.has(c.phone))
    .sort((a, b) => a.dueKey.localeCompare(b.dueKey) || a.phone.localeCompare(b.phone));

  let created = 0;
  for (const c of candidates) {
    if (created >= cfg.waitlistAutoReturnMax) break;
    if (await hasActiveBookingByPhone(companyId, c.phone)) continue;
    if (await isOptedOut(companyId, c.phone)) continue;
    const customer =
      (await prisma.customer.findFirst({ where: { companyId, phoneNorm: c.phone }, select: { id: true } })) ??
      (await prisma.customer.create({ data: { companyId, name: c.name || 'Cliente', phone: c.phone, phoneNorm: c.phone }, select: { id: true } }));
    await prisma.agendaWaitlistEntry.create({
      data: {
        companyId,
        customerId: customer.id,
        phone: c.phone,
        phoneNorm: c.phone,
        serviceKey,
        professionalKey: null,
        day,
        windowStartMin: minuteOfDay,
        windowEndMin: minuteOfDay,
        status: 'WAITING',
        metadata: { source: AUTO_RETURN_SOURCE, slotStartsAt: startsAt.toISOString(), dueKey: c.dueKey },
      },
    });
    created++;
  }
  return created;
}
