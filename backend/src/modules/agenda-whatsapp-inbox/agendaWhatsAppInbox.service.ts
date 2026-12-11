import { prisma } from '../../infra/prisma';
import { stageFromEvents, type Stage } from './kanbanStage';
import { channelOfKey, contactKeyOrDigits, isInstagramKey } from '../channels/contactKey';
import { instagramReplyWindow } from '../channels/sendToContact';

// Telefone (só dígitos) ou chave `ig:<IGSID>` do Instagram.
const digitsOnly = contactKeyOrDigits;

type ChannelRow = { phone: string; channel?: string | null; metadata?: unknown; lastCustomerMessageAt?: Date | null };

/** Canal, nome para exibir (@username no Instagram) e janela de resposta; não expõe o metadata. */
function withChannelInfo<T extends ChannelRow>(row: T, now = new Date()) {
  const { metadata, ...rest } = row;
  const channel = row.channel === 'instagram' || isInstagramKey(row.phone) ? 'instagram' : 'whatsapp';
  const username = (metadata as any)?.instagram?.username;
  return {
    ...rest,
    channel,
    displayName: channel === 'instagram' ? (username ? `@${username}` : 'Instagram') : row.phone,
    replyWindow: channel === 'instagram' ? instagramReplyWindow(row.lastCustomerMessageAt ?? null, now) : ('open' as const),
  };
}

/** Telefone usado para cruzar agendamentos/cadastro: o WhatsApp informado no Instagram, senão o próprio. */
function matchPhone(row: { phone: string; metadata?: unknown }): string | null {
  if (!isInstagramKey(row.phone)) return row.phone;
  return String((row.metadata as any)?.whatsappPhone || '') || null;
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
        channel: channelOfKey(phone),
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
      channel: channelOfKey(phone),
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
      channel: channelOfKey(phone),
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

  if (params.lastCustomer) {
    // Cliente de card encerrado voltou a escrever.
    await prisma.agendaWhatsAppConversation.updateMany({
      where: { id: convo.id, stage: { in: ['concluido', 'perdido'] } },
      data: { stage: 'novo', stageChangedAt: now, lostReason: null },
    });
  }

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
      channel: true,
      metadata: true,
      status: true,
      assignedToUserId: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      lastCustomerMessageAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return rows.map((r) => withChannelInfo(r));
}

export async function getInboxConversation(params: { companyId: string; conversationId: string }) {
  const row = await prisma.agendaWhatsAppConversation.findFirst({
    where: { id: params.conversationId, companyId: params.companyId },
    select: {
      id: true,
      phone: true,
      channel: true,
      metadata: true,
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
  return withChannelInfo(row);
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

export async function listKanbanCards(companyId: string) {
  // shortcut: só as 200 conversas mais recentes e uma consulta de fatos por card; paginar e agrupar se o quadro ficar lento.
  const rows = await prisma.agendaWhatsAppConversation.findMany({
    where: { companyId },
    orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }],
    take: 200,
    select: {
      id: true, phone: true, channel: true, metadata: true, status: true, stage: true, stageChangedAt: true, lostReason: true, lastCustomerMessageAt: true,
      lastMessageAt: true, lastMessagePreview: true,
      messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { direction: true } },
    },
  });
  const now = new Date();
  return Promise.all(rows.map(async ({ messages, ...row }) => {
    const tail = row.phone.slice(-8);
    // Instagram: agendamentos e cadastro pelo WhatsApp informado; sem ele, nenhum (a chave ig: não é telefone).
    const personTail = matchPhone(row)?.slice(-8) ?? null;
    const [bookings, closed, customer, quote] = await Promise.all([
      !personTail ? Promise.resolve([]) : prisma.agendaTotemBooking.findMany({
        where: { companyId, status: 'CONFIRMED', phone: { endsWith: personTail } },
        select: { createdAt: true, startsAt: true },
      }),
      !personTail ? Promise.resolve([]) : prisma.agendaAttendance.findMany({
        where: { companyId, status: 'closed', phone: { endsWith: personTail }, endedAt: { gt: row.stageChangedAt } },
        select: { endedAt: true },
      }),
      !personTail ? Promise.resolve(null) : prisma.customer.findFirst({ where: { companyId, phoneNorm: { endsWith: personTail } }, select: { name: true } }),
      prisma.agendaQuote.findFirst({
        where: { companyId, phoneNorm: { endsWith: tail } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, totalPriceCents: true, sessions: true },
      }),
    ]);
    const move = stageFromEvents({
      stage: row.stage, stageChangedAt: row.stageChangedAt, now, bookings,
      closedAt: closed.flatMap((a) => (a.endedAt ? [a.endedAt] : [])),
    });
    if (move) {
      // Condicional em stageChangedAt: não atropela um movimento manual simultâneo.
      await prisma.agendaWhatsAppConversation.updateMany({
        where: { id: row.id, stageChangedAt: row.stageChangedAt },
        data: { stage: move.stage, stageChangedAt: move.at },
      });
    }
    return {
      ...withChannelInfo(row, now),
      stage: move?.stage ?? row.stage,
      stageChangedAt: move?.at ?? row.stageChangedAt,
      customerName: customer?.name ?? null,
      lastDirection: messages[0]?.direction ?? null,
      quote: quote ?? null,
    };
  }));
}

export async function setInboxConversationStage(params: {
  companyId: string;
  conversationId: string;
  stage: Stage;
  lostReason?: string | null;
}) {
  await getInboxConversation({ companyId: params.companyId, conversationId: params.conversationId });
  return prisma.agendaWhatsAppConversation.update({
    where: { id: params.conversationId },
    data: {
      stage: params.stage,
      stageChangedAt: new Date(),
      lostReason: params.stage === 'perdido' ? params.lostReason || null : null,
    },
    select: { id: true, stage: true, stageChangedAt: true, lostReason: true },
  });
}
