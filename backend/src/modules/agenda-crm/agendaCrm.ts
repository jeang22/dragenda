import { Prisma } from '@prisma/client';

const CLIENTS_KEY = 'agenda_clients';

export type AgendaClientOrigin = 'totem_booking' | 'totem_checkin' | 'totem_review' | 'site_booking' | 'ai_booking';

export type AgendaClientServiceEvent = {
  at: string;
  origin: AgendaClientOrigin;
  serviceKey?: string | null;
  professionalKey?: string | null;
};

export type AgendaClientReview = {
  at: string;
  origin: AgendaClientOrigin;
  rating: number;
  comment?: string | null;
};

export type AgendaClient = {
  phone: string;
  name: string | null;

  // nomes alternativos (ex: dependentes atendidos pelo mesmo telefone)
  aliases?: string[];

  originFirst: AgendaClientOrigin;
  originLast: AgendaClientOrigin;

  createdAt: string;
  updatedAt: string;

  lastInteractionAt: string;
  lastVisitAt: string | null;

  serviceHistory: AgendaClientServiceEvent[];
  professionalKeys: string[];
  reviews: AgendaClientReview[];
};

function normalizePhone(raw: any) {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (digits.startsWith('55') && digits.length > 11) {
    const stripped = digits.slice(2);
    if (stripped.length === 10 || stripped.length === 11) return stripped;
  }
  return digits;
}

