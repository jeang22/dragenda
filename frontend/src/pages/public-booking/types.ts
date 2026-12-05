import type { PublicAgendaCustomer } from '@/services/publicAgenda';

export type BookingItem = { id: string; serviceId: string };
export type ItemSelection = { proId: string; date: string; time: string; attendeeProfileId?: string | null; };
export type SelectionState = Record<string, ItemSelection>;
export type CustomerSession = { token: string; customer: PublicAgendaCustomer; };
export type CustomerTabKey = 'agendamentos' | 'historico' | 'clube' | 'fidelidade';
