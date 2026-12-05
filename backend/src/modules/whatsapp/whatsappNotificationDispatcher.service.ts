import axios from 'axios';
import { prisma } from '../../infra/prisma';
import { whatsappManager } from './whatsapp.manager';
import { appLogger } from '../../infra/logger';

const WHATSAPP_PROVIDER_KEY = 'whatsapp_provider';
const WHATSAPP_OFFICIAL_SETTINGS_KEY = 'whatsapp_official_settings';

function normalizeDigits(raw: unknown) {
  return String(raw || '').replace(/\D+/g, '');
}

function normalizePhoneForProvider(toPhone: string) {
  const digits = normalizeDigits(toPhone);
  if (!digits) throw new Error('Telefone de destino inválido.');
  return digits;
}

function previewForLog(text: string, max = 180) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max)}…`;
}

function shouldLogPii() {
  return String(process.env.WHATSAPP_LOG_PII || '').trim() === '1';
}

function maskPhoneForLog(phoneRaw: unknown) {
  const digits = normalizeDigits(phoneRaw);
  if (!digits) return '';
  if (digits.length <= 4) return '****';
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`;
}

function maskJidForLog(jidRaw: unknown) {
  const raw = String(jidRaw || '').trim();
  if (!raw) return '';
  if (/@lid$/i.test(raw)) return '@lid';
  const phone = raw.replace(/@s\.whatsapp\.net$/, '').replace(/\D+/g, '');
  return phone ? `${maskPhoneForLog(phone)}@s.whatsapp.net` : raw.replace(/\d/g, '*');
}

async function getProvider(companyId: string): Promise<'baileys' | 'official'> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_PROVIDER_KEY } },
    select: { configValue: true },
  });
  const raw = String((row?.configValue as any)?.provider || '').trim().toLowerCase();
  return raw === 'official' ? 'official' : 'baileys';
}

function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

async function getOfficialSettings(companyId: string) {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_OFFICIAL_SETTINGS_KEY } },
    select: { configValue: true },
  });
  return (isPlainObject(row?.configValue) ? row?.configValue : {}) as any;
}

async function sendOfficialText(settings: any, toPhone: string, text: string) {
  const accessToken = String(settings?.accessToken || '').trim();
  const phoneNumberId = String(settings?.phoneNumberId || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('API oficial não configurada (phoneNumberId/accessToken).');

  const digits = normalizePhoneForProvider(toPhone);
  const message = String(text || '').trim();
  if (!message) throw new Error('Mensagem vazia.');

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(
    url,
    {
      messaging_product: 'whatsapp',
      to: digits,
      type: 'text',
      text: { body: message },
    },
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 20000,
    }
  );
}

export type WhatsAppDispatchResult = {
  sent: boolean;
  provider: 'baileys' | 'official';
  reason?: string;
  to: string;
  exists?: boolean | null;
  jid?: string;
  messageId?: string;
};

export async function sendTransactionalWhatsAppText(params: {
  companyId: string;
  to: string;
  text: string;
  bypassThrottle?: boolean;
  checkExists?: boolean;
  allowSendToSelf?: boolean;
  awaitAckMs?: number;
}): Promise<WhatsAppDispatchResult> {
  const companyId = String(params.companyId || '').trim();
  const to = String(params.to || '').trim();
  const text = String(params.text || '').trim();

  if (!companyId || !to) {
    return { sent: false, provider: 'baileys', to, reason: 'missing_params' };
  }
  if (!text) {
    return { sent: false, provider: 'baileys', to, reason: 'empty_message' };
  }

  const provider = await getProvider(companyId);

  const logPii = shouldLogPii();
  const toLog = logPii ? to : maskPhoneForLog(to);

  appLogger.info('[whatsapp-dispatch] outbound:attempt', {
    companyId,
    provider,
    to: toLog,
    chars: text.length,
    preview: logPii ? previewForLog(text) : undefined,
    checkExists: !!params.checkExists,
  });

  if (provider === 'official') {
    try {
      const settings = await getOfficialSettings(companyId);
      await sendOfficialText(settings, to, text);
      const out = { sent: true, provider, to } as const;
      appLogger.info('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: true });
      return out;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      appLogger.warn('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: false, reason });
      return { sent: false, provider, to, reason };
    }
  }

  // baileys
  const status = whatsappManager.getStatus(companyId);
  if (!status.connected) {
    appLogger.warn('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: false, reason: 'whatsapp_disconnected' });
    return { sent: false, provider, to, reason: 'whatsapp_disconnected' };
  }

  const allowSendToSelf = !!params.allowSendToSelf;
  const sessionPhone = normalizeDigits(status.phone);
  const toDigits = normalizeDigits(to);
  if (!allowSendToSelf && sessionPhone && toDigits && sessionPhone === toDigits) {
    appLogger.warn('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: false, reason: 'refuse_send_to_self' });
    return { sent: false, provider, to, reason: 'refuse_send_to_self' };
  }

  let exists: boolean | null | undefined;
  let jidFromCheck: string | undefined;
  if (params.checkExists) {
    try {
      const check = await whatsappManager.checkNumber(companyId, to);
      exists = check.exists;
      jidFromCheck = check.jid;
    } catch {
      exists = null;
    }
  }

  if (params.checkExists) {
    appLogger.info('[whatsapp-dispatch] outbound:exists', {
      companyId,
      provider,
      to: toLog,
      exists,
      jid: logPii ? jidFromCheck : maskJidForLog(jidFromCheck),
    });
  }

  try {
    if (exists === false) {
      appLogger.warn('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: false, exists, reason: 'number_not_on_whatsapp' });
      return { sent: false, provider, to, exists, reason: 'number_not_on_whatsapp' };
    }

    const send = jidFromCheck
      ? await whatsappManager.sendTextJidDebug(companyId, jidFromCheck, text, { bypassThrottle: params.bypassThrottle !== false })
      : await whatsappManager.sendTextDebug(companyId, to, text, { bypassThrottle: params.bypassThrottle !== false });
    const awaitAckMs = Number(params.awaitAckMs || 0);
    if (send.messageId && Number.isFinite(awaitAckMs) && awaitAckMs > 0 && send.messageId !== 'throttled') {
      const updated = await whatsappManager.waitForOutboundUpdate(companyId, send.messageId, { timeoutMs: awaitAckMs });
      const hasUpdate = !!updated?.updatedAt || updated?.status != null || updated?.receipt != null;
      if (!hasUpdate) {
        appLogger.warn('[whatsapp-dispatch] outbound:result', {
          companyId,
          provider,
          to: toLog,
          sent: false,
          exists,
          reason: 'no_ack_timeout',
          messageId: send.messageId,
        });
        return {
          sent: false,
          provider,
          to,
          exists,
          jid: send.jid,
          messageId: send.messageId,
          reason: 'no_ack_timeout',
        };
      }
    }
    const out: WhatsAppDispatchResult = {
      sent: !!send.messageId,
      provider,
      to,
      exists,
      jid: send.jid,
      messageId: send.messageId,
      reason: send.messageId ? undefined : 'no_message_id',
    };
    appLogger.info('[whatsapp-dispatch] outbound:result', {
      companyId,
      provider,
      to: toLog,
      sent: out.sent,
      exists,
      reason: out.reason,
      messageId: out.messageId,
    });
    return out;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    appLogger.warn('[whatsapp-dispatch] outbound:result', { companyId, provider, to: toLog, sent: false, exists, reason });
    return { sent: false, provider, to, exists, reason };
  }
}
