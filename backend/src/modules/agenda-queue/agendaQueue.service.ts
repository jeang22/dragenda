
import { prisma } from '../../infra/prisma';

export { simulateQueue } from './agendaQueue.sim';
export type { SimBarber, SimTicket, SimResult } from './agendaQueue.sim';
import { simulateQueue } from './agendaQueue.sim';
import type { SimBarber } from './agendaQueue.sim';
import { BoardOptions } from './agendaQueue.service.types';
import { ACTIVE, CALL_GRACE_MIN, MAX_SKIPS, housekeeping, loadCtx, nextOverlapping, todayKey } from './agendaQueue.service.joinQueue';
import { durationOf } from './agendaQueue.service.durationOf';
import { minutesBetween } from './agendaQueue.service.shared';
export { SERVICE_MODE_KEY, CALL_GRACE_MIN, MAX_SKIPS, getServiceSettings, saveServiceSettings, QueueError, joinQueue, leaveQueue, skipTurn, callNext, startService, finishService, markNoShow } from './agendaQueue.service.joinQueue';
export { DEFAULT_DURATION_MIN } from './agendaQueue.service.durationOf';
export type { ServiceMode, ServiceSettings, BoardOptions } from './agendaQueue.service.types';

export async function buildBoard(companyId: string, opts: BoardOptions) {
  const dateKey = todayKey();
  await housekeeping(companyId, dateKey);
  const now = new Date();
  const ctx = await loadCtx(companyId);

  const tickets = await prisma.agendaQueueTicket.findMany({
    where: { companyId, dateKey, status: { in: [...ACTIVE] } },
    orderBy: { orderAt: 'asc' },
  });

  const openFlags = await Promise.all(ctx.pros.map((p) => opts.isOpen(String(p.id)).catch(() => true)));
  const proState = ctx.pros.map((p, i) => {
    const key = String(p.id);
    const current = tickets.find((t) => t.assignedProfessionalKey === key && (t.status === 'CALLED' || t.status === 'IN_SERVICE')) || null;
    const paused = ctx.settings.pausedProfessionalKeys.includes(key);
    const open = openFlags[i];
    const state: 'free' | 'busy' | 'paused' | 'closed' = paused ? 'paused' : !open ? 'closed' : current ? 'busy' : 'free';
    return { p, key, current, state };
  });

  const barbers: SimBarber[] = proState
    .filter((x) => x.state === 'free' || x.state === 'busy')
    .map((x) => {
      let freeAtMin = 0;
      if (x.current) {
        const dur = durationOf(ctx, x.current.serviceKey);
        freeAtMin = x.current.status === 'IN_SERVICE'
          ? Math.max(2, dur - minutesBetween(x.current.startedAt || x.current.calledAt || now, now))
          : dur + 2; // chamado, ainda não começou
      }
      return { key: x.key, freeAtMin };
    });

  const waiting = tickets.filter((t) => t.status === 'WAITING');
  const sim = simulateQueue(barbers, waiting.map((t) => ({ id: t.id, professionalKey: t.professionalKey, durationMin: durationOf(ctx, t.serviceKey) })));

  // Previsão para quem ainda vai entrar, por opção (cada profissional e "geral").
  const probeDur = durationOf(ctx, opts.serviceKey);
  const probe = (professionalKey: string | null) => {
    const all = [...waiting.map((t) => ({ id: t.id, professionalKey: t.professionalKey, durationMin: durationOf(ctx, t.serviceKey) })), { id: '__new__', professionalKey, durationMin: probeDur }];
    return simulateQueue(barbers, all).get('__new__') || null;
  };

  const perPro = proState.map((x) => {
    const mine = waiting.filter((t) => t.professionalKey === x.key);
    const est = x.state === 'free' || x.state === 'busy' ? probe(x.key) : null;
    return {
      key: x.key,
      name: String(x.p.name || ''),
      photoUrl: x.p.photoUrl || null,
      specialty: x.p.specialty || null,
      state: x.state,
      current: x.current ? { number: x.current.number, status: x.current.status } : null,
      waiting: mine.length,
      waitMin: est ? Math.round(est.waitMin) : null,
    };
  });
  const generalEst = barbers.length ? probe(null) : null;

  const serviceName = (k: string) => String(ctx.services.get(k)?.name || k);
  const proName = (k: string | null) => (k ? String(ctx.pros.find((p) => String(p.id) === k)?.name || k) : null);

  const items = tickets.map((t) => {
    const e = sim.get(t.id);
    return {
      id: t.id,
      number: t.number,
      status: t.status,
      customerId: t.customerId,
      customerName: t.customerName,
      phone: t.phone,
      serviceKey: t.serviceKey,
      serviceName: serviceName(t.serviceKey),
      durationMin: durationOf(ctx, t.serviceKey),
      price: Number(ctx.services.get(t.serviceKey)?.price) || 0,
      professionalKey: t.professionalKey,
      professionalName: proName(t.professionalKey),
      assignedProfessionalKey: t.assignedProfessionalKey,
      assignedProfessionalName: proName(t.assignedProfessionalKey),
      origin: t.origin,
      skipCount: t.skipCount,
      createdAt: t.createdAt.toISOString(),
      calledAt: t.calledAt?.toISOString() || null,
      startedAt: t.startedAt?.toISOString() || null,
      waitedMin: Math.round(minutesBetween(t.createdAt, now)),
      est: e && t.status === 'WAITING'
        ? { professionalKey: e.professionalKey, professionalName: proName(e.professionalKey), waitMin: Math.round(e.waitMin), position: e.ahead + 1 }
        : null,
      graceLeftMin: t.status === 'CALLED' && t.calledAt ? Math.max(0, Math.ceil(CALL_GRACE_MIN - minutesBetween(t.calledAt, now))) : null,
      // há alguém depois de mim que concorre pelo mesmo profissional? (define se "pular a vez" faz sentido)
      canSkip: t.status === 'WAITING' && t.skipCount < MAX_SKIPS && !!nextOverlapping(waiting, t),
      skipsLeft: Math.max(0, MAX_SKIPS - t.skipCount),
    };
  });

  return {
    ok: true,
    dateKey,
    mode: ctx.settings.mode,
    open: barbers.length > 0,
    professionals: perPro,
    general: { waiting: waiting.filter((t) => !t.professionalKey).length, waitMin: generalEst ? Math.round(generalEst.waitMin) : null },
    totalWaiting: waiting.length,
    items,
  };
}

export type BoardItem = Awaited<ReturnType<typeof buildBoard>>['items'][number];

/** Visão do cliente: a própria senha ativa, com posição e previsão. */
export async function myTicket(companyId: string, customerId: string, opts: BoardOptions) {
  const board = await buildBoard(companyId, opts);
  const mine = board.items.find((i) => i.customerId === customerId) || null;
  if (!mine) {
    // Chamado e expirado/encerrado há pouco: avisa para o cliente não ficar sem entender
    const recent = await prisma.agendaQueueTicket.findFirst({
      where: { companyId, customerId, dateKey: board.dateKey, status: { in: ['NO_SHOW', 'DONE'] }, finishedAt: { gt: new Date(Date.now() - 30 * 60000) } },
      orderBy: { finishedAt: 'desc' },
      select: { number: true, status: true },
    });
    return { board, ticket: null, recent };
  }
  const { customerName: _n, phone: _p, customerId: _c, ...safe } = mine as any;
  return { board, ticket: safe, recent: null };
}
