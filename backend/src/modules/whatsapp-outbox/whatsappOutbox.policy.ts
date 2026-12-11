import { isInstagramKey } from '../channels/contactKey';
import { getPartsInAppTimeZone, makeDateInAppTimeZone } from '../../config/timezone';

/** 0 operacional imediata | 1 automação operacional | 2 promocional */
export type OutboxPriority = 0 | 1 | 2;
export type OutboxProvider = 'baileys' | 'official';

export type OutboxSettings = {
  gapP0Ms: [number, number];
  gapP12Ms: [number, number];
  maxPerHour: number;
  maxPerDay: number;
  /** Minutos locais (0..1439). A janela pode atravessar a meia-noite. */
  quietStartMin: number;
  quietEndMin: number;
  clientPromoWindowDays: number;
  clientPromoMax: number;
};

export const DEFAULT_OUTBOX_SETTINGS: OutboxSettings = {
  gapP0Ms: [2000, 5000],
  gapP12Ms: [15000, 45000],
  maxPerHour: 40,
  maxPerDay: 250,
  quietStartMin: 1260,
  quietEndMin: 480,
  clientPromoWindowDays: 7,
  clientPromoMax: 1,
};

/** Valor inválido ou negativo vira o padrão; válido é limitado a [min, max] (o painel não pode desligar a proteção). */
function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(n) || n < 0) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function range(raw: unknown, fallback: [number, number], min: number, max: number): [number, number] {
  if (!Array.isArray(raw) || raw.length !== 2) return fallback;
  const a = clampInt(raw[0], NaN, min, max);
  const b = clampInt(raw[1], NaN, min, max);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return fallback;
  return a <= b ? [a, b] : [b, a];
}

export function normalizeOutboxSettings(raw: unknown): OutboxSettings {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_OUTBOX_SETTINGS;
  return {
    gapP0Ms: range(o.gapP0Ms, d.gapP0Ms, 1000, 600_000),
    gapP12Ms: range(o.gapP12Ms, d.gapP12Ms, 5000, 600_000),
    maxPerHour: clampInt(o.maxPerHour, d.maxPerHour, 1, 1000),
    maxPerDay: clampInt(o.maxPerDay, d.maxPerDay, 1, 10_000),
    quietStartMin: clampInt(o.quietStartMin, d.quietStartMin, 0, 1439),
    quietEndMin: clampInt(o.quietEndMin, d.quietEndMin, 0, 1439),
    clientPromoWindowDays: clampInt(o.clientPromoWindowDays, d.clientPromoWindowDays, 0, 365),
    clientPromoMax: clampInt(o.clientPromoMax, d.clientPromoMax, 1, 50),
  };
}

// Normalização própria (base: normalizePhoneForWhatsapp) para manter o módulo puro; mais estrita: trata 9º dígito e tronco 0.
export function normalizeOutboxPhone(raw: unknown): string | null {
  // Contato do Instagram não tem WhatsApp: nunca vira dígitos de telefone.
  if (isInstagramKey(raw)) return null;
  let digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return null;
  // Prefixo de tronco (0DD...): remove o 0.
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) digits = digits.slice(1);
  if (!(digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) && (digits.length === 10 || digits.length === 11)) {
    digits = `55${digits}`;
  }
  // Celular brasileiro sem o 9º dígito (JID antigo do WhatsApp): 55 + DDD + 8 dígitos começando com 6-9.
  if (digits.length === 12 && digits.startsWith('55') && /[6-9]/.test(digits[4])) digits = `${digits.slice(0, 4)}9${digits.slice(4)}`;
  return digits;
}

export function computeGapMs(priority: OutboxPriority, provider: OutboxProvider, s: OutboxSettings, rand: () => number): number {
  if (provider === 'official') return 0;
  const [min, max] = priority === 0 ? s.gapP0Ms : s.gapP12Ms;
  return min + Math.round(rand() * (max - min));
}

export function quietHoursEnd(now: Date, s: OutboxSettings): Date | null {
  const { quietStartMin: start, quietEndMin: end } = s;
  if (start === end) return null;
  const p = getPartsInAppTimeZone(now);
  const m = p.hour * 60 + p.minute;
  const inside = start > end ? m >= start || m < end : m >= start && m < end;
  if (!inside) return null;
  const endToday = makeDateInAppTimeZone({ year: p.year, month: p.month, day: p.day, hour: Math.floor(end / 60), minute: end % 60 });
  // Janela que atravessa a meia-noite e estamos antes dela: o fim é amanhã.
  return start > end && m >= start ? new Date(endToday.getTime() + 24 * 60 * 60 * 1000) : endToday;
}

export const PROMO_CAP_SHARE = 0.7;

export function allowedPriorities(input: {
  now: Date;
  provider: OutboxProvider;
  s: OutboxSettings;
  sentLastHour: number;
  sentToday: number;
}): OutboxPriority[] {
  const { now, provider, s, sentLastHour, sentToday } = input;
  if (provider === 'baileys') {
    if (sentLastHour >= s.maxPerHour || sentToday >= s.maxPerDay) return [0];
    // Promoções usam só parte do limite: uma campanha não pode tirar o espaço de lembretes e ofertas.
    const promoHour = Math.max(1, Math.floor(s.maxPerHour * PROMO_CAP_SHARE));
    const promoDay = Math.max(1, Math.floor(s.maxPerDay * PROMO_CAP_SHARE));
    if (sentLastHour >= promoHour || sentToday >= promoDay) return [0, 1];
  }
  return quietHoursEnd(now, s) ? [0, 1] : [0, 1, 2];
}

// outbox_timeout: o envio pode ter saído; repetir arriscaria duplicar.
const PERMANENT_REASONS = new Set(['number_not_on_whatsapp', 'refuse_send_to_self', 'empty_message', 'missing_params', 'outbox_timeout']);
export const MAX_OUTBOX_ATTEMPTS = 3;

export function decideAfterSend(input: { sent: boolean; reason?: string; attempts: number }): {
  status: 'SENT' | 'FAILED' | 'PENDING';
  retryInMs?: number;
  keepAttempt: boolean;
} {
  if (input.sent) return { status: 'SENT', keepAttempt: true };
  if (input.reason === 'whatsapp_disconnected') return { status: 'PENDING', keepAttempt: false };
  if (PERMANENT_REASONS.has(String(input.reason || ''))) return { status: 'FAILED', keepAttempt: true };
  if (input.attempts >= MAX_OUTBOX_ATTEMPTS) return { status: 'FAILED', keepAttempt: true };
  return { status: 'PENDING', retryInMs: 60_000 * 2 ** (input.attempts - 1), keepAttempt: true };
}

/** Nenhuma mensagem fica mais de 3 dias na fila: evita enxurrada de mensagens velhas quando uma barbearia conecta depois de muito tempo. */
export const MAX_OUTBOX_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export function outboxExpiry(now: Date, expiresAt: Date | undefined): Date {
  const cap = now.getTime() + MAX_OUTBOX_TTL_MS;
  return new Date(expiresAt ? Math.min(expiresAt.getTime(), cap) : cap);
}
