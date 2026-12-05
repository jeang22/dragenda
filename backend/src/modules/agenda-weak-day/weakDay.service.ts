import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import { getPartsInAppTimeZone } from '../../config/timezone';
import { isAgendaSegment } from '../../utils/segment';
import { getAgendaBlocks, getAgendaCompanyWorkingHours } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.slots';
import { getAgendaProfessionals, getAgendaServices } from '../agenda-whatsapp-agent/agendaWhatsAppAgent.data';
import { hasActiveBookingByPhone } from '../agenda-whatsapp-automation/agendaWhatsAppAutomation.service.runAgendaWhatsAppInactiveNoBookingTick';
import { isOptedOut } from '../whatsapp-outbox/whatsappOptOut';
import { addDaysToKey, diffDayKeys } from '../agenda-retention/returnInterval';
import { dayKeyAt, dayKeyInAppTimeZone, loadReturnProfiles } from '../agenda-retention/returnProfiles.service';
import { bookedMinutes, dayCapacityMinutes, evaluateWeakDay, weakDayCouponCode, weekdayOfKey, WEEKDAY_LABEL, type DayBlock } from './weakDay';
import { enqueueWhatsAppMessage, registerOutboxPrecheck } from '../whatsapp-outbox/whatsappOutbox.service';
import { renderWhatsAppTemplate } from '../agenda-whatsapp-templates/agendaWhatsAppTemplateRenderer';
import { getBookingLink } from '../agenda-whatsapp-bot/agendaWhatsAppBot.service';

const DAY_MS = 24 * 60 * 60 * 1000;
export const WEAK_DAY_DEFAULT_PERCENT = 15;
export const WEAK_DAY_AUDIENCE_MAX = 40;
const AUDIENCE_LAST_VISIT_DAYS = 90;
const BASELINE_WEEKS = 8;
const LOOKAHEAD_DAYS = 7;

type Ctx = Awaited<ReturnType<typeof loadCtx>>;

async function loadCtx(companyId: string) {
  const [companyHours, professionals, services, blocks] = await Promise.all([
    getAgendaCompanyWorkingHours(companyId),
    getAgendaProfessionals(companyId),
    getAgendaServices(companyId),
    getAgendaBlocks(companyId),
  ]);
  const durations = new Map(services.map((s) => [s.id, Math.max(0, Number(s.durationMinutes) || 0)] as [string, number]).filter(([, d]) => d > 0));
  return { companyHours, professionals, durations, blocks };
}

const minuteOfDay = (d: Date) => {
  const p = getPartsInAppTimeZone(d);
  return p.hour * 60 + p.minute;
};

function dayBlocks(ctx: Ctx, dayStart: Date, dayEnd: Date): DayBlock[] {
  return ctx.blocks
    .filter((b) => new Date(b.endsAt) > dayStart && new Date(b.startsAt) < dayEnd)
    .map((b) => ({
      start: new Date(b.startsAt) <= dayStart ? 0 : minuteOfDay(new Date(b.startsAt)),
      end: new Date(b.endsAt) >= dayEnd ? 1440 : minuteOfDay(new Date(b.endsAt)),
      professionalKey: b.professionalKey,
    }));
}

/** Capacidade e agendamentos (não cancelados) de um dia; createdAt vem junto para a base por antecedência. */
async function loadDay(ctx: Ctx, companyId: string, dayKey: string) {
  const dayStart = dayKeyAt(dayKey, 0);
  const dayEnd = dayKeyAt(addDaysToKey(dayKey, 1), 0);
  const capacity = dayCapacityMinutes({ weekday: weekdayOfKey(dayKey), companyHours: ctx.companyHours, professionals: ctx.professionals, blocks: dayBlocks(ctx, dayStart, dayEnd) });
  const bookings = await prisma.agendaTotemBooking.findMany({
    where: { companyId, startsAt: { gte: dayStart, lt: dayEnd }, status: { notIn: ['CANCELLED', 'CANCELED'] } },
    select: { serviceKey: true, createdAt: true },
  });
  return { capacity, bookings };
}

export async function evaluateCompanyDay(companyId: string, dayKey: string, now: Date, ctx?: Ctx) {
  const c = ctx ?? (await loadCtx(companyId));
  const today = await loadDay(c, companyId, dayKey);
  const samples = [];
  for (let k = 1; k <= BASELINE_WEEKS; k++) {
    const past = await loadDay(c, companyId, addDaysToKey(dayKey, -7 * k));
    const cutoff = new Date(now.getTime() - 7 * k * DAY_MS);
    samples.push({
      capacity: past.capacity,
      bookedAtLead: bookedMinutes(past.bookings.filter((b) => b.createdAt <= cutoff), c.durations),
      bookedFinal: bookedMinutes(past.bookings, c.durations),
    });
  }
  return evaluateWeakDay({ capacity: today.capacity, booked: bookedMinutes(today.bookings, c.durations), samples });
}

