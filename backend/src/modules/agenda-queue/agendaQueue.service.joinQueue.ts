import { prisma } from '../../infra/prisma';
import { getPartsInAppTimeZone } from '../../config/timezone';
import { listBarberServices, listBarberProfessionals } from '../agenda-config/barberRelationalCatalog.service';
import { runDbTransaction } from '../../infra/dbRetry';
import { Prisma } from '@prisma/client';
import { enqueueWhatsAppMessage } from '../whatsapp-outbox/whatsappOutbox.service';
import { Ctx, ServiceSettings } from './agendaQueue.service.types';

/**
 * Fila por ordem de chegada. Cada cliente tem UMA senha. Quem escolhe "geral" é elegível para todos os
 * profissionais: o primeiro que ficar livre chama, e como a senha é única ela some das outras filas sozinha.
 */

export const SERVICE_MODE_KEY = 'agenda_service_mode';
/** Cliente chamado que não aparece em 10 min perde a vez. */
export const CALL_GRACE_MIN = 10;
/** Quantas vezes a mesma senha pode ceder a vez. */
export const MAX_SKIPS = 3;
export const ACTIVE = ['WAITING', 'CALLED', 'IN_SERVICE'] as const;
// ---------- configuração ----------

export async function getServiceSettings(companyId: string): Promise<ServiceSettings> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: SERVICE_MODE_KEY } },
    select: { configValue: true },
  });
  const v: any = row?.configValue && typeof row.configValue === 'object' ? row.configValue : {};
  return {
    mode: v.mode === 'walkin' ? 'walkin' : 'appointments',
    pausedProfessionalKeys: Array.isArray(v.pausedProfessionalKeys) ? v.pausedProfessionalKeys.map(String) : [],
  };
}
export async function saveServiceSettings(companyId: string, patch: Partial<ServiceSettings>): Promise<ServiceSettings> {
  const next = { ...(await getServiceSettings(companyId)), ...patch };
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: SERVICE_MODE_KEY } },
    create: { companyId, settingKey: SERVICE_MODE_KEY, configValue: next as any },
    update: { configValue: next as any },
  });
  return next;
}
// ---------- utilidades ----------

