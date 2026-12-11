import { apiCall } from '@/utils/api';

export type AttentionCounts = { conversations: number; quotes: number; deposits: number; toConfirm: number };

export function getAttentionCounts() {
  return apiCall<{ success: boolean } & AttentionCounts>({ endpoint: '/agenda/dashboard/attention', method: 'GET' });
}
