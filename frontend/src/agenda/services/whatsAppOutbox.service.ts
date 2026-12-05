import { apiCall } from '@/utils/api';

export type OutboxStatus = 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'CANCELLED' | 'EXPIRED';

export type OutboxItem = {
  id: string;
  toPhone: string;
  kind: string;
  priority: number;
  status: OutboxStatus;
  lastError: string | null;
  notBefore: string;
  sentAt: string | null;
  createdAt: string;
};

export type OutboxSettings = {
  gapP0Ms: [number, number];
  gapP12Ms: [number, number];
  maxPerHour: number;
  maxPerDay: number;
  quietStartMin: number;
  quietEndMin: number;
  clientPromoWindowDays: number;
  clientPromoMax: number;
};

export async function getWhatsAppOutbox() {
  return apiCall<{ success: boolean; counts: Record<OutboxStatus, number>; items: OutboxItem[] }>({
    endpoint: '/whatsapp/outbox',
    method: 'GET',
  });
}

export async function cancelWhatsAppOutboxMessage(id: string) {
  return apiCall<{ success: boolean }>({ endpoint: `/whatsapp/outbox/${encodeURIComponent(id)}/cancel`, method: 'POST' });
}

export async function getWhatsAppOutboxSettings() {
  return apiCall<{ success: boolean; settings: OutboxSettings }>({ endpoint: '/whatsapp/outbox/settings', method: 'GET' });
}

export async function saveWhatsAppOutboxSettings(settings: OutboxSettings) {
  return apiCall<{ success: boolean; settings: OutboxSettings }>({
    endpoint: '/whatsapp/outbox/settings',
    method: 'PUT',
    data: { settings },
  });
}