/** Público: visita nos últimos 90 dias, sem agendamento futuro, não descadastrado; quem está mais "na época" primeiro. */
export async function loadWeakDayAudience(companyId: string, dayKey: string, now: Date, max = WEAK_DAY_AUDIENCE_MAX) {
  const todayKey = dayKeyInAppTimeZone(now);
  const since = addDaysToKey(todayKey, -AUDIENCE_LAST_VISIT_DAYS);
  const profiles = (await loadReturnProfiles(companyId, now, 30))
    .filter((p) => p.lastVisitKey >= since)
    .sort((a, b) => Math.abs(diffDayKeys(a.dueKey, dayKey)) - Math.abs(diffDayKeys(b.dueKey, dayKey)) || a.phone.localeCompare(b.phone));
  const out: Array<{ phone: string; name: string }> = [];
  for (const p of profiles) {
    if (out.length >= max) break;
    if (await hasActiveBookingByPhone(companyId, p.phone)) continue;
    if (await isOptedOut(companyId, p.phone)) continue;
    out.push({ phone: p.phone, name: p.name || '' });
  }
  return out;
}

/** Cria sugestões para D+1..D+7 (uma por dia; dia que já tem sugestão, em qualquer status, não é reavaliado). */
export async function detectWeakDays(companyId: string, now: Date): Promise<number> {
  const todayKey = dayKeyInAppTimeZone(now);
  const days = Array.from({ length: LOOKAHEAD_DAYS }, (_, i) => addDaysToKey(todayKey, i + 1));
  const existing = new Set(
    (await prisma.agendaWeakDaySuggestion.findMany({ where: { companyId, day: { in: days } }, select: { day: true } })).map((r) => r.day),
  );
  const ctx = await loadCtx(companyId);
  if (!ctx.professionals.length) return 0;
  let created = 0;
  for (const day of days) {
    if (existing.has(day)) continue;
    const r = await evaluateCompanyDay(companyId, day, now, ctx);
    if (!r.weak) continue;
    const audience = await loadWeakDayAudience(companyId, day, now);
    if (!audience.length) continue;
    try {
      await prisma.agendaWeakDaySuggestion.create({
        data: { companyId, day, occupancyNow: r.occupancyNow, occupancyBaseline: r.baseline, suggestedPercent: WEAK_DAY_DEFAULT_PERCENT, audienceSize: audience.length },
      });
      created++;
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err; // outra rodada criou ao mesmo tempo
    }
  }
  return created;
}

export async function expirePastWeakDaySuggestions(now: Date): Promise<number> {
  const r = await prisma.agendaWeakDaySuggestion.updateMany({ where: { status: 'SUGGESTED', day: { lt: dayKeyInAppTimeZone(now) } }, data: { status: 'EXPIRED' } });
  return r.count;
}

/** Rotina diária (07:00): expira as vencidas e procura dias fracos em cada barbearia ativa. */
export async function runWeakDayTick(now = new Date()): Promise<void> {
  await expirePastWeakDaySuggestions(now);
  const companies = await prisma.company.findMany({ where: { active: true }, select: { id: true, segment: true } });
  for (const c of companies) {
    if (!isAgendaSegment(c.segment)) continue;
    try {
      await detectWeakDays(c.id, now);
    } catch (err) {
      appLogger.warn('[weak-day] detect failed', { companyId: c.id, error: String((err as any)?.message || err) });
    }
  }
}

export const WEAK_DAY_DEFAULT_MESSAGE =
  'Oi, {{nome}}! 💈 {{dia}} ainda tem horário livre na {{empresa}}. Agendando para esse dia você ganha {{desconto}}% de desconto com o cupom {{cupom}}.\n\nAgende aqui: {{link_agendamento}}\n\nPara não receber promoções, responda PARAR.';

export function weakDayLabel(dayKey: string): string {
  const [, m, d] = dayKey.split('-');
  return `${WEEKDAY_LABEL[weekdayOfKey(dayKey)]} (${d}/${m})`;
}

export class WeakDayError extends Error {
  statusCode = 409;
}

