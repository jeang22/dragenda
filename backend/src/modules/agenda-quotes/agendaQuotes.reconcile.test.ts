import { describe, expect, it } from 'vitest';
import { reconcilePatch } from './agendaQuotes.service';

const now = new Date('2026-12-10T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const q = (status: string, extra: Record<string, unknown> = {}) => ({ status, bookingIds: ['b1'], updatedAt: daysAgo(0), ...extra }) as any;

describe('orçamento acompanha o agendamento real', () => {
  it('vaga do sinal cancelada por fora (agenda, bot, site) volta o orçamento para aceito', () => {
    expect(reconcilePatch(q('aguardando_sinal'), { b1: 'CANCELLED' }, now)).toMatchObject({ status: 'aceito', depositStatus: 'liberado' });
  });

  it('vaga do sinal confirmada por fora vira agendado com sinal pago', () => {
    expect(reconcilePatch(q('aguardando_sinal'), { b1: 'CONFIRMED' }, now)).toMatchObject({ status: 'agendado', depositStatus: 'pago' });
  });

  it('agendado com todas as sessões canceladas volta para aceito (dono pode reenviar)', () => {
    expect(reconcilePatch(q('agendado', { bookingIds: ['b1', 'b2'] }), { b1: 'CANCELLED', b2: 'CANCELED' }, now)).toMatchObject({ status: 'aceito' });
    expect(reconcilePatch(q('agendado', { bookingIds: ['b1', 'b2'] }), { b1: 'CANCELLED', b2: 'CONFIRMED' }, now)).toBeNull();
  });

  it('triagem ou aceite abandonados há mais de 14 dias são cancelados', () => {
    expect(reconcilePatch(q('coletando', { bookingIds: [], updatedAt: daysAgo(15) }), {}, now)).toMatchObject({ status: 'cancelado' });
    expect(reconcilePatch(q('aceito', { bookingIds: [], updatedAt: daysAgo(15) }), {}, now)).toMatchObject({ status: 'cancelado' });
    expect(reconcilePatch(q('coletando', { bookingIds: [], updatedAt: daysAgo(3) }), {}, now)).toBeNull();
    expect(reconcilePatch(q('aguardando_orcamento', { bookingIds: [], updatedAt: daysAgo(30) }), {}, now)).toBeNull();
  });

  it('sinal pendente e tudo em ordem: nada muda', () => {
    expect(reconcilePatch(q('aguardando_sinal'), { b1: 'AWAITING_DEPOSIT' }, now)).toBeNull();
  });
});
