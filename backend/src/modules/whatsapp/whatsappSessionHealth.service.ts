import axios from 'axios';

import { prisma } from '../../infra/prisma';

const WHATSAPP_BAILEYS_SESSION_HEALTH_KEY = 'whatsapp_baileys_session_health';
const WHATSAPP_ADMIN_NOTIFY_KEY = 'whatsapp_admin_notify';

function isPlainObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function digitsOnly(raw: unknown) {
  return String(raw || '').replace(/\D+/g, '').trim();
}

export type BaileysSessionHealth = {
  requiresReauth?: boolean;
  lastDisconnectAt?: string;
  lastDisconnectReason?: string;
  lastDisconnectStatusCode?: number;
  lastConnectedAt?: string;
  lastAlertAt?: string;
};

export async function getBaileysSessionHealth(companyId: string): Promise<BaileysSessionHealth> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_BAILEYS_SESSION_HEALTH_KEY } },
    select: { configValue: true },
  });
  return (isPlainObject(row?.configValue) ? (row?.configValue as any) : {}) as BaileysSessionHealth;
}

export async function patchBaileysSessionHealth(companyId: string, patch: BaileysSessionHealth): Promise<BaileysSessionHealth> {
  const existing = await getBaileysSessionHealth(companyId);
  const next: BaileysSessionHealth = { ...existing, ...patch };
  const row = await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_BAILEYS_SESSION_HEALTH_KEY } },
    create: { companyId, settingKey: WHATSAPP_BAILEYS_SESSION_HEALTH_KEY, configValue: next as any },
    update: { configValue: next as any },
    select: { configValue: true },
  });
  return (row.configValue as any) as BaileysSessionHealth;
}

export async function getWhatsAppAdminNotifyPhone(companyId: string): Promise<string> {
  const row = await prisma.companySetting.findUnique({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_ADMIN_NOTIFY_KEY } },
    select: { configValue: true },
  });
  const phone = digitsOnly((row?.configValue as any)?.phone);
  return phone;
}

export async function setWhatsAppAdminNotifyPhone(companyId: string, phoneRaw: string): Promise<{ phone: string }> {
  const phone = digitsOnly(phoneRaw);
  await prisma.companySetting.upsert({
    where: { companyId_settingKey: { companyId, settingKey: WHATSAPP_ADMIN_NOTIFY_KEY } },
    create: { companyId, settingKey: WHATSAPP_ADMIN_NOTIFY_KEY, configValue: { phone } as any },
    update: { configValue: { phone } as any },
    select: { settingKey: true },
  });
  return { phone };
}

async function sendOfficialAlert(toPhoneDigits: string, text: string): Promise<void> {
  const accessToken = String(process.env.WHATSAPP_ALERTS_OFFICIAL_ACCESS_TOKEN || '').trim();
  const phoneNumberId = String(process.env.WHATSAPP_ALERTS_OFFICIAL_PHONE_NUMBER_ID || '').trim();
  if (!accessToken || !phoneNumberId) throw new Error('alerts_official_not_configured');

  const to = digitsOnly(toPhoneDigits);
  if (!to) throw new Error('invalid_to');
  const body = String(text || '').trim();
  if (!body) throw new Error('empty_message');

  const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}/messages`;
  await axios.post(
    url,
    {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    },
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 20000,
    }
  );
}

async function sendViaCompanyWhatsApp(companyId: string, toPhoneDigits: string, text: string): Promise<void> {
  // Lazy import to avoid circular dependencies (whatsapp.manager imports this module).
  const mod = await import('./whatsapp.manager');
  const manager = (mod as any)?.whatsappManager;
  if (!manager?.sendText) throw new Error('whatsapp_manager_unavailable');
  await manager.sendText(String(companyId), digitsOnly(toPhoneDigits), String(text || ''));
}

export async function notifyAdminWhatsAppHandoffRequested(
  companyId: string,
  details: { customerPhone: string; customerText?: string }
) {
  const phone = await getWhatsAppAdminNotifyPhone(companyId);
  if (!phone) return { attempted: false, sent: false, reason: 'no_admin_phone' };

  const customer = digitsOnly(details?.customerPhone);
  const preview = String(details?.customerText || '').replace(/\s+/g, ' ').trim().slice(0, 240);

  const msg =
    `👤 Atendimento humano solicitado no WhatsApp\n` +
    `Empresa: ${companyId}\n` +
    (customer ? `Cliente: ${customer}\n` : '') +
    (preview ? `Última msg: ${preview}\n` : '') +
    `Acesse o painel: Conversas (Agenda/Barbearia)`;

  return sendAdminNotifyText(companyId, phone, msg);
}

/** Aviso livre ao WhatsApp de notificação do dono (ex.: pedido de orçamento pronto). */
export async function notifyAdminWhatsAppText(companyId: string, msg: string) {
  const phone = await getWhatsAppAdminNotifyPhone(companyId);
  if (!phone) return { attempted: false, sent: false, reason: 'no_admin_phone' };
  return sendAdminNotifyText(companyId, phone, msg);
}

async function sendAdminNotifyText(companyId: string, phone: string, msg: string) {
  try {
    await sendOfficialAlert(phone, msg);
    return { attempted: true, sent: true, method: 'official_alerts' as const };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    try {
      await sendViaCompanyWhatsApp(companyId, phone, msg);
      return { attempted: true, sent: true, method: 'company_whatsapp' as const, fallbackFrom: reason };
    } catch (fallbackErr) {
      return {
        attempted: true,
        sent: false,
        reason,
        fallbackReason: fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr),
      };
    }
  }
}

export async function notifyAdminWhatsAppLoggedOut(companyId: string, details: { statusCode?: number; reason?: string }) {
  const phone = await getWhatsAppAdminNotifyPhone(companyId);
  if (!phone) return { attempted: false, sent: false, reason: 'no_admin_phone' };

  // Throttle via persisted health state (avoid spamming in flapping cases)
  const health = await getBaileysSessionHealth(companyId);
  const now = Date.now();
  const prev = health?.lastAlertAt ? Date.parse(String(health.lastAlertAt)) : 0;
  const ttlMs = Math.max(60_000, Math.min(60 * 60_000, Math.round(Number(process.env.WHATSAPP_ADMIN_ALERT_THROTTLE_MS || 10 * 60_000))));
  if (prev && Number.isFinite(prev) && now - prev < ttlMs) {
    return { attempted: false, sent: false, reason: 'throttled' };
  }

  const text =
    `⚠️ WhatsApp desconectou e precisa reconectar (QR).\n` +
    `Empresa: ${companyId}\n` +
    `Motivo: loggedOut\n` +
    (details?.statusCode != null ? `Código: ${details.statusCode}\n` : '') +
    (details?.reason ? `Detalhe: ${details.reason}\n` : '') +
    `Quando: ${new Date().toLocaleString('pt-BR')}`;

  try {
    await sendOfficialAlert(phone, text);
    await patchBaileysSessionHealth(companyId, { lastAlertAt: new Date().toISOString() });
    return { attempted: true, sent: true, method: 'official_alerts' as const };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    try {
      await sendViaCompanyWhatsApp(companyId, phone, text);
      await patchBaileysSessionHealth(companyId, { lastAlertAt: new Date().toISOString() });
      return { attempted: true, sent: true, method: 'company_whatsapp' as const, fallbackFrom: reason };
    } catch (fallbackErr) {
      await patchBaileysSessionHealth(companyId, { lastAlertAt: new Date().toISOString() });
      return {
        attempted: true,
        sent: false,
        reason,
        fallbackReason: fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr),
      };
    }
  }
}
