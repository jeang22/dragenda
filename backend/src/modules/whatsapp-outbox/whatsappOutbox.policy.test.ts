import { describe, expect, it } from 'vitest';
import {
  DEFAULT_OUTBOX_SETTINGS as D,
  allowedPriorities,
  computeGapMs,
  decideAfterSend,
  normalizeOutboxPhone,
  normalizeOutboxSettings,
  outboxExpiry,
  quietHoursEnd,
} from './whatsappOutbox.policy';

describe('normalizeOutboxSettings', () => {
  it('lixo vira padrão', () => expect(normalizeOutboxSettings('x')).toEqual(D));
  it('mínimo > máximo é trocado', () =>
    expect(normalizeOutboxSettings({ gapP12Ms: [50000, 10000] }).gapP12Ms).toEqual([10000, 50000]));
  it('negativos viram padrão', () => expect(normalizeOutboxSettings({ maxPerHour: -5 }).maxPerHour).toBe(40));
  it('valores válidos são mantidos', () =>
    expect(normalizeOutboxSettings({ maxPerDay: 100, quietStartMin: 1320 })).toMatchObject({ maxPerDay: 100, quietStartMin: 1320 }));
});

describe('normalizeOutboxPhone', () => {
  it.each(['+55 (11) 98888-7777', '11988887777', '5511988887777'])('%s', (p) =>
    expect(normalizeOutboxPhone(p)).toBe('5511988887777'));
  it('vazio', () => expect(normalizeOutboxPhone('')).toBeNull());
});

describe('computeGapMs', () => {
  it('p0 baileys no mínimo', () => expect(computeGapMs(0, 'baileys', D, () => 0)).toBe(2000));
  it('p2 baileys no topo', () => expect(computeGapMs(2, 'baileys', D, () => 1)).toBe(45000));
  it('official sem espera', () => expect(computeGapMs(2, 'official', D, () => 0.5)).toBe(0));
});

describe('quietHoursEnd (APP_TIMEZONE America/Sao_Paulo)', () => {
  it('20:59 fora', () => expect(quietHoursEnd(new Date('2026-12-08T20:59:00-03:00'), D)).toBeNull());
  it('21:00 dentro, termina 08:00 do dia seguinte', () =>
    expect(quietHoursEnd(new Date('2026-12-08T21:00:00-03:00'), D)?.toISOString()).toBe('2026-12-09T11:00:00.000Z'));
  it('02:00 dentro, termina 08:00 do mesmo dia', () =>
    expect(quietHoursEnd(new Date('2026-12-09T02:00:00-03:00'), D)?.toISOString()).toBe('2026-12-09T11:00:00.000Z'));
  it('07:59 dentro', () => expect(quietHoursEnd(new Date('2026-12-09T07:59:00-03:00'), D)).not.toBeNull());
  it('08:00 fora', () => expect(quietHoursEnd(new Date('2026-12-09T08:00:00-03:00'), D)).toBeNull());
});

describe('allowedPriorities', () => {
  const day = new Date('2026-12-08T14:00:00-03:00');
  const night = new Date('2026-12-08T22:00:00-03:00');
  it('dia, sem limite atingido', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 0 })).toEqual([0, 1, 2]));
  it('noite tira p2', () =>
    expect(allowedPriorities({ now: night, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 0 })).toEqual([0, 1]));
  it('limite/hora só deixa p0', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 40, sentToday: 40 })).toEqual([0]));
  it('limite/dia só deixa p0', () =>
    expect(allowedPriorities({ now: day, provider: 'baileys', s: D, sentLastHour: 0, sentToday: 250 })).toEqual([0]));
  it('official ignora limites mas respeita silêncio', () =>
    expect(allowedPriorities({ now: night, provider: 'official', s: D, sentLastHour: 999, sentToday: 999 })).toEqual([0, 1]));
});

