import { apiCall } from '@/utils/api';

export type InboxConversationStatus = 'open' | 'handoff' | 'in_progress' | 'closed';

export type InboxConversation = {
  id: string;
  phone: string;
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
