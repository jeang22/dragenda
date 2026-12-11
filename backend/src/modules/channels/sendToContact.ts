import { prisma } from '../../infra/prisma';
import { whatsappManager } from '../whatsapp/whatsapp.manager';
import { getInstagramAccount } from '../instagram/instagram.account';
import { sendInstagramText } from '../instagram/instagram.client';
import { igsidFromKey } from './contactKey';

const HOUR = 3600_000;
const STANDARD_WINDOW_MS = 24 * HOUR;
const HUMAN_AGENT_WINDOW_MS = 7 * 24 * HOUR;

export const CHANNEL_WINDOW_MESSAGE = 'Fora da janela do Instagram: o cliente precisa mandar mensagem primeiro.';

export class ChannelWindowError extends Error {
  constructor() {
    super(CHANNEL_WINDOW_MESSAGE);
    this.name = 'ChannelWindowError';
  }
}

export class InstagramNotConnectedError extends Error {
  constructor() {
    super('Instagram não conectado. Conecte em Configurações > Geral > Instagram.');
    this.name = 'InstagramNotConnectedError';
  }
}

export type ReplyWindow = 'open' | 'human_only' | 'closed';

/** Regra da Meta: resposta livre até 24h da última mensagem do cliente; humano (tag HUMAN_AGENT) até 7 dias. */
export function instagramReplyWindow(lastCustomerMessageAt: Date | null | undefined, now: Date): ReplyWindow {
  if (!lastCustomerMessageAt) return 'closed';
  const age = now.getTime() - new Date(lastCustomerMessageAt).getTime();
  if (age <= STANDARD_WINDOW_MS) return 'open';
  if (age <= HUMAN_AGENT_WINDOW_MS) return 'human_only';
  return 'closed';
}

/** Envia texto ao cliente pelo canal da chave: `ig:<IGSID>` pelo Instagram, o resto pelo WhatsApp. */
export async function sendToContact(
  companyId: string,
  contactKey: string,
  text: string,
  opts: { human?: boolean; now?: Date } = {}
): Promise<void> {
  const igsid = igsidFromKey(contactKey);
  if (!igsid) {
    await whatsappManager.sendText(companyId, contactKey, text);
    return;
  }

  const convo = await prisma.agendaWhatsAppConversation.findUnique({
    where: { companyId_phone: { companyId, phone: contactKey } },
    select: { lastCustomerMessageAt: true },
  });
  const window = instagramReplyWindow(convo?.lastCustomerMessageAt ?? null, opts.now ?? new Date());
  if (window === 'closed' || (window === 'human_only' && !opts.human)) throw new ChannelWindowError();

  const account = await getInstagramAccount(companyId);
  if (!account) throw new InstagramNotConnectedError();

  // O webhook devolve cada envio nosso como "eco": registrar cada id evita duplicar no inbox.
  await sendInstagramText({
    igUserId: account.igUserId,
    token: account.token,
    igsid,
    text,
    humanAgent: window === 'human_only',
    onSent: async (messageId) => {
      await prisma.whatsAppMessageDedupe.createMany({
        data: [{ companyId, direction: 'out', provider: 'instagram', messageId, remoteJid: contactKey }],
        skipDuplicates: true,
      });
    },
  });
}
