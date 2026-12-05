import { apiCall } from '@/utils/api';

export type AgendaClubMember = {
  customerId: string;
  name: string;
  cpf: string | null;
  whatsapp: string | null;
  planId: string | null;
  planTitle: string | null;
  subscribedAt: string | null;
  cancelledAt: string | null;
  active: boolean;
  mpStatus: string | null;
  paymentStatus: 'paid' | 'late' | 'inactive';
};

export async function getAgendaClubMembers(): Promise<AgendaClubMember[]> {
  const resp = await apiCall<{ success: boolean; members?: AgendaClubMember[] }>(
    { endpoint: '/agenda/club/members', method: 'GET', retry: true }
  );
  const members = (resp as any)?.members;
  return Array.isArray(members) ? (members as any) : [];
}
