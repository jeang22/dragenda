import { apiCall } from '@/utils/api';

export type InboxConversationStatus = 'open' | 'handoff' | 'in_progress' | 'closed';

export type ContactChannel = 'whatsapp' | 'instagram';
/** Instagram: `human_only` = só resposta humana (24h–7d); `closed` = cliente precisa mandar mensagem. */
export type ReplyWindow = 'open' | 'human_only' | 'closed';

export type InboxConversation = {
  id: string;
  phone: string;
  channel: ContactChannel;
  /** @username no Instagram; telefone no WhatsApp. */
  displayName: string;
  replyWindow: ReplyWindow;
  status: InboxConversationStatus;
  assignedToUserId?: string | null;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  lastCustomerMessageAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InboxMessage = {
  id: string;
  direction: 'in' | 'out';
  source: 'customer' | 'bot' | 'human' | 'system';
  text: string;
  createdAt: string;
};

export async function listAgendaWhatsAppInboxConversations(params?: {
  status?: InboxConversationStatus;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.limit != null) qs.set('limit', String(params.limit));

  const endpoint = `/agenda/whatsapp/inbox/conversations${qs.toString() ? `?${qs.toString()}` : ''}`;
  return apiCall<{ success: true; conversations: InboxConversation[] }>({ endpoint, method: 'GET', retry: true });
}

export async function getAgendaWhatsAppInboxMessages(conversationId: string, limit = 80) {
  const endpoint = `/agenda/whatsapp/inbox/conversations/${encodeURIComponent(conversationId)}/messages?limit=${encodeURIComponent(String(limit))}`;
  return apiCall<{ success: true; conversation: InboxConversation; messages: InboxMessage[] }>({ endpoint, method: 'GET', retry: true });
}

export async function sendAgendaWhatsAppInboxMessage(conversationId: string, text: string) {
  const endpoint = `/agenda/whatsapp/inbox/conversations/${encodeURIComponent(conversationId)}/send`;
  return apiCall<{ success: true; conversation: InboxConversation; message: InboxMessage }>({
    endpoint,
    method: 'POST',
    data: { text },
    retry: true,
  });
}

export async function closeAgendaWhatsAppInboxConversation(conversationId: string) {
  const endpoint = `/agenda/whatsapp/inbox/conversations/${encodeURIComponent(conversationId)}/close`;
  return apiCall<{ success: true; conversation: InboxConversation }>({ endpoint, method: 'POST', retry: true });
}

export async function returnBotAgendaWhatsAppInboxConversation(conversationId: string) {
  const endpoint = `/agenda/whatsapp/inbox/conversations/${encodeURIComponent(conversationId)}/return-bot`;
  return apiCall<{ success: true; conversation: InboxConversation }>({ endpoint, method: 'POST', retry: true });
}

export const KANBAN_STAGES = [
  ['novo', 'Novo'],
  ['coletando_dados', 'Coletando dados'],
  ['aguardando_orcamento', 'Aguardando orçamento'],
  ['orcamento_enviado', 'Orçamento enviado'],
  ['negociando', 'Negociando'],
  ['aguardando_sinal', 'Aguardando sinal'],
  ['agendado', 'Agendado'],
  ['em_andamento', 'Em andamento'],
  ['concluido', 'Concluído'],
  ['perdido', 'Perdido'],
] as const;
export type KanbanStage = (typeof KANBAN_STAGES)[number][0];
export type PriceMode = 'fixo' | 'orcamento' | 'misto';
export const PRICE_MODE_CHANGE_EVENT = 'agenda-price-mode-change';

export type KanbanCard = {
  id: string;
  phone: string;
  channel: ContactChannel;
  displayName: string;
  customerName: string | null;
  status: InboxConversationStatus;
  stage: KanbanStage;
  stageChangedAt: string;
  lostReason: string | null;
  lastMessagePreview: string | null;
  lastDirection: 'in' | 'out' | null;
  quote?: { id: string; status: string; totalPriceCents: number | null; sessions: number | null } | null;
};

export async function getAgendaKanban(params?: { modeOnly?: boolean }) {
  const endpoint = `/agenda/whatsapp/kanban${params?.modeOnly ? '?modeOnly=1' : ''}`;
  return apiCall<{ success: true; mode: PriceMode; enabled: boolean; cards: KanbanCard[] }>({ endpoint, method: 'GET', retry: true });
}

export async function setAgendaKanbanStage(conversationId: string, stage: KanbanStage, lostReason?: string) {
  const endpoint = `/agenda/whatsapp/inbox/conversations/${encodeURIComponent(conversationId)}/stage`;
  return apiCall<{ success: true }>({ endpoint, method: 'PATCH', data: { stage, lostReason } });
}
