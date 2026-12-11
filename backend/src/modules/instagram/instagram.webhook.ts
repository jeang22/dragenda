import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '../../infra/prisma';
import { appLogger } from '../../infra/logger';
import { instagramKey } from '../channels/contactKey';
import { sendToContact } from '../channels/sendToContact';
import { appendInboxMessage, mergeInboxConversationMetadataByPhone } from '../agenda-whatsapp-inbox/agendaWhatsAppInbox.service';
import { dispatchWhatsAppInboundMessage, type InboundMedia } from '../whatsapp/whatsappInboundDispatcher.service';
import { findCompanyIdByIgUserId, getInstagramAccount } from './instagram.account';
import { getInstagramProfile } from './instagram.client';

export type InstagramEvent = {
  igUserId: string;
  igsid: string;
  mid: string;
  text: string;
  imageUrl?: string;
  media?: Exclude<InboundMedia, 'image'>;
  isEcho: boolean;
  timestamp: number;
};

const MEDIA_BY_TYPE: Record<string, Exclude<InboundMedia, 'image'>> = {
  audio: 'audio',
  video: 'video',
  file: 'document',
};

/** Confere `X-Hub-Signature-256` (HMAC-SHA256 do corpo cru com o App Secret). */
export function verifyInstagramSignature(rawBody: Buffer, header: string | undefined, secret: string): boolean {
  if (!header || !secret || !rawBody) return false;
  const [algo, sig] = String(header).split('=');
  if (algo !== 'sha256' || !sig) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const given = Buffer.from(sig, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function parseInstagramEvents(body: unknown): InstagramEvent[] {
  const b = body as any;
  if (!b || b.object !== 'instagram' || !Array.isArray(b.entry)) return [];
  const events: InstagramEvent[] = [];
  for (const entry of b.entry) {
    for (const m of Array.isArray(entry?.messaging) ? entry.messaging : []) {
      const msg = m?.message;
      if (!msg?.mid || msg.is_deleted || msg.is_unsupported) continue;
      const isEcho = msg.is_echo === true;
      const igsid = String(isEcho ? m?.recipient?.id : m?.sender?.id || '');
      if (!igsid) continue;
      const ev: InstagramEvent = {
        igUserId: String(entry?.id || (isEcho ? m?.sender?.id : m?.recipient?.id) || ''),
        igsid,
        mid: String(msg.mid),
        text: String(msg.text || ''),
        isEcho,
        timestamp: Number(m?.timestamp || 0),
      };
      const att = Array.isArray(msg.attachments) ? msg.attachments[0] : null;
      // Menção em story não é conversa: o bot não responde (fora do escopo).
      if (att?.type === 'story_mention') continue;
      if (att?.type === 'image' && att?.payload?.url) ev.imageUrl = String(att.payload.url);
      else if (att && MEDIA_BY_TYPE[att.type]) ev.media = MEDIA_BY_TYPE[att.type];
      // shortcut: compartilhamento de post/reel/story chega como documento genérico; tratar como referência se pedirem.
      else if (att && !ev.text) ev.media = 'document';
      events.push(ev);
    }
  }
  return events;
}

/** true se este id ainda não foi visto (e o marca como visto). */
async function claim(companyId: string, direction: string, messageId: string, contactKey: string): Promise<boolean> {
  const r = await prisma.whatsAppMessageDedupe.createMany({
    data: [{ companyId, direction, provider: 'instagram', messageId, remoteJid: contactKey }],
    skipDuplicates: true,
  });
  return r.count > 0;
}

async function downloadImage(url: string, fetchImpl: typeof fetch): Promise<{ buffer: Buffer; mime: string } | null> {
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const mime = String(res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    return { buffer: Buffer.from(await res.arrayBuffer()), mime };
  } catch {
    return null;
  }
}

async function rememberProfile(companyId: string, key: string, igsid: string) {
  const convo = await prisma.agendaWhatsAppConversation.findUnique({
    where: { companyId_phone: { companyId, phone: key } },
    select: { metadata: true },
  });
  if ((convo?.metadata as any)?.instagram) return;
  const account = await getInstagramAccount(companyId);
  if (!account) return;
  const profile = await getInstagramProfile({ igsid, token: account.token });
  if (!profile) return;
  await mergeInboxConversationMetadataByPhone({ companyId, phone: key, patch: { instagram: profile } });
}

const ECHO_GRACE_MS = 5000;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function handleInstagramEvent(
  ev: InstagramEvent,
  fetchImpl: typeof fetch = fetch,
  sleep: () => Promise<void> = () => wait(ECHO_GRACE_MS)
): Promise<void> {
  const companyId = await findCompanyIdByIgUserId(ev.igUserId);
  if (!companyId) return;
  const key = instagramKey(ev.igsid);

  if (ev.isEcho) {
    // Eco de algo que nós mesmos enviamos (bot, inbox, orçamento): já está no inbox.
    const isOurs = () =>
      prisma.whatsAppMessageDedupe.findFirst({ where: { companyId, direction: 'out', provider: 'instagram', messageId: ev.mid } });
    if (await isOurs()) return;
    // O eco pode chegar antes de o nosso POST responder: espera um pouco e confere de novo.
    await sleep();
    if (await isOurs()) return;
    if (!(await claim(companyId, 'echo', ev.mid, key))) return;
    if (!ev.text) return;
    await appendInboxMessage({ companyId, phone: key, direction: 'out', source: 'human', text: ev.text, lastCustomer: false });
    return;
  }

  if (!(await claim(companyId, 'in', ev.mid, key))) return;

  const image = ev.imageUrl ? await downloadImage(ev.imageUrl, fetchImpl) : null;
  const { reply } = await dispatchWhatsAppInboundMessage({
    companyId,
    phone: key,
    text: ev.text,
    ...(ev.imageUrl ? { media: 'image' as const, ...(image ? { image } : {}) } : {}),
    ...(ev.media ? { media: ev.media } : {}),
  });

  if (reply) await sendToContact(companyId, key, reply);

  await rememberProfile(companyId, key, ev.igsid).catch((err) =>
    appLogger.warn('[instagram] perfil do cliente indisponível', { companyId, err: err instanceof Error ? err.message : String(err) })
  );
}