export function todayKey(d = new Date()) {
  const p = getPartsInAppTimeZone(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
export class QueueError extends Error {
  constructor(public statusCode: number, message: string, public code?: string) {
    super(message);
  }
}
export async function loadCtx(companyId: string): Promise<Ctx> {
  const [services, professionals, settings] = await Promise.all([
    listBarberServices(companyId),
    listBarberProfessionals(companyId),
    getServiceSettings(companyId),
  ]);
  return {
    services: new Map((services as any[]).map((s) => [String(s.id), s])),
    pros: (professionals as any[]).filter((p) => p.active !== false),
    settings,
  };
}
/** Limpezas "preguiçosas" a cada leitura: senhas de dias anteriores e chamados que não apareceram. */
export async function housekeeping(companyId: string, dateKey: string) {
  const now = new Date();
  await prisma.agendaQueueTicket.updateMany({
    where: { companyId, dateKey: { lt: dateKey }, status: { in: [...ACTIVE] } },
    data: { status: 'CANCELLED', finishedAt: now },
  });
  await prisma.agendaQueueTicket.updateMany({
    where: { companyId, dateKey, status: 'CALLED', calledAt: { lt: new Date(now.getTime() - CALL_GRACE_MIN * 60000) } },
    data: { status: 'NO_SHOW', finishedAt: now },
  });
}
/** Próxima senha depois da minha que disputa o mesmo profissional (mesmo escolhido ou "geral"). */
export function nextOverlapping<T extends { id: string; professionalKey: string | null }>(waitingInOrder: T[], me: T): T | null {
  const idx = waitingInOrder.findIndex((t) => t.id === me.id);
  for (let i = idx + 1; i < waitingInOrder.length; i++) {
    const o = waitingInOrder[i];
    if (!me.professionalKey || !o.professionalKey || o.professionalKey === me.professionalKey) return o;
  }
  return null;
}
// ---------- entrar / sair / pular ----------

export async function joinQueue(params: {
  companyId: string;
  customer: { id: string; name: string; phone?: string | null } | null;
  customerName?: string;
  phone?: string | null;
  serviceKey: string;
  professionalKey?: string | null;
  origin: 'site' | 'counter';
  isOpen: (professionalKey: string) => Promise<boolean>;
}) {
  const { companyId } = params;
  const ctx = await loadCtx(companyId);
  if (ctx.settings.mode !== 'walkin') throw new QueueError(409, 'Este negócio atende com hora marcada.', 'NOT_WALKIN');

  const service: any = ctx.services.get(params.serviceKey);
  if (!service || service.active === false || (params.origin === 'site' && service.channels?.site === false)) {
    throw new QueueError(400, 'Serviço indisponível.');
  }

  const proKey = params.professionalKey ? String(params.professionalKey).trim() : null;
  const allowed: string[] = Array.isArray(service.enabledProfessionalIds) ? service.enabledProfessionalIds : [];
  const candidates = ctx.pros.filter((p) => {
    const k = String(p.id);
    if (proKey && k !== proKey) return false;
    if (allowed.length && !allowed.includes(k)) return false;
    return !ctx.settings.pausedProfessionalKeys.includes(k);
  });
  if (proKey && !ctx.pros.some((p) => String(p.id) === proKey)) throw new QueueError(400, 'Profissional indisponível.');
  if (proKey && allowed.length && !allowed.includes(proKey)) throw new QueueError(400, 'Este serviço não é feito por este profissional.');
  const openFlags = await Promise.all(candidates.map((p) => params.isOpen(String(p.id)).catch(() => true)));
  if (!candidates.some((_, i) => openFlags[i])) {
    throw new QueueError(409, proKey ? 'Este profissional não está atendendo agora.' : 'Ninguém está atendendo agora.', 'CLOSED');
  }

  const name = String(params.customer?.name || params.customerName || '').trim();
  if (!name) throw new QueueError(400, 'Informe o nome.');
  const dateKey = todayKey();

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await runDbTransaction(
        'agenda_queue_join',
        async (tx) => {
          if (params.customer) {
            const already = await tx.agendaQueueTicket.findFirst({
              where: { companyId, dateKey, customerId: params.customer.id, status: { in: [...ACTIVE] } },
              select: { id: true },
            });
            if (already) throw new QueueError(409, 'Você já está na fila.', 'ALREADY_IN_QUEUE');
          }
          const last = await tx.agendaQueueTicket.aggregate({ where: { companyId, dateKey }, _max: { number: true } });
          return tx.agendaQueueTicket.create({
            data: {
              companyId,
              dateKey,
              number: (last._max.number || 0) + 1,
              customerId: params.customer?.id || null,
              customerName: name,
              phone: (params.customer?.phone || params.phone || null) as string | null,
              serviceKey: params.serviceKey,
              professionalKey: proKey,
              origin: params.origin,
            },
          });
        },
        { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxAttempts: 1 }
      );
    } catch (err: any) {
      if (err instanceof QueueError) throw err;
      // conflito de numeração (duas entradas ao mesmo tempo): tenta de novo
      if (err?.code === 'P2002' || err?.code === 'P2034' || /serializ|unique/i.test(String(err?.message))) {
        if (/one_active_per_customer/.test(String(err?.message))) throw new QueueError(409, 'Você já está na fila.', 'ALREADY_IN_QUEUE');
        continue;
      }
      throw err;
    }
  }
  throw new QueueError(503, 'Fila ocupada, tente novamente.');
}
export async function leaveQueue(companyId: string, ticketId: string, customerId?: string | null) {
  const t = await prisma.agendaQueueTicket.findFirst({ where: { id: ticketId, companyId } });
  if (!t || (customerId !== undefined && customerId !== null && t.customerId !== customerId)) throw new QueueError(404, 'Senha não encontrada.');
  if (!ACTIVE.includes(t.status as any)) return t;
  if (t.status === 'IN_SERVICE') throw new QueueError(409, 'O atendimento já começou.');
  return prisma.agendaQueueTicket.update({ where: { id: t.id }, data: { status: 'CANCELLED', finishedAt: new Date() } });
}
/** Cede a vez: troca de lugar com a próxima senha que disputa o mesmo profissional. */
export async function skipTurn(companyId: string, ticketId: string, customerId: string) {
  return runDbTransaction(
    'agenda_queue_skip',
    async (tx) => {
      const me = await tx.agendaQueueTicket.findFirst({ where: { id: ticketId, companyId, customerId } });
      if (!me) throw new QueueError(404, 'Senha não encontrada.');
      if (me.status !== 'WAITING') throw new QueueError(409, 'Só dá para pular a vez enquanto você aguarda.');
      if (me.skipCount >= MAX_SKIPS) throw new QueueError(409, `Você já pulou a vez ${MAX_SKIPS} vezes.`, 'NO_SKIPS_LEFT');
      const waiting = await tx.agendaQueueTicket.findMany({ where: { companyId, dateKey: me.dateKey, status: 'WAITING' }, orderBy: { orderAt: 'asc' } });
      const next = nextOverlapping(waiting, me);
      if (!next) throw new QueueError(409, 'Não há ninguém atrás de você para passar a vez.', 'NOBODY_BEHIND');
      await tx.agendaQueueTicket.update({ where: { id: me.id }, data: { orderAt: next.orderAt, skipCount: { increment: 1 } } });
      await tx.agendaQueueTicket.update({ where: { id: next.id }, data: { orderAt: me.orderAt } });
      return { skippedFor: next.number };
    },
    { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxAttempts: 3 }
  );
}
// ---------- operação do balcão ----------

