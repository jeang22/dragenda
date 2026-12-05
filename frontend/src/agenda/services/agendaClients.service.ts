import { companySettingGet, companySettingUpsert } from '@/domains/company/companySettingsApi';

export type AgendaClientOrigin =
  | 'totem_booking'
  | 'totem_checkin'
  | 'totem_review'
  | 'site_booking'
  | 'ai_booking'
  | 'whatsapp'
  | 'atendimento'
  | 'importacao';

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

  // Nível 2 (opcional/automático)
  email?: string | null;
  birthDate?: string | null; // ISO string (preferencial) ou YYYY-MM-DD
  gender?: 'male' | 'female' | 'other' | 'unspecified' | null;

  // Nível 3 (opcional)
  cpf?: string | null;
  address?: string | null;
  notes?: string | null;
  preferences?: string | null;
  allergies?: string | null;

  // LGPD (opcional)
  lgpd?: {
    consent: boolean;
    consentAt: string | null;
    consentOrigin: AgendaClientOrigin | null;
    marketingOptOut: boolean;
  };
};

const SETTINGS_KEY = 'agenda_clients';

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

function uniqueAliases(raw: any): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const it of raw) {
    const v = normalizeAlias(it);
    if (!v) continue;
    if (out.some((x) => x.toLowerCase() === v.toLowerCase())) continue;
    out.push(v);
  }
  return out;
}

function toIsoOrNull(raw: any): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toOrigin(raw: any): AgendaClientOrigin {
  const v = String(raw || '').trim();
  if (
    v === 'totem_booking' ||
    v === 'totem_checkin' ||
    v === 'totem_review' ||
    v === 'site_booking' ||
    v === 'ai_booking' ||
    v === 'whatsapp' ||
    v === 'atendimento' ||
    v === 'importacao'
  )
    return v;
  return 'totem_checkin';
}

function normalizeGender(raw: any): AgendaClient['gender'] {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'male' || v === 'm' || v === 'masculino') return 'male';
  if (v === 'female' || v === 'f' || v === 'feminino') return 'female';
  if (v === 'other' || v === 'outro') return 'other';
  if (v === 'unspecified' || v === 'nao_informar' || v === 'não informar' || v === 'nao informar') return 'unspecified';
  return null;
}

function normalizeCpf(raw: any): string | null {
  const digits = String(raw || '').replace(/\D+/g, '').trim();
  if (!digits) return null;
  if (digits.length !== 11) return digits; // não bloqueia (cadastro progressivo)
  return digits;
}

function normalizeLgpd(raw: any): AgendaClient['lgpd'] {
  const consent = typeof raw?.consent === 'boolean' ? raw.consent : false;
  const consentAt = toIsoOrNull(raw?.consentAt);
  const consentOrigin = raw?.consentOrigin != null ? toOrigin(raw.consentOrigin) : null;
  const marketingOptOut = typeof raw?.marketingOptOut === 'boolean' ? raw.marketingOptOut : false;
  if (!consent && !consentAt && !consentOrigin && !marketingOptOut) return undefined;
  return { consent, consentAt, consentOrigin, marketingOptOut };
}

function normalizeClient(raw: any): AgendaClient | null {
  const phone = normalizePhone(raw?.phone);
  if (!phone) return null;

  const originFirst = toOrigin(raw?.originFirst);
  const originLast = toOrigin(raw?.originLast);

  const createdAt = toIsoOrNull(raw?.createdAt) || new Date().toISOString();
  const updatedAt = toIsoOrNull(raw?.updatedAt) || createdAt;
  const lastInteractionAt = toIsoOrNull(raw?.lastInteractionAt) || updatedAt;
  const lastVisitAt = toIsoOrNull(raw?.lastVisitAt);

  const serviceHistory: AgendaClientServiceEvent[] = Array.isArray(raw?.serviceHistory)
    ? raw.serviceHistory
        .map((e: any) => {
          const at = toIsoOrNull(e?.at);
          const origin = toOrigin(e?.origin);
          const serviceKey = e?.serviceKey != null ? String(e.serviceKey).trim() : null;
          const professionalKey = e?.professionalKey != null ? String(e.professionalKey).trim() : null;
          if (!at) return null;
          return { at, origin, serviceKey: serviceKey || null, professionalKey: professionalKey || null };
        })
        .filter(Boolean)
    : [];

  const professionalKeys = Array.isArray(raw?.professionalKeys)
    ? raw.professionalKeys.map((x: any) => String(x || '').trim()).filter(Boolean)
    : [];

  const reviews: AgendaClientReview[] = Array.isArray(raw?.reviews)
    ? raw.reviews
        .map((r: any) => {
          const at = toIsoOrNull(r?.at);
          const origin = toOrigin(r?.origin);
          const rating = Number(r?.rating);
          const comment = r?.comment != null ? String(r.comment).trim() : null;
          if (!at || !Number.isFinite(rating)) return null;
          return { at, origin, rating: Math.max(1, Math.min(5, Math.round(rating))), comment: comment || null };
        })
        .filter(Boolean)
    : [];

  const name = raw?.name != null ? String(raw.name).trim() : '';
  const aliases = uniqueAliases(raw?.aliases);
  const nameNorm = normalizeAlias(name);
  const nextAliases = nameNorm && !aliases.some((a) => a.toLowerCase() === nameNorm.toLowerCase()) ? [nameNorm, ...aliases] : aliases;

  const email = raw?.email != null ? String(raw.email).trim() : '';
  const birthDate = raw?.birthDate != null ? String(raw.birthDate).trim() : '';
  const cpf = raw?.cpf != null ? normalizeCpf(raw.cpf) : null;
  const address = raw?.address != null ? String(raw.address).trim() : '';
  const notes = raw?.notes != null ? String(raw.notes).trim() : '';
  const preferences = raw?.preferences != null ? String(raw.preferences).trim() : '';
  const allergies = raw?.allergies != null ? String(raw.allergies).trim() : '';
  const gender = normalizeGender(raw?.gender);
  const lgpd = normalizeLgpd(raw?.lgpd);

  return {
    phone,
    name: nameNorm || null,
    aliases: nextAliases.length ? nextAliases : undefined,
    originFirst,
    originLast,
    createdAt,
    updatedAt,
    lastInteractionAt,
    lastVisitAt,
    serviceHistory,
    professionalKeys,
    reviews,

    email: email || null,
    birthDate: birthDate || null,
    gender,
    cpf,
    address: address || null,
    notes: notes || null,
    preferences: preferences || null,
    allergies: allergies || null,
    lgpd,
  };
}

export async function getAgendaClients(): Promise<AgendaClient[]> {
  const resp = await companySettingGet<unknown>(SETTINGS_KEY);
  const raw = (resp as any)?.value;
  if (!Array.isArray(raw)) return [];

  const out: AgendaClient[] = [];
  for (const it of raw) {
    const c = normalizeClient(it);
    if (!c) continue;
    if (out.some((x) => x.phone === c.phone)) continue;
    out.push(c);
  }

  return out;
}

export async function saveAgendaClients(clients: AgendaClient[]) {
  const value = Array.isArray(clients) ? clients : [];
  return companySettingUpsert(SETTINGS_KEY, value as any);
}
