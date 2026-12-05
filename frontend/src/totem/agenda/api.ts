import { getTotemApiBaseUrl } from '@/totem/public/apiBase';
import { safeJson } from '@/totem/public/api';
import { totemFetch } from '@/totem/public/authFetch';

const API_URL = getTotemApiBaseUrl();

export type PublicAgendaProfessional = {
  id: string;
  name: string;
  photoUrl: string | null;
  specialty: string | null;
  services?: string[];
};

export type PublicAgendaService = {
  id: string;
  name: string;
  imageUrl?: string | null;
  category: string | null;
  durationMinutes: number;
  price: number;
  enabledProfessionalIds?: string[];
  deposit?: { enabled: boolean; type?: 'percent' | 'fixed'; value?: number };
  channels?: { site?: boolean; totem?: boolean; ai?: boolean };
};

export async function listPublicAgendaServices(companyId: string) {
  const cid = String(companyId || '').trim();
  if (!cid) throw new Error('CompanyId inválido');

  const res = await fetch(`${API_URL}/api/public/agenda/${encodeURIComponent(cid)}/services`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.message || `Falha (${res.status})`);
  }

  return (await res.json()) as {
    success: boolean;
    companyId: string;
    services: PublicAgendaService[];
    updatedAt?: string | null;
  };
}

export async function listPublicAgendaProfessionals(companyId: string) {
  const cid = String(companyId || '').trim();
  if (!cid) throw new Error('CompanyId inválido');

  const res = await fetch(`${API_URL}/api/public/agenda/${encodeURIComponent(cid)}/professionals`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.message || `Falha (${res.status})`);
  }

  return (await res.json()) as {
    success: boolean;
    companyId: string;
    professionals: PublicAgendaProfessional[];
    updatedAt?: string | null;
  };
}

async function postAuthed<T>(slug: string, path: string, body: any): Promise<T> {
  const res = await totemFetch(slug, `${API_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body ?? {}),
  });

  if (!res.ok) {
    const err = await safeJson(res);
    throw new Error(err?.message || `Falha (${res.status})`);
  }

  return (await res.json()) as T;
}

export type AgendaCheckInResponse = {
  success: boolean;
  checkInId: string;
  ticket?: {
    id: string;
    display?: string;
  };
};

export async function createAgendaCheckIn(params: {
  slug: string;
  phone: string;
  serviceKey?: string;
  professionalKey?: string;
  customerName?: string;
  bookingId?: string;
}) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaCheckInResponse>(slug, `/api/public/totems/${encodeURIComponent(slug)}/agenda/checkins`, {
    phone: params.phone,
    serviceKey: params.serviceKey,
    professionalKey: params.professionalKey,
    customerName: params.customerName,
    bookingId: params.bookingId,
  });
}

export type AgendaTodayBookingLookupResponse =
  | { success: true; found: false }
  | {
      success: true;
      found: true;
      booking: {
        id: string;
        phone: string;
        customerName: string | null;
        startsAt: string;
        serviceKey: string | null;
        serviceName: string | null;
        professionalKey: string | null;
        professionalName?: string | null;
        answers?: Array<{
          questionId: string;
          type: 'nps_0_10' | 'text';
          prompt: string;
          valueNumber?: number | null;
          valueText?: string | null;
        }>;
        totalToday: number;
      };
    };

export async function lookupAgendaBookingForToday(params: { slug: string; phone: string }) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaTodayBookingLookupResponse>(
    slug,
    `/api/public/totems/${encodeURIComponent(slug)}/agenda/checkins/lookup`,
    { phone: params.phone }
  );
}

export type AgendaBookingResponse = {
  success: boolean;
  bookingId: string;
};

export type AgendaClientLookupResponse =
  | { success: true; found: false; updatedAt?: string | null }
  | {
      success: true;
      found: true;
      updatedAt?: string | null;
      client: {
        phone: string;
        name: string | null;
        lastServiceKey: string | null;
        lastProfessionalKey: string | null;
      };
    };

export async function lookupAgendaClient(params: { slug: string; phone: string }) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaClientLookupResponse>(
    slug,
    `/api/public/totems/${encodeURIComponent(slug)}/agenda/clients/lookup`,
    { phone: params.phone }
  );
}

export async function createAgendaBooking(params: {
  slug: string;
  phone: string;
  serviceKey?: string;
  professionalKey?: string;
  startsAt: string;
  customerName?: string;
  notes?: string;
}) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaBookingResponse>(slug, `/api/public/totems/${encodeURIComponent(slug)}/agenda/bookings`, {
    phone: params.phone,
    serviceKey: params.serviceKey,
    professionalKey: params.professionalKey,
    startsAt: params.startsAt,
    customerName: params.customerName,
    notes: params.notes,
  });
}

export type AgendaReviewResponse = {
  success: boolean;
  reviewId: string;
  googleReviewUrl?: string | null;
};

export type AgendaTodayAttendanceReviewLookupResponse =
  | { success: true; found: false }
  | {
      success: true;
      found: true;
      attendance: {
        id: string;
        bookingId: string;
        phone: string;
        customerName: string | null;
        scheduledAt: string | null;
        startedAt: string;
        endedAt: string | null;
        professionalKey: string | null;
        professionalName: string | null;
        services: Array<{ serviceKey: string; name: string }>;
        totalToday: number;
      };
    };

export async function lookupAgendaAttendanceForReviewToday(params: { slug: string; phone: string }) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaTodayAttendanceReviewLookupResponse>(
    slug,
    `/api/public/totems/${encodeURIComponent(slug)}/agenda/reviews/lookup`,
    { phone: params.phone }
  );
}

export async function createAgendaReview(params: {
  slug: string;
  phone: string;
  rating: number;
  comment?: string;
  answers?: Array<{
    questionId: string;
    type: 'nps_0_10' | 'text';
    prompt: string;
    valueNumber?: number | null;
    valueText?: string | null;
  }>;
  attendanceId?: string;
  bookingId?: string;
  professionalKey?: string;
  serviceKey?: string;
  serviceKeys?: string[];
}) {
  const slug = String(params.slug || '').trim();
  return postAuthed<AgendaReviewResponse>(slug, `/api/public/totems/${encodeURIComponent(slug)}/agenda/reviews`, {
    phone: params.phone,
    rating: params.rating,
    comment: params.comment,
    answers: Array.isArray(params.answers) && params.answers.length ? params.answers : null,
    attendanceId: params.attendanceId,
    bookingId: params.bookingId,
    professionalKey: params.professionalKey,
    serviceKey: params.serviceKey,
    serviceKeys: params.serviceKeys,
  });
}