export async function notifyCalled(companyId: string, t: { phone: string | null; customerName: string; number: number }, proName: string) {
  if (!t.phone) return;
  try {
    await enqueueWhatsAppMessage({
      companyId,
      to: t.phone,
      text: `🔔 ${t.customerName.split(' ')[0]}, é a sua vez!\n\nSenha ${String(t.number).padStart(3, '0')}. Vá até ${proName}.\nVocê tem ${CALL_GRACE_MIN} minutos para chegar.`,
      priority: 0,
      kind: 'queue_called',
      // Depois da tolerância a chamada não serve mais.
      expiresAt: new Date(Date.now() + CALL_GRACE_MIN * 60_000),
    });
  } catch {
    // aviso é best-effort: a tela do cliente também mostra a chamada
  }
}
/** Chama a próxima senha elegível para o profissional (ou uma senha específica, se informada). */
export async function callNext(companyId: string, professionalKey: string, ticketId?: string | null) {
  const ctx = await loadCtx(companyId);
  const pro = ctx.pros.find((p) => String(p.id) === professionalKey);
  if (!pro) throw new QueueError(404, 'Profissional não encontrado.');
  const dateKey = todayKey();
  await housekeeping(companyId, dateKey);

  const called = await runDbTransaction(
    'agenda_queue_call',
    async (tx) => {
      const busy = await tx.agendaQueueTicket.findFirst({
        where: { companyId, dateKey, assignedProfessionalKey: professionalKey, status: { in: ['CALLED', 'IN_SERVICE'] } },
        select: { number: true },
      });
      if (busy) throw new QueueError(409, `Finalize antes a senha ${String(busy.number).padStart(3, '0')}.`, 'PRO_BUSY');
      const pick = await tx.agendaQueueTicket.findFirst({
        where: {
          companyId, dateKey, status: 'WAITING',
          ...(ticketId ? { id: ticketId } : {}),
          OR: [{ professionalKey }, { professionalKey: null }],
        },
        orderBy: { orderAt: 'asc' },
      });
      if (!pick) throw new QueueError(404, ticketId ? 'Essa senha não pode ser chamada por este profissional.' : 'Ninguém na fila para este profissional.', 'EMPTY');
      return tx.agendaQueueTicket.update({ where: { id: pick.id }, data: { status: 'CALLED', assignedProfessionalKey: professionalKey, calledAt: new Date() } });
    },
    { companyId, isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxAttempts: 3 }
  );
  void notifyCalled(companyId, called, String(pro.name || 'o profissional'));
  return called;
}
export async function startService(companyId: string, ticketId: string) {
  const t = await prisma.agendaQueueTicket.findFirst({ where: { id: ticketId, companyId } });
  if (!t) throw new QueueError(404, 'Senha não encontrada.');
  if (t.status !== 'CALLED') throw new QueueError(409, 'Chame o cliente antes de iniciar.');
  return prisma.agendaQueueTicket.update({ where: { id: t.id }, data: { status: 'IN_SERVICE', startedAt: new Date() } });
}
/** Encerra o atendimento e lança no financeiro (reserva concluída + atendimento fechado). */
export async function finishService(companyId: string, ticketId: string) {
  const t = await prisma.agendaQueueTicket.findFirst({ where: { id: ticketId, companyId } });
  if (!t) throw new QueueError(404, 'Senha não encontrada.');
  if (t.status !== 'IN_SERVICE' && t.status !== 'CALLED') throw new QueueError(409, 'Este atendimento não está em andamento.');
  const ctx = await loadCtx(companyId);
  const service: any = ctx.services.get(t.serviceKey);
  const now = new Date();
  const startedAt = t.startedAt || t.calledAt || now;
  const price = Math.max(0, Number(service?.price) || 0);
  const phone = String(t.phone || '').replace(/\D/g, '') || '00000000';

  return prisma.$transaction(async (tx) => {
    const booking = await tx.agendaTotemBooking.create({
      data: {
        companyId, phone, serviceKey: t.serviceKey, professionalKey: t.assignedProfessionalKey, startsAt: startedAt,
        status: 'COMPLETED', customerName: t.customerName, metadata: { origin: 'walkin', ticketId: t.id, senha: t.number },
      },
      select: { id: true },
    });
    await tx.agendaAttendance.create({
      data: {
        companyId, bookingId: booking.id, status: 'closed', phone, customerName: t.customerName,
        scheduledAt: startedAt, startedAt, endedAt: now, professionalKey: t.assignedProfessionalKey, total: price,
        metadata: { origin: 'walkin', ticketId: t.id },
        services: { create: [{ companyId, serviceKey: t.serviceKey, name: String(service?.name || t.serviceKey), unitPrice: price, quantity: 1, lineType: 'base' }] },
      },
    });
    return tx.agendaQueueTicket.update({ where: { id: t.id }, data: { status: 'DONE', finishedAt: now, bookingId: booking.id } });
  });
}
export async function markNoShow(companyId: string, ticketId: string) {
  const t = await prisma.agendaQueueTicket.findFirst({ where: { id: ticketId, companyId } });
  if (!t) throw new QueueError(404, 'Senha não encontrada.');
  if (t.status !== 'CALLED' && t.status !== 'WAITING') throw new QueueError(409, 'Esta senha não pode ser marcada como ausente.');
  return prisma.agendaQueueTicket.update({ where: { id: t.id }, data: { status: 'NO_SHOW', finishedAt: new Date() } });
}
