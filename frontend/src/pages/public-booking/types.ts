import type { PublicAgendaCustomer } from '@/services/publicAgenda';

export type BookingItem = { id: string; serviceId: string };
export type ItemSelection = { proId: string; date: string; time: string; attendeeProfileId?: string | null; };
export type SelectionState = Record<string, ItemSelection>;
export type CustomerSession = { token: string; customer: PublicAgendaCustomer; };
/** Cada seção do site aparece assim que o seu dado chega (as outras mostram skeleton). */
export type SectionsReady = { ui: boolean; services: boolean; professionals: boolean };
export type CustomerTabKey = 'agendamentos' | 'historico' | 'clube' | 'fidelidade';