async function createDayCoupon(companyId: string, dayKey: string, percent: number, suggestionId: string) {
  const [, m, d] = dayKey.split('-');
  const base = weakDayCouponCode(dayKey, percent);
  for (const code of [base, `${base}-${d}${m}`, `${base}-${d}${m}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`]) {
    try {
      return await prisma.agendaDiscountCoupon.create({
        data: { companyId, code, kind: 'PERCENT', percent, active: true, metadata: { validDate: dayKey, source: 'weak_day', suggestionId } },
        select: { id: true, code: true },
      });
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err; // código já usado: tenta o próximo
    }
  }
  throw new Error('coupon_code_taken');
}

/** Só uma aprovação passa (updateMany condicionado ao status). Cria o cupom do dia e põe as mensagens na fila (prioridade 2). */
export async function approveWeakDaySuggestion(companyId: string, id: string, input: { percent: number; message: string }, now = new Date()) {
  const s = await prisma.agendaWeakDaySuggestion.findFirst({ where: { id, companyId } });
  if (!s) throw Object.assign(new WeakDayError('Sugestão não encontrada.'), { statusCode: 404 });
  if (s.day <= dayKeyInAppTimeZone(now)) throw new WeakDayError('Esse dia já chegou.');
  const claimed = await prisma.agendaWeakDaySuggestion.updateMany({
    where: { id, companyId, status: 'SUGGESTED' },
    data: { status: 'APPROVED', suggestedPercent: input.percent, metadata: { approvedAt: now.toISOString(), message: input.message } },
  });
  if (!claimed.count) throw new WeakDayError('Sugestão já foi tratada.');

  let coupon: { id: string; code: string };
  try {
    coupon = await createDayCoupon(companyId, s.day, input.percent, id);
  } catch (err) {
    await prisma.agendaWeakDaySuggestion.update({ where: { id }, data: { status: 'SUGGESTED', metadata: undefined } });
    throw err;
  }

  const [company, link, audience] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    getBookingLink(companyId),
    loadWeakDayAudience(companyId, s.day, now),
  ]);
  let queued = 0;
  for (const person of audience) {
    const text = renderWhatsAppTemplate(input.message, {
      nome: String(person.name || '').split(' ')[0] || 'tudo bem',
      empresa: company?.name || '',
      dia: weakDayLabel(s.day),
      desconto: input.percent,
      cupom: coupon.code,
      link_agendamento: link,
    });
    try {
      const r = await enqueueWhatsAppMessage({
        companyId,
        to: person.phone,
        text,
        priority: 2,
        kind: 'weak_day_promo',
        dedupeKey: `weakday:${id}:${person.phone}`,
        // Até o meio-dia do próprio dia: aprovada à noite, a mensagem ainda sai de manhã (silêncio até 08h).
        expiresAt: dayKeyAt(s.day, 12),
        metadata: { suggestionId: id, day: s.day },
      });
      if (r.status === 'PENDING') queued++;
    } catch (err) {
      appLogger.warn('[weak-day] enqueue failed', { companyId, id, error: String((err as any)?.message || err) });
    }
  }
  await prisma.agendaWeakDaySuggestion.update({
    where: { id },
    data: { couponId: coupon.id, metadata: { approvedAt: now.toISOString(), message: input.message, couponCode: coupon.code, queued, audience: audience.length } },
  });
  return { couponCode: coupon.code, queued, audience: audience.length };
}

export async function dismissWeakDaySuggestion(companyId: string, id: string) {
  const r = await prisma.agendaWeakDaySuggestion.updateMany({ where: { id, companyId, status: 'SUGGESTED' }, data: { status: 'DISMISSED' } });
  if (!r.count) throw new WeakDayError('Sugestão já foi tratada.');
}

export async function listOpenWeakDaySuggestions(companyId: string, now = new Date()) {
  const rows = await prisma.agendaWeakDaySuggestion.findMany({
    where: { companyId, status: 'SUGGESTED', day: { gt: dayKeyInAppTimeZone(now) } },
    orderBy: { day: 'asc' },
  });
  return rows.map((r) => ({
    id: r.id,
    day: r.day,
    dayLabel: weakDayLabel(r.day),
    occupancyNow: r.occupancyNow,
    occupancyBaseline: r.occupancyBaseline,
    suggestedPercent: r.suggestedPercent,
    audienceSize: r.audienceSize,
  }));
}

// Quem agendou enquanto a mensagem esperava na fila não recebe a promoção.
registerOutboxPrecheck('weak_day_promo', async (msg) => !(await hasActiveBookingByPhone(msg.companyId, msg.toPhone)));
