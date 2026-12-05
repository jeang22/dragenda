import { apiCall } from '@/utils/api';

export type AgendaLoyaltySettings = {
  enabled: boolean;
  enabledAt: string | null;
  stampsRequired: number;
  /** Vazio = todos os serviços contam. */
  eligibleServiceKeys: string[];
  rewardServiceKey: string | null;
  allowCouponWithLoyalty: boolean;
};

export type AgendaLoyaltyCard = {
  phone: string;
  stamps: number;
  balance: number;
  available: boolean;
  remaining: number;
  stampsRequired: number;
  stampDates: string[];
};

export function getAgendaLoyaltySettings() {
  return apiCall<{ success: boolean; settings: AgendaLoyaltySettings }>({ endpoint: '/agenda/loyalty/settings', method: 'GET' });
}

export function saveAgendaLoyaltySettings(data: Omit<AgendaLoyaltySettings, 'enabledAt'>) {
  return apiCall<{ success: boolean; settings: AgendaLoyaltySettings }>({ endpoint: '/agenda/loyalty/settings', method: 'PUT', data });
}

export function getAgendaLoyaltyCard(phone: string) {
  return apiCall<{ success: boolean; enabled: boolean; rewardServiceKey?: string | null; allowCouponWithLoyalty?: boolean; card: AgendaLoyaltyCard | null }>({
    endpoint: `/agenda/loyalty/card?phone=${encodeURIComponent(phone)}`,
    method: 'GET',
  });
}
