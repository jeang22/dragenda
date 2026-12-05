import { prisma } from '../../infra/prisma';

function normalizePhoneDigits(raw: unknown) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}

function buildPhoneMatchCandidates(rawDigits: string) {
  const digits = String(rawDigits || '').replace(/\D+/g, '').trim();
  if (!digits) return [];

  const brNinthDigitVariants = (local: string) => {
    const v = String(local || '').replace(/\D+/g, '').trim();
    const out = new Set<string>();
    // BR mobile variation: DDD (2) + 9 + 8 digits (11) vs DDD + 8 digits (10)
    if (v.length === 11 && v[2] === '9') out.add(v.slice(0, 2) + v.slice(3));
    if (v.length === 10) out.add(v.slice(0, 2) + '9' + v.slice(2));
    return Array.from(out);
  };

  const set = new Set<string>();
  set.add(digits);
  if (digits.startsWith('55') && digits.length > 11) set.add(digits.slice(2));
  if (!digits.startsWith('55') && (digits.length === 10 || digits.length === 11)) set.add(`55${digits}`);

  // Add BR 9th-digit variants both with and without DDI.
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  for (const v of brNinthDigitVariants(local)) {
    set.add(v);
    set.add(`55${v}`);
  }

  if (digits.length > 11) {
    set.add(digits.slice(-11));
    set.add(digits.slice(-10));
  }

  return Array.from(set).map((x) => String(x || '').trim()).filter(Boolean);
}

function isYes(text: string) {
  const t = String(text || '').trim().toLowerCase();
  return t === '1' || t === 'sim' || t === 's' || t === 'ok' || t === 'confirmo' || t === 'confirmar';
}

function isNo(text: string) {
  const t = String(text || '').trim().toLowerCase();
  return t === '2' || t === 'não' || t === 'nao' || t === 'n' || t === 'cancelar' || t === 'recusar';
}

function getWhatsappMeta(metadata: any): { root: any; whatsapp: any } {
  const root = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const whatsapp = (root as any).whatsapp && typeof (root as any).whatsapp === 'object' && !Array.isArray((root as any).whatsapp)
    ? (root as any).whatsapp
    : {};
  return { root, whatsapp };
}

type BookingRow = {
  id: string;
  companyId: string;
  phone: string;
  startsAt: Date;
  status: string;
  metadata: any;
  serviceKey: string | null;
  professionalKey: string | null;
  customerName: string | null;
};

function parseIsoDate(raw: unknown): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function getReminderReplyMaxAgeMinutes(): number {
  const raw = String(process.env.AGENDA_WHATSAPP_REMINDER_REPLY_MAX_AGE_MINUTES || '').trim();
  const n = raw ? Number(raw) : 240;
  if (!Number.isFinite(n)) return 240;
  return Math.max(5, Math.round(n));
}

