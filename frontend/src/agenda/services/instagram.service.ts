import { apiCall } from '@/utils/api';

export type InstagramAccountStatus = { available: boolean; connected: boolean; username: string | null; expiresAt: string | null };

export function getInstagramAccount() {
  return apiCall<{ success: true } & InstagramAccountStatus>({ endpoint: '/agenda/instagram/account', method: 'GET', retry: true });
}

export function getInstagramConnectUrl(returnTo: string) {
  return apiCall<{ success: true; url: string }>({ endpoint: `/agenda/instagram/connect?returnTo=${encodeURIComponent(returnTo)}`, method: 'GET' });
}

export function disconnectInstagram() {
  return apiCall<{ success: true }>({ endpoint: '/agenda/instagram/account', method: 'DELETE' });
}
