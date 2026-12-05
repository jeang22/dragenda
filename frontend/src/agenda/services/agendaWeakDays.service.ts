import { apiCall } from '@/utils/api';

export type WeakDaySuggestion = {
  id: string;
  day: string;
  dayLabel: string;
  occupancyNow: number;
  occupancyBaseline: number;
  suggestedPercent: number;
  audienceSize: number;
};

export function getWeakDaySuggestions() {
  return apiCall<{ success: boolean; defaultMessage: string; suggestions: WeakDaySuggestion[] }>({ endpoint: '/agenda/weak-days', method: 'GET' });
}

export function approveWeakDay(id: string, data: { percent: number; message: string }) {
  return apiCall<{ success: boolean; couponCode: string; queued: number; audience: number }>({
    endpoint: `/agenda/weak-days/${encodeURIComponent(id)}/approve`,
    method: 'POST',
    data,
  });
}

export function dismissWeakDay(id: string) {
  return apiCall<{ success: boolean }>({ endpoint: `/agenda/weak-days/${encodeURIComponent(id)}/dismiss`, method: 'POST' });
}