describe('decideAfterSend', () => {
  it('enviado', () => expect(decideAfterSend({ sent: true, attempts: 1 }).status).toBe('SENT'));
  it('desconectado volta sem gastar tentativa', () =>
    expect(decideAfterSend({ sent: false, reason: 'whatsapp_disconnected', attempts: 1 })).toEqual({ status: 'PENDING', keepAttempt: false }));
  it.each(['number_not_on_whatsapp', 'refuse_send_to_self', 'empty_message', 'missing_params', 'outbox_timeout'])('%s é permanente', (reason) =>
    expect(decideAfterSend({ sent: false, reason, attempts: 1 }).status).toBe('FAILED'));
  it('transitório 1ª tentativa: retry 60s', () =>
    expect(decideAfterSend({ sent: false, reason: 'no_ack_timeout', attempts: 1 })).toEqual({ status: 'PENDING', retryInMs: 60000, keepAttempt: true }));
  it('transitório 2ª: 120s', () => expect(decideAfterSend({ sent: false, reason: 'boom', attempts: 2 }).retryInMs).toBe(120000));
  it('transitório 3ª: desiste', () => expect(decideAfterSend({ sent: false, reason: 'boom', attempts: 3 }).status).toBe('FAILED'));
});

describe('outboxExpiry', () => {
  const now = new Date('2026-12-08T12:00:00Z');
  it('sem prazo: no máximo 3 dias na fila', () => expect(outboxExpiry(now, undefined).toISOString()).toBe('2026-12-11T12:00:00.000Z'));
  it('prazo menor é mantido', () =>
    expect(outboxExpiry(now, new Date('2026-12-08T13:00:00Z')).toISOString()).toBe('2026-12-08T13:00:00.000Z'));
  it('prazo maior que 3 dias é cortado', () =>
    expect(outboxExpiry(now, new Date('2026-12-30T00:00:00Z')).toISOString()).toBe('2026-12-11T12:00:00.000Z'));
});

describe('revisão final', () => {
  // I3: JID brasileiro sem o 9º dígito e prefixo de tronco 0
  it.each([
    ['551188887777', '5511988887777'],
    ['1188887777', '5511988887777'],
    ['011988887777', '5511988887777'],
  ])('I3 %s vira %s', (raw, want) => expect(normalizeOutboxPhone(raw)).toBe(want));
  it('I3 fixo (começa com 2-5) não ganha 9', () => expect(normalizeOutboxPhone('551133334444')).toBe('551133334444'));

  // I4: promoções usam só 70% dos limites, sobrando espaço para lembretes e ofertas
  it('I4 p2 bloqueada a 70% do limite/hora, p1 segue', () =>
    expect(allowedPriorities({ now: new Date('2026-12-08T14:00:00-03:00'), provider: 'baileys', s: D, sentLastHour: 28, sentToday: 28 })).toEqual([0, 1]));
  it('I4 p2 bloqueada a 70% do limite/dia', () =>
    expect(allowedPriorities({ now: new Date('2026-12-08T14:00:00-03:00'), provider: 'baileys', s: D, sentLastHour: 0, sentToday: 175 })).toEqual([0, 1]));
  it('I4 abaixo de 70% tudo liberado', () =>
    expect(allowedPriorities({ now: new Date('2026-12-08T14:00:00-03:00'), provider: 'baileys', s: D, sentLastHour: 27, sentToday: 174 })).toEqual([0, 1, 2]));

  // I6: valores perigosos do painel são limitados
  it('I6 maxPerHour 0 vira 1', () => expect(normalizeOutboxSettings({ maxPerHour: 0 }).maxPerHour).toBe(1));
  it('I6 espera p1/p2 mínima 5s', () => expect(normalizeOutboxSettings({ gapP12Ms: [0, 0] }).gapP12Ms).toEqual([5000, 5000]));
  it('I6 espera máxima 10 min', () => expect(normalizeOutboxSettings({ gapP12Ms: [1e9, 1e9] }).gapP12Ms).toEqual([600000, 600000]));
  it('I6 espera p0 mínima 1s', () => expect(normalizeOutboxSettings({ gapP0Ms: [0, 0] }).gapP0Ms).toEqual([1000, 1000]));
  it('I6 janela por cliente até 365 dias', () => expect(normalizeOutboxSettings({ clientPromoWindowDays: 1e12 }).clientPromoWindowDays).toBe(365));
  it('I6 promoções por cliente no mínimo 1', () => expect(normalizeOutboxSettings({ clientPromoMax: 0 }).clientPromoMax).toBe(1));
});
