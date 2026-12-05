import { prisma } from '../../infra/prisma';

function digitsOnly(raw: unknown) {
  return String(raw || '').replace(/\D+/g, '').trim();
}

function preview(text: string, max = 220) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max)}…`;
}

export type InboxConversationStatus = 'open' | 'handoff' | 'in_progress' | 'closed';

function normalizeMetadataObject(raw: unknown): Record<string, any> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as any;
  return {};
}

function mergeConversationMetadata(current: unknown, patch: unknown): Record<string, any> {
  const base = normalizeMetadataObject(current);
  const p = normalizeMetadataObject(patch);
  const baseWhatsapp = normalizeMetadataObject((base as any).whatsapp);
  const patchWhatsapp = normalizeMetadataObject((p as any).whatsapp);

  return {
    ...base,
    ...p,
    whatsapp: {
      ...baseWhatsapp,
      ...patchWhatsapp,
    },
  };
}

export async function mergeInboxConversationMetadataByPhone(params: {
  companyId: string;
  phone: string;
  patch: any;
}) {
  const phone = digitsOnly(params.phone);
  if (!phone) throw new Error('Telefone inválido.');

  // Upsert ensures the conversation exists; we then merge metadata without clobbering.
  const existing = await prisma.agendaWhatsAppConversation.findUnique({
    where: { companyId_phone: { companyId: params.companyId, phone } },
    select: { id: true, metadata: true },
  });

  if (!existing) {
    const merged = mergeConversationMetadata({}, params.patch);
    return prisma.agendaWhatsAppConversation.upsert({
      where: { companyId_phone: { companyId: params.companyId, phone } },
      create: {
        companyId: params.companyId,
        phone,
        phoneNorm: phone,
        status: 'open',
        metadata: merged as any,
      },
      update: {
        metadata: merged as any,
      },
      select: { id: true, companyId: true, phone: true, status: true, metadata: true, updatedAt: true },
    });
  }

  const merged = mergeConversationMetadata(existing.metadata, params.patch);
  return prisma.agendaWhatsAppConversation.update({
    where: { id: existing.id },
    data: { metadata: merged as any },
    select: { id: true, companyId: true, phone: true, status: true, metadata: true, updatedAt: true },
  });
}

export async function upsertInboxConversation(params: {
  companyId: string;
  phone: string;
  status?: InboxConversationStatus;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  lastCustomerMessageAt?: Date;
}) {
  const phone = digitsOnly(params.phone);
  if (!phone) throw new Error('Telefone inválido.');

  const now = new Date();
  const lastMessageAt = params.lastMessageAt || now;

  return prisma.agendaWhatsAppConversation.upsert({
    where: { companyId_phone: { companyId: params.companyId, phone } },
    create: {
      companyId: params.companyId,
      phone,
      phoneNorm: phone,
      status: params.status || 'open',
      lastMessageAt,
      lastMessagePreview: params.lastMessagePreview,
      lastCustomerMessageAt: params.lastCustomerMessageAt,
    },
    update: {
      status: params.status,
      lastMessageAt,
      lastMessagePreview: params.lastMessagePreview,
      lastCustomerMessageAt: params.lastCustomerMessageAt,
    },
    select: {
      id: true,
      companyId: true,
      phone: true,
      status: true,
      assignedToUserId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      lastCustomerMessageAt: true,
      updatedAt: true,
      createdAt: true,
    },
  });
}

export async function appendInboxMessage(params: {
  companyId: string;
  phone: string;
  direction: 'in' | 'out';
  source: 'customer' | 'bot' | 'human' | 'system';
  text: string;
  statusAfter?: InboxConversationStatus;
  lastCustomer?: boolean;
  assignedToUserId?: string | null;
}) {
  const phone = digitsOnly(params.phone);
  if (!phone) throw new Error('Telefone inválido.');

  const messageText = String(params.text || '').trim();
  if (!messageText) throw new Error('Mensagem vazia.');

  const now = new Date();

  const convo = await prisma.agendaWhatsAppConversation.upsert({
    where: { companyId_phone: { companyId: params.companyId, phone } },
    create: {
      companyId: params.companyId,
      phone,
      phoneNorm: phone,
      status: params.statusAfter || (params.source === 'human' ? 'in_progress' : 'open'),
      assignedToUserId: params.assignedToUserId || undefined,
      lastMessageAt: now,
      lastMessagePreview: preview(messageText),
      lastCustomerMessageAt: params.lastCustomer ? now : undefined,
    },
    update: {
      status: params.statusAfter,
      assignedToUserId: params.assignedToUserId || undefined,
      lastMessageAt: now,
      lastMessagePreview: preview(messageText),
      lastCustomerMessageAt: params.lastCustomer ? now : undefined,
    },
    select: { id: true, status: true, assignedToUserId: true, phone: true },
  });

  const msg = await prisma.agendaWhatsAppMessage.create({
    data: {
      companyId: params.companyId,
      conversationId: convo.id,
      direction: params.direction,
      source: params.source,
      text: messageText,
    },
    select: {
      id: true,
      conversationId: true,
      direction: true,
      source: true,
      text: true,
      createdAt: true,
    },
  });

  return { conversation: convo, message: msg };
}

export async function listInboxConversations(params: {
  companyId: string;
  status?: InboxConversationStatus;
  limit?: number;
}) {
  const limit = Math.max(1, Math.min(100, Math.round(Number(params.limit || 30))));
  const status = params.status;

  const rows = await prisma.agendaWhatsAppConversation.findMany({
    where: {
      companyId: params.companyId,
      ...(status ? { status } : {}),
    },
    orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
    take: limit,
    select: {
      id: true,
      phone: true,
      status: true,
      assignedToUserId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      lastCustomerMessageAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return rows;
}

export async function getInboxConversation(params: { companyId: string; conversationId: string }) {
  const row = await prisma.agendaWhatsAppConversation.findFirst({
    where: { id: params.conversationId, companyId: params.companyId },
    select: {
      id: true,
      phone: true,
      status: true,
      assignedToUserId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      lastCustomerMessageAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!row) {
    const err = new Error('Conversa não encontrada.');
    (err as any).statusCode = 404;
    throw err;
  }
  return row;
}

export async function listInboxMessages(params: {
  companyId: string;
  conversationId: string;
  limit?: number;
}) {
  const limit = Math.max(1, Math.min(200, Math.round(Number(params.limit || 60))));

  const convo = await getInboxConversation({ companyId: params.companyId, conversationId: params.conversationId });

  const msgs = await prisma.agendaWhatsAppMessage.findMany({
    where: { companyId: params.companyId, conversationId: params.conversationId },
    orderBy: [{ createdAt: 'asc' }],
    take: limit,
    select: {
      id: true,
      direction: true,
      source: true,
      text: true,
      createdAt: true,
    },
  });

  return { conversation: convo, messages: msgs };
}

export async function setInboxConversationStatus(params: {
  companyId: string;
  conversationId: string;
  status: InboxConversationStatus;
  assignedToUserId?: string | null;
}) {
  await getInboxConversation({ companyId: params.companyId, conversationId: params.conversationId });

  return prisma.agendaWhatsAppConversation.update({
    where: { id: params.conversationId },
    data: {
      status: params.status,
      assignedToUserId: params.assignedToUserId === undefined ? undefined : params.assignedToUserId,
    },
    select: {
      id: true,
      phone: true,
      status: true,
      assignedToUserId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      lastCustomerMessageAt: true,
      updatedAt: true,
    },
  });
}
