import { apiCall } from '@/utils/api';
import { PublicAgendaSubscriptionClub } from './publicAgenda.types';

export async function cancelPublicAgendaBooking(params: { companyId: string; token: string; id: string }) {
  const cid = String(params.companyId || '').trim();
  const id = String(params.id || '').trim();
  return apiCall<{ success: boolean }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/${encodeURIComponent(id)}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function reschedulePublicAgendaBooking(params: {
  companyId: string;
  token: string;
  id: string;
  startsAt: string;
  professionalKey?: string | null;
}) {
  const cid = String(params.companyId || '').trim();
  const id = String(params.id || '').trim();
  return apiCall<{ success: boolean }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/bookings/${encodeURIComponent(id)}/reschedule`,
      method: 'PUT',
      data: {
        startsAt: params.startsAt,
        professionalKey: params.professionalKey ?? null,
      },
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function getPublicAgendaClub(companyId: string) {
  const cid = String(companyId || '').trim();
  return apiCall<{ success: boolean; club?: PublicAgendaSubscriptionClub }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/club`,
      method: 'GET',
      retry: true,
    }
  );
}
export async function getPublicAgendaClubMe(params: { companyId: string; token: string }) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{
    success: boolean;
    enabled?: boolean;
    subscribed?: boolean;
    subscribedAt?: string | null;
    planId?: string | null;
    plan?: any;
    mpStatus?: string | null;
  }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/club/me`,
      method: 'GET',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function subscribePublicAgendaClub(params: {
  companyId: string;
  token: string;
  planId?: string;
  cardToken?: string;
  payerEmail?: string;
}) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/club/subscribe`,
      method: 'POST',
      data: {
        planId: params.planId,
        cardToken: params.cardToken,
        payerEmail: params.payerEmail,
      },
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
export async function unsubscribePublicAgendaClub(params: { companyId: string; token: string }) {
  const cid = String(params.companyId || '').trim();
  return apiCall<{ success: boolean }>(
    {
      endpoint: `/public/agenda/${encodeURIComponent(cid)}/club/subscribe`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${params.token}` },
      retry: true,
    }
  );
}
