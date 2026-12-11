import { apiCall } from '@/utils/api';
import { PublicAgendaBooking, PublicAgendaBookingPayment, PublicAgendaBusyInterval, PublicAgendaCachedEnvelope, PublicAgendaCustomer, PublicAgendaCustomerProfile, PublicAgendaWaitlistEntry } from './publicAgenda.types';

export const publicAgendaMemoryCache = new Map<string, PublicAgendaCachedEnvelope<any>>();
export const publicAgendaInFlight = new Map<string, Promise<any>>();
export const TTL_1_HOUR = 60 * 60 * 1000;
export const TTL_1_DAY = 24 * 60 * 60 * 1000;
export const TTL_7_DAYS = 7 * 24 * 60 * 60 * 1000;
export function safeReadLocalStorage(key: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeWriteLocalStorage(key: string, value: string) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, value);
  } catch {
    // ignore quota / privacy mode
  }
}
export function nowMs() {
  return Date.now();
}
export function normalizeEndpoint(endpoint: string) {
  return endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
}
export async function createPublicAgendaBooking(params: {
  companyId: string;
  phone: string;
  serviceKey?: string | null;
  professionalKey?: string | null;
  unit?: string | null;
  customerName?: string | null;
  attendeeProfileId?: string | null;
  startsAt: string;
  notes?: string | null;
  payment?: {
    mode?: 'deposit' | 'full';
    method?: 'pix' | 'card';
    payerEmail?: string;
    cardToken?: string;
  } | null;
  token?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; bookingId?: string; bookingStatus?: string; payment?: PublicAgendaBookingPayment; notifications?: any }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings`,
      method: 'POST',
      data: {
        phone: params.phone,
        serviceKey: params.serviceKey || null,
        professionalKey: params.professionalKey || null,
        unit: params.unit || null,
        customerName: params.customerName || null,
        attendeeProfileId: params.attendeeProfileId || null,
        startsAt: params.startsAt,
        notes: params.notes || null,
        payment: params.payment || null,
      },
      headers: params.token ? { Authorization: `Bearer ${params.token}` } : undefined,
      retry: true,
    }
  );
}
export async function createPublicAgendaBookingsBatch(params: {
  companyId: string;
  phone: string;
  customerName?: string | null;
  notes?: string | null;
  unit?: string | null;
  items: Array<{
    startsAt: string;
    serviceKey?: string | null;
    professionalKey?: string | null;
    attendeeProfileId?: string | null;
    notes?: string | null;
    unit?: string | null;
  }>;
  token?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; bookingIds?: string[]; bookingStatus?: string; notifications?: any }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/batch`,
      method: 'POST',
      data: {
        phone: params.phone,
        customerName: params.customerName || null,
        notes: params.notes || null,
        unit: params.unit || null,
        items: (params.items || []).map((it) => ({
          startsAt: it.startsAt,
          serviceKey: it.serviceKey || null,
          professionalKey: it.professionalKey || null,
          attendeeProfileId: it.attendeeProfileId || null,
          notes: it.notes || null,
          unit: it.unit || null,
        })),
      },
      headers: params.token ? { Authorization: `Bearer ${params.token}` } : undefined,
      retry: true,
    }
  );
}
export async function getPublicAgendaBookingPaymentStatus(params: {
  companyId: string;
  bookingId: string;
  token: string;
}) {
  const cid = String(params.companyId || '').trim();
  const bid = String(params.bookingId || '').trim();
  return apiCall<{ success: boolean; bookingStatus?: string; confirmedNow?: boolean; payment?: PublicAgendaBookingPayment; notifications?: any }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/${encodeURIComponent(bid)}/payment/status`,
      method: 'GET',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function getPublicAgendaBusy(params: {
  companyId: string;
  date: string; // YYYY-MM-DD
  professionalKey?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  const date = String(params.date || '').trim();
  const professionalKey = params.professionalKey != null ? String(params.professionalKey).trim() : '';

  return apiCall<{ success: boolean; date: string; professionalKey: string | null; busy: PublicAgendaBusyInterval[] }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/busy`,
      method: 'GET',
      params: {
        date,
        ...(professionalKey ? { professionalKey } : null),
      } as any,
      retry: true,
    }
  );
}
export async function getPublicAgendaCustomerProfiles(params: { companyId: string; token: string }) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; profiles?: PublicAgendaCustomerProfile[] }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/customers/profiles`,
      method: 'GET',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function createPublicAgendaCustomerProfile(params: {
  companyId: string;
  token: string;
  name: string;
  birthDate?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; profile?: PublicAgendaCustomerProfile }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/customers/profiles`,
      method: 'POST',
      data: {
        name: params.name,
        birthDate: params.birthDate || null,
      },
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function registerPublicAgendaCustomer(params: {
  companyId: string;
  name: string;
  phone: string;
  email: string;
  password: string;
  birthDate?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; token?: string; customer?: PublicAgendaCustomer }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/customers/register`,
      method: 'POST',
      data: {
        name: params.name,
        phone: params.phone,
        email: params.email,
        password: params.password,
        birthDate: params.birthDate || null,
      },
      retry: true,
    }
  );
}
export async function loginPublicAgendaCustomer(params: {
  companyId: string;
  identifier: string;
  password: string;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; token?: string; customer?: PublicAgendaCustomer }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/customers/login`,
      method: 'POST',
      data: {
        identifier: params.identifier,
        password: params.password,
      },
      retry: true,
    }
  );
}
export async function getPublicAgendaCustomerMe(params: { companyId: string; token: string }) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; customer?: PublicAgendaCustomer }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/customers/me`,
      method: 'GET',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function createPublicAgendaWaitlistEntry(params: {
  companyId: string;
  token: string;
  date: string; // YYYY-MM-DD
  serviceKey: string;
  professionalKey?: string | null;
  windowStart: string; // HH:MM
  windowEnd: string; // HH:MM
  notes?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; entry?: PublicAgendaWaitlistEntry }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/waitlist`,
      method: 'POST',
      data: {
        date: params.date,
        serviceKey: params.serviceKey,
        professionalKey: params.professionalKey ?? null,
        windowStart: params.windowStart,
        windowEnd: params.windowEnd,
        notes: params.notes ?? null,
      },
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function getPublicAgendaWaitlistMe(params: { companyId: string; token: string }) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean; entries?: PublicAgendaWaitlistEntry[] }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/waitlist/me`,
      method: 'GET',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function cancelPublicAgendaWaitlistEntry(params: { companyId: string; token: string; id: string }) {
  const cid = String(params.companyId || '').trim();
  const id = String(params.id || '').trim();
  return apiCall<{ success: boolean }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/waitlist/${encodeURIComponent(id)}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function getPublicAgendaBookingsMe(params: {
  companyId: string;
  token: string;
  scope?: 'upcoming' | 'past' | 'all';
}) {
  const cid = String(params.companyId || '').trim();
  const scope = params.scope || 'upcoming';
  return apiCall<{ success: boolean; bookings?: PublicAgendaBooking[] }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/me`,
      method: 'GET',
      params: { scope },
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}

/** Pedido de orçamento pelo site (ideia, fotos, tamanho, local e WhatsApp). */
export async function createPublicQuoteRequest(companyId: string, form: FormData) {
  return apiCall<{ success: boolean; quoteId: string; references: number }>({
    endpoint: `/public/agenda/${encodeURIComponent(String(companyId || '').trim())}/quote-requests`,
    method: 'POST',
    data: form,
    isFormData: true,
    timeout: 60000,
  });
}