function normalizeAlias(raw: any): string {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

function uniqueAliases(list: unknown): string[] {
  const out: string[] = [];
  if (!Array.isArray(list)) return out;
  for (const it of list) {
    const v = normalizeAlias(it);
    if (!v) continue;
    if (out.some((x) => x.toLowerCase() === v.toLowerCase())) continue;
    out.push(v);
  }
  return out;
}

function normalizeClient(raw: any): AgendaClient | null {
  const phone = normalizePhone(raw?.phone);
  if (!phone) return null;

  const name = raw?.name != null ? String(raw.name).trim() : '';
  const originFirst = String(raw?.originFirst || '').trim() as AgendaClientOrigin;
  const originLast = String(raw?.originLast || '').trim() as AgendaClientOrigin;

  const createdAt = String(raw?.createdAt || '').trim();
  const updatedAt = String(raw?.updatedAt || '').trim();
  const lastInteractionAt = String(raw?.lastInteractionAt || '').trim();
  const lastVisitAtRaw = String(raw?.lastVisitAt || '').trim();

  const professionalKeys = Array.isArray(raw?.professionalKeys)
    ? raw.professionalKeys.map((x: any) => String(x || '').trim()).filter(Boolean)
    : [];

  const serviceHistory = Array.isArray(raw?.serviceHistory)
    ? raw.serviceHistory
        .map((e: any) => {
          const at = String(e?.at || '').trim();
          const origin = String(e?.origin || '').trim() as AgendaClientOrigin;
          const serviceKey = e?.serviceKey != null ? String(e.serviceKey).trim() : null;
          const professionalKey = e?.professionalKey != null ? String(e.professionalKey).trim() : null;
          if (!at || !origin) return null;
          return { at, origin, serviceKey: serviceKey || null, professionalKey: professionalKey || null } satisfies AgendaClientServiceEvent;
        })
        .filter(Boolean)
    : [];

  const reviews = Array.isArray(raw?.reviews)
    ? raw.reviews
        .map((r: any) => {
          const at = String(r?.at || '').trim();
          const origin = String(r?.origin || '').trim() as AgendaClientOrigin;
          const rating = Number(r?.rating);
          const comment = r?.comment != null ? String(r.comment).trim() : null;
          if (!at || !origin || !Number.isFinite(rating) || rating <= 0) return null;
          return { at, origin, rating: Math.max(1, Math.min(5, Math.round(rating))), comment: comment || null } satisfies AgendaClientReview;
        })
        .filter(Boolean)
    : [];

  if (!originFirst || !originLast) return null;

  const nowIso = new Date().toISOString();
  const aliases = uniqueAliases(raw?.aliases);
  const normalizedName = name || null;
  if (normalizedName && !aliases.some((a) => a.toLowerCase() === normalizedName.toLowerCase())) {
    aliases.unshift(normalizedName);
  }

  return {
    phone,
    name: normalizedName,
    aliases: aliases.length ? aliases : undefined,
    originFirst,
    originLast,
    createdAt: createdAt || nowIso,
    updatedAt: updatedAt || nowIso,
    lastInteractionAt: lastInteractionAt || nowIso,
    lastVisitAt: lastVisitAtRaw || null,
    serviceHistory,
    professionalKeys,
    reviews,
  };
}

function normalizeClients(raw: unknown): AgendaClient[] {
  if (!Array.isArray(raw)) return [];
  const out: AgendaClient[] = [];
  for (const item of raw) {
    const c = normalizeClient(item);
    if (!c) continue;
    if (out.some((x) => x.phone === c.phone)) continue;
    out.push(c);
  }
  return out;
}

function pushBounded<T>(arr: T[], item: T, max = 50) {
  const next = [...arr, item];
  if (next.length <= max) return next;
  return next.slice(next.length - max);
}

function uniquePush(arr: string[], value: string) {
  const v = String(value || '').trim();
  if (!v) return arr;
  return arr.includes(v) ? arr : [...arr, v];
}

export async function upsertAgendaClient(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    phone: string;
    name?: string | null;
    origin: AgendaClientOrigin;
    serviceKey?: string | null;
    professionalKey?: string | null;
    visitAt?: Date | null;
    review?: { rating: number; comment?: string | null } | null;
  }
) {
  const companyId = String(params.companyId || '').trim();
  const phone = normalizePhone(params.phone);
  if (!companyId || !phone) return null;

  const nowIso = new Date().toISOString();
  const origin = params.origin;

  const row = await tx.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: CLIENTS_KEY } },
    select: { configValue: true },
  });

  const clients = normalizeClients(row?.configValue);

  const idx = clients.findIndex((c) => c.phone === phone);
  const nameCandidate = params.name != null ? String(params.name).trim() : '';
  const nameCandidateNorm = normalizeAlias(nameCandidate);

  const eventAt = (params.visitAt || new Date()).toISOString();
  const serviceKey = params.serviceKey != null ? String(params.serviceKey).trim() : '';
  const professionalKey = params.professionalKey != null ? String(params.professionalKey).trim() : '';

  const serviceEvent: AgendaClientServiceEvent | null =
    serviceKey || professionalKey
      ? { at: eventAt, origin, serviceKey: serviceKey || null, professionalKey: professionalKey || null }
      : null;

  const reviewEvent: AgendaClientReview | null =
    params.review && Number.isFinite(Number(params.review.rating))
      ? {
          at: nowIso,
          origin,
          rating: Math.max(1, Math.min(5, Math.round(Number(params.review.rating)))),
          comment: params.review.comment != null ? String(params.review.comment).trim() || null : null,
        }
      : null;

  let nextClient: AgendaClient;
  if (idx === -1) {
    const createdAt = nowIso;
    nextClient = {
      phone,
      name: nameCandidateNorm || null,
      aliases: nameCandidateNorm ? [nameCandidateNorm] : undefined,
      originFirst: origin,
      originLast: origin,
      createdAt,
      updatedAt: nowIso,
      lastInteractionAt: nowIso,
      lastVisitAt: params.visitAt ? params.visitAt.toISOString() : null,
      serviceHistory: serviceEvent ? [serviceEvent] : [],
      professionalKeys: professionalKey ? [professionalKey] : [],
      reviews: reviewEvent ? [reviewEvent] : [],
    };
    clients.unshift(nextClient);
  } else {
    const current = clients[idx];
    const currentAliases = uniqueAliases((current as any)?.aliases);
    const nextAliases = nameCandidateNorm
      ? currentAliases.some((a) => a.toLowerCase() === nameCandidateNorm.toLowerCase())
        ? currentAliases
        : [nameCandidateNorm, ...currentAliases]
      : currentAliases;

    nextClient = {
      ...current,
      name: current.name || (nameCandidateNorm || null),
      aliases: nextAliases.length ? nextAliases : undefined,
      originLast: origin,
      updatedAt: nowIso,
      lastInteractionAt: nowIso,
      lastVisitAt: params.visitAt
        ? !current.lastVisitAt || params.visitAt.toISOString() > current.lastVisitAt
          ? params.visitAt.toISOString()
          : current.lastVisitAt
        : current.lastVisitAt,
      professionalKeys: professionalKey ? uniquePush(current.professionalKeys, professionalKey) : current.professionalKeys,
      serviceHistory: serviceEvent ? pushBounded(current.serviceHistory, serviceEvent, 80) : current.serviceHistory,
      reviews: reviewEvent ? pushBounded(current.reviews, reviewEvent, 80) : current.reviews,
    };

    clients[idx] = nextClient;

    // Move para o topo (mais recente)
    clients.splice(idx, 1);
    clients.unshift(nextClient);
  }

  await tx.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: CLIENTS_KEY } },
    update: { configValue: clients as any },
    create: { companyId, settingKey: CLIENTS_KEY, configValue: clients as any },
  });

  return nextClient;
}
