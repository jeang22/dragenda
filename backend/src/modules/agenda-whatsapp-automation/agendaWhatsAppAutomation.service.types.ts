

export type BookingRow = {
  id: string;
  companyId: string;
  phone: string;
  customerName: string | null;
  startsAt: Date;
  serviceKey: string | null;
  professionalKey?: string | null;
  metadata: any;
};
export type ClientServiceEvent = {
  at: string;
  serviceKey?: string | null;
};
export type ClientRow = {
  phone: string;
  name?: string | null;
  lastVisitAt?: string | null;
  serviceHistory?: ClientServiceEvent[];
};
export type InactiveDispatchLogEntry = {
  phone: string;
  days: number;
  lastVisitAt: string;
  sentAt: string;
};
