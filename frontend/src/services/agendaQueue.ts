import { apiCall } from '@/utils/api';

/** Fila por ordem de chegada: chamadas do site público (cliente) e do painel (equipe). */

export type QueueState = 'free' | 'busy' | 'paused' | 'closed';

export type QueueProfessional = {
  key: string;
  name: string;
  photoUrl: string | null;
  specialty: string | null;
  state: QueueState;
  current: { number: number; status: 'CALLED' | 'IN_SERVICE' } | null;
  waiting: number;
  /** Espera prevista para quem entrar agora; null se o profissional não está atendendo */
  waitMin: number | null;
  waitingNumbers?: number[];
};

export type PublicQueue = {
  mode: 'appointments' | 'walkin';
  open: boolean;
  totalWaiting: number;
  professionals: QueueProfessional[];
  general: { waiting: number; waitMin: number | null; waitingNumbers: number[] };
};

export type QueueTicketStatus = 'WAITING' | 'CALLED' | 'IN_SERVICE' | 'DONE' | 'CANCELLED' | 'NO_SHOW';

export type QueueEstimate = { professionalKey: string; professionalName: string | null; waitMin: number; position: number };

export type MyQueueTicket = {
  id: string;
  number: number;
  status: QueueTicketStatus;
  serviceName: string;
  professionalKey: string | null;
  professionalName: string | null;
  assignedProfessionalKey: string | null;
  assignedProfessionalName: string | null;
  skipCount: number;
  skipsLeft: number;
  canSkip: boolean;
  graceLeftMin: number | null;
  est: QueueEstimate | null;
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const base = (companyId: string) => `/public/agenda/${encodeURIComponent(String(companyId || '').trim())}/queue`;

export function getPublicQueue(companyId: string, serviceKey?: string | null) {
  return apiCall<{ success: boolean } & PublicQueue>({
    endpoint: base(companyId),
    method: 'GET',
    params: serviceKey ? { serviceKey } : undefined,
  });
}

export function getMyQueueTicket(companyId: string, token: string) {
  return apiCall<{ success: boolean; ticket: MyQueueTicket | null; recent: { number: number; status: 'NO_SHOW' | 'DONE' } | null; queue: PublicQueue }>({
    endpoint: `${base(companyId)}/me`,
    method: 'GET',
    headers: auth(token),
  });
}

export function joinPublicQueue(companyId: string, token: string, data: { serviceKey: string; professionalKey: string | null }) {
  return apiCall<{ success: boolean; ticketId: string; number: number }>({
    endpoint: `${base(companyId)}/join`,
    method: 'POST',
    data,
    headers: auth(token),
  });
}

export function skipQueueTurn(companyId: string, token: string, ticketId: string) {
  return apiCall<{ success: boolean; skippedFor: number }>({
    endpoint: `${base(companyId)}/${encodeURIComponent(ticketId)}/skip`,
    method: 'POST',
    headers: auth(token),
  });
}

export function leavePublicQueue(companyId: string, token: string, ticketId: string) {
  return apiCall<{ success: boolean }>({
    endpoint: `${base(companyId)}/${encodeURIComponent(ticketId)}`,
    method: 'DELETE',
    headers: auth(token),
  });
}

// ---------- painel ----------

export type QueueItem = {
  id: string;
  number: number;
  status: QueueTicketStatus;
  customerName: string;
  phone: string | null;
  serviceKey: string;
  serviceName: string;
  durationMin: number;
  price: number;
  professionalKey: string | null;
  professionalName: string | null;
  assignedProfessionalKey: string | null;
  assignedProfessionalName: string | null;
  origin: 'site' | 'counter';
  skipCount: number;
  waitedMin: number;
  calledAt: string | null;
  startedAt: string | null;
  est: QueueEstimate | null;
  graceLeftMin: number | null;
};

export type AdminQueue = PublicQueue & {
  dateKey: string;
  items: QueueItem[];
  settings: { mode: 'appointments' | 'walkin'; pausedProfessionalKeys: string[] };
};

export const getAdminQueue = () => apiCall<AdminQueue>({ endpoint: '/agenda/queue', method: 'GET' });

export const saveQueueSettings = (data: { mode?: 'appointments' | 'walkin'; pausedProfessionalKeys?: string[] }) =>
  apiCall<{ success: boolean }>({ endpoint: '/agenda/queue/settings', method: 'PUT', data });

export const addQueueCustomer = (data: { customerName: string; phone?: string; serviceKey: string; professionalKey: string | null }) =>
  apiCall<{ success: boolean; number: number }>({ endpoint: '/agenda/queue/tickets', method: 'POST', data });

export const callQueueNext = (professionalKey: string, ticketId?: string) =>
  apiCall<{ success: boolean; number: number }>({ endpoint: '/agenda/queue/call', method: 'POST', data: { professionalKey, ticketId: ticketId || null } });

export const queueTicketAction = (ticketId: string, action: 'start' | 'finish' | 'no-show' | 'cancel') =>
  apiCall<{ success: boolean }>({ endpoint: `/agenda/queue/tickets/${encodeURIComponent(ticketId)}/${action}`, method: 'POST' });
