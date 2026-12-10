import { type AgendaClientOrigin } from '../agenda-crm/agendaCrm';
import { Prisma } from '@prisma/client';

export type AgendaBookingOrigin = AgendaClientOrigin | 'manual_booking' | 'whatsapp_booking';
export type CreateAgendaBookingParams = {
  companyId: string;
  phone: string;
  startsAt: Date | string;
  serviceKey?: string | null;
  professionalKey?: string | null;
  customerName?: string | null;
  notes?: string | null;
  totemId?: string | null;
  metadata?: Record<string, any> | null;
  /** Duração da sessão quando não vem do serviço (orçamento). 5–720 min. */
  durationMinutesOverride?: number | null;
  origin?: AgendaBookingOrigin;
  statusOverride?: string | null;
};
export type CreateAgendaBookingResult =
  | { ok: true; bookingId: string }
  | { ok: false; conflict: true };
export type RescheduleAgendaBookingParams = {
  companyId: string;
  bookingId: string;
  startsAt: Date | string;
  professionalKey?: string | null;
  serviceKey?: string | null;
  expectedPhones?: string[];
  metadataPatch?: Record<string, any> | null;
};
export type RescheduleAgendaBookingResult =
  | {
      ok: true;
      booking: {
        id: string;
        phone: string;
        customerName: string | null;
        startsAt: string;
        serviceKey: string | null;
        professionalKey: string | null;
        notes: string | null;
        createdAt: string;
      };
    }
  | { ok: false; conflict: true }
  | { ok: false; notFound: true };
export type AgendaBlock = {
  id: string;
  startsAt: string;
  endsAt: string;
  professionalKey: string | null;
};
export type Tx = Prisma.TransactionClient;