export async function tryHandleBookingReminderReply(params: {
  companyId: string;
  fromPhone: string;
  text: string;
}): Promise<{
  handled: boolean;
  reply?: string;
  bookingId?: string;
  action?: 'confirmed' | 'cancelled' | 'expired' | 'needs_action';
  nextConversationState?: any;
}> {
  const companyId = String(params.companyId || '').trim();
  const phone = normalizePhoneDigits(params.fromPhone);
  const text = String(params.text || '').trim();

  if (!companyId || !phone || !text) return { handled: false };
  if (!isYes(text) && !isNo(text)) return { handled: false };

  const phoneCandidates = buildPhoneMatchCandidates(phone);
  if (!phoneCandidates.length) return { handled: false };

  const phoneSet = new Set(phoneCandidates);
  const matchesIncomingPhone = (rawPhone: unknown) => {
    const digits = normalizePhoneDigits(rawPhone);
    if (!digits) return false;
    const candidates = buildPhoneMatchCandidates(digits);
    return candidates.some((c) => phoneSet.has(c));
  };

  const now = new Date();
  const maxAgeMinutes = getReminderReplyMaxAgeMinutes();
  const maxAgeMs = maxAgeMinutes * 60_000;

  // Limit search window to keep it fast and avoid matching very old reminders.
  const windowStart = new Date(now.getTime() - 12 * 60 * 60 * 1000);
  const windowEnd = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const rows = await prisma.agendaTotemBooking.findMany({
    where: {
      companyId,
      status: { notIn: ['CANCELLED', 'CANCELED'] },
      startsAt: { gte: windowStart, lte: windowEnd },
    },
    orderBy: { startsAt: 'desc' },
    take: 50,
    select: {
      id: true,
      companyId: true,
      phone: true,
      startsAt: true,
      status: true,
      metadata: true,
      serviceKey: true,
      professionalKey: true,
      customerName: true,
    },
  });

  const candidates = (rows as BookingRow[]).filter((b) => {
    if (!matchesIncomingPhone(b.phone)) return false;

    const meta = getWhatsappMeta(b.metadata);
    const sentAt = parseIsoDate(meta.whatsapp?.reminderSentAt);
    const repliedAt = parseIsoDate(meta.whatsapp?.reminderReplyAt);
    if (!sentAt) return false;
    if (repliedAt) return false;

    // Avoid false-positives: only handle replies for reminders that explicitly asked for a reply.
    if (meta.whatsapp?.reminderExpectReply !== true) return false;

    // Only consider reminders within a bounded reply window.
    if (now.getTime() - sentAt.getTime() > maxAgeMs) return false;

    // Avoid hijacking other flows (ex: waitlist): only treat as a reminder reply
    // if the booking is not in the past.
    if (b.startsAt.getTime() < now.getTime() - 15 * 60 * 1000) return false;

    return true;
  });

  const booking = candidates
    .slice()
    .sort((a, b) => {
      const ma = getWhatsappMeta(a.metadata);
      const mb = getWhatsappMeta(b.metadata);
      const sa = parseIsoDate(ma.whatsapp?.reminderSentAt)?.getTime() || 0;
      const sb = parseIsoDate(mb.whatsapp?.reminderSentAt)?.getTime() || 0;
      return sb - sa;
    })[0] || null;
  if (!booking) return { handled: false };

  // If the booking is already in the past, ignore to avoid stealing replies intended for other flows.
  if (booking.startsAt.getTime() < now.getTime() - 15 * 60 * 1000) {
    return { handled: false };
  }

  const meta = getWhatsappMeta(booking.metadata);
  const nowIso = now.toISOString();

  if (isYes(text)) {
    try {
      await prisma.agendaTotemBooking.update({
        where: { id: booking.id },
        data: {
          metadata: {
            ...meta.root,
            whatsapp: {
              ...meta.whatsapp,
              reminderReplyAt: nowIso,
              reminderReply: 'yes',
            },
          } as any,
        },
      });
    } catch {
      // ignore
    }

    return {
      handled: true,
      bookingId: booking.id,
      action: 'confirmed',
      reply: 'Perfeito! Obrigado por confirmar. Te esperamos no horário. ✅',
    };
  }

  // NO: ask what to do next (cancel or reschedule).
  try {
    await prisma.agendaTotemBooking.update({
      where: { id: booking.id },
      data: {
        metadata: {
          ...meta.root,
          whatsapp: {
            ...meta.whatsapp,
            reminderReplyAt: nowIso,
            reminderReply: 'no',
            reminderActionPendingAt: nowIso,
            reminderActionPending: true,
          },
        } as any,
      },
    });
  } catch {
    // ignore
  }

  return {
    handled: true,
    bookingId: booking.id,
    action: 'needs_action',
    reply: 'Entendi. Você quer CANCELAR ou REAGENDAR esse agendamento? (responda com uma palavra)',
    nextConversationState: {
      step: 'collecting',
      data: {
        awaitingField: 'reminder_action',
        selectedBookingId: booking.id,
      },
      lastUpdatedAt: nowIso,
    },
  };
}
