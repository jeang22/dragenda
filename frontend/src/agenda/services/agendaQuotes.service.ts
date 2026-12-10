import { apiCall } from '@/utils/api';
import { API_BASE_URL } from '@/utils/api.bootstrapStoredRefreshToken';
import { getAuthToken } from '@/services/authStorage';

export type QuoteStatus =
  | 'coletando' | 'aguardando_orcamento' | 'enviado' | 'negociando' | 'aceito'
  | 'aguardando_sinal' | 'agendado' | 'recusado' | 'cancelado';

export type AgendaQuote = {
  id: string;
  status: QuoteStatus;
  customerName: string | null;
  description: string | null;
  sizeCm: number | null;
  bodyPart: string | null;
  firstTattoo: boolean | null;
  notes: Array<{ text: string; at?: string }>;
  referencesCount: number;
  professionalKey: string | null;
  totalPriceCents: number | null;
  sessions: number | null;
  sessionMinutes: number | null;
  depositCents: number | null;
  messageToCustomer: string | null;
  depositMode: 'none' | 'manual' | 'auto' | null;
  depositStatus: string | null;
  depositProof: { text?: string; at?: string } | null;
  bookingIds: string[];
};

export type DepositSettings = {
  enabled: boolean;
  valueType: 'fixed' | 'percent';
  value: number;
  mode: 'manual' | 'auto';
  pixKey?: string;
};

export const QUOTE_DEPOSIT_SETTING_KEY = 'agenda_quote_deposit';

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  coletando: 'Coletando informações',
  aguardando_orcamento: 'Aguardando orçamento',
  enviado: 'Orçamento enviado',
  negociando: 'Negociando',
  aceito: 'Aceito — escolhendo horário',
  aguardando_sinal: 'Aguardando sinal',
  agendado: 'Agendado',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
};

type QuoteResp = { success: true; quote: AgendaQuote };

export function getQuoteByConversation(conversationId: string) {
  return apiCall<{ success: true; quote: AgendaQuote | null; canResend: boolean; depositSettings: DepositSettings; suggestedDepositCents: number | null }>({
    endpoint: `/agenda/quotes/by-conversation/${encodeURIComponent(conversationId)}`,
    method: 'GET',
  });
}

export function sendQuote(id: string, data: {
  professionalKey: string; totalPriceCents: number; sessions: number; sessionMinutes: number; depositCents: number; messageToCustomer?: string | null;
}) {
  return apiCall<QuoteResp>({ endpoint: `/agenda/quotes/${id}/send`, method: 'POST', data });
}

export const confirmQuoteDeposit = (id: string) => apiCall<QuoteResp>({ endpoint: `/agenda/quotes/${id}/deposit-received`, method: 'POST' });
export const releaseQuoteSlot = (id: string) => apiCall<QuoteResp>({ endpoint: `/agenda/quotes/${id}/release`, method: 'POST' });
export const createQuoteSession = (id: string, startsAt: string) =>
  apiCall<QuoteResp>({ endpoint: `/agenda/quotes/${id}/sessions`, method: 'POST', data: { startsAt } });

/** Foto de referência: rota autenticada; `<img>` não manda o token, então vira object URL. */
export async function fetchQuoteReference(id: string, index: number): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/agenda/quotes/${id}/references/${index}`, {
    headers: { Authorization: `Bearer ${getAuthToken() || ''}` },
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return URL.createObjectURL(await res.blob());
}

/** "1.234,56" / "1234.56" / "450" → centavos; null se inválido. */
export function parseBRLToCents(input: string): number | null {
  const s = String(input || '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function centsToBRLInput(cents: number | null | undefined): string {
  if (cents == null) return '';
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
