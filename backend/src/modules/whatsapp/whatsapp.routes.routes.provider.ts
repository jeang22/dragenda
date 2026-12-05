import type { Router } from 'express';
import { getCompanyIdFromAuth, sendOfficialText, safeStringifyError } from './whatsapp.routes.shared';
import { getProvider, setProvider } from './whatsapp.routes.getProvider';
import { z } from 'zod';
import { getOfficialSettings, maskOfficialSettings, saveOfficialSettings } from './whatsapp.routes.saveOfficialSettings';
import { whatsappManager } from './whatsapp.manager';
import { getWhatsAppAdminNotifyPhone, setWhatsAppAdminNotifyPhone } from './whatsappSessionHealth.service';
import { sendTransactionalWhatsAppText } from './whatsappNotificationDispatcher.service';

export function registerProviderRoutes(router: Router) {
router.get('/provider', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);
    res.json({ provider });
  } catch (e) {
    next(e);
  }
});
router.put('/provider', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z.object({ provider: z.enum(['baileys', 'official']) }).parse(req.body ?? {});
    await setProvider(companyId, payload.provider);
    res.json({ ok: true, provider: payload.provider });
  } catch (e) {
    next(e);
  }
});
router.get('/official/config', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const settings = await getOfficialSettings(companyId);
    res.json({ success: true, value: maskOfficialSettings(settings) });
  } catch (e) {
    next(e);
  }
});
router.put('/official/config', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z
      .object({
        value: z
          .object({
            phoneNumberId: z.string().trim().max(80).optional(),
            accessToken: z.string().trim().max(4096).optional(),
          })
          .partial()
          .optional(),
      })
      .parse(req.body ?? {});

    const nextValue = await saveOfficialSettings(companyId, payload.value ?? {});
    res.json({ success: true, value: maskOfficialSettings(nextValue) });
  } catch (e) {
    next(e);
  }
});
router.post('/official/test', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z
      .object({
        to: z.string().trim().min(8).max(30),
        text: z.string().trim().min(1).max(1500),
          awaitAckMs: z.number().int().min(0).max(60000).optional(),
      })
      .parse(req.body ?? {});

    const provider = await getProvider(companyId);
    if (provider !== 'official') {
      return res.status(400).json({ ok: false, message: 'Provedor atual não é API oficial.' });
    }

    const settings = await getOfficialSettings(companyId);
    await sendOfficialText(settings, payload.to, payload.text);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
router.post('/baileys/check-number', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z.object({ phone: z.string().trim().min(8).max(30) }).parse(req.body ?? {});

    const provider = await getProvider(companyId);
    if (provider !== 'baileys') {
      return res.status(400).json({ ok: false, message: 'Provedor atual não é Baileys.' });
    }

    const status = whatsappManager.getStatus(companyId);
    const result = await whatsappManager.checkNumber(companyId, payload.phone);
    res.json({ ok: true, provider, status, ...result });
  } catch (e) {
    next(e);
  }
});
router.get('/admin-notify', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const phone = await getWhatsAppAdminNotifyPhone(companyId);
    res.json({ success: true, phone });
  } catch (e) {
    next(e);
  }
});
router.put('/admin-notify', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z.object({ phone: z.string().trim().max(30) }).parse(req.body ?? {});
    const result = await setWhatsAppAdminNotifyPhone(companyId, payload.phone);
    res.json({ success: true, ...result });
  } catch (e) {
    next(e);
  }
});
router.get('/baileys/outbound-debug', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);
    if (provider !== 'baileys') {
      return res.status(400).json({ ok: false, message: 'Provedor atual não é Baileys.' });
    }

    const limit = Number((req.query as any)?.limit ?? 20);
    const recent = whatsappManager.getOutboundDebugRecent(companyId, Number.isFinite(limit) ? limit : 20);
    res.json({ ok: true, provider, status: whatsappManager.getStatus(companyId), recent });
  } catch (e) {
    next(e);
  }
});
router.get('/baileys/outbound-debug/:messageId', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);
    if (provider !== 'baileys') {
      return res.status(400).json({ ok: false, message: 'Provedor atual não é Baileys.' });
    }

    const messageId = String(req.params.messageId || '').trim();
    if (!messageId) return res.status(400).json({ ok: false, message: 'messageId inválido.' });

    const item = whatsappManager.getOutboundDebugById(companyId, messageId);
    res.json({ ok: true, provider, status: whatsappManager.getStatus(companyId), item });
  } catch (e) {
    next(e);
  }
});
router.post('/baileys/test', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z
      .object({
        to: z.string().trim().min(8).max(30),
        text: z.string().trim().min(1).max(1500),
        awaitAckMs: z.number().int().min(0).max(60000).optional(),
      })
      .parse(req.body ?? {});

    const provider = await getProvider(companyId);
    if (provider !== 'baileys') {
      return res.status(400).json({ ok: false, message: 'Provedor atual não é Baileys.' });
    }

    const status = whatsappManager.getStatus(companyId);
    let exists: boolean | null = null;
    try {
      exists = (await whatsappManager.checkNumber(companyId, payload.to)).exists;
    } catch {
      // ignore
    }

    const send = await whatsappManager.sendTextDebug(companyId, payload.to, payload.text, { bypassThrottle: true });
    const debug = send.messageId ? whatsappManager.getOutboundDebugById(companyId, send.messageId) : null;
    res.json({ ok: true, provider, status, to: payload.to, exists, ...send, debug });
  } catch (e) {
    next(e);
  }
});
router.post('/test', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const payload = z
      .object({
        to: z.string().trim().min(8).max(30),
        text: z.string().trim().min(1).max(1500),
        awaitAckMs: z.number().int().min(0).max(60000).optional(),
      })
      .parse(req.body ?? {});

    const provider = await getProvider(companyId);
    if (provider === 'official') {
      const settings = await getOfficialSettings(companyId);
      await sendOfficialText(settings, payload.to, payload.text);
      return res.json({ ok: true, provider });
    }

    let exists: boolean | null = null;
    try {
      exists = (await whatsappManager.checkNumber(companyId, payload.to)).exists;
    } catch {
      // ignore
    }

    const r = await sendTransactionalWhatsAppText({
      companyId,
      to: payload.to,
      text: payload.text,
      bypassThrottle: true,
      checkExists: true,
      allowSendToSelf: true,
      awaitAckMs: payload.awaitAckMs,
    });

    return res.json({
      ok: r.sent,
      provider: r.provider,
      to: r.to,
      exists: r.exists,
      jid: r.jid,
      messageId: r.messageId,
      reason: r.reason,
      debug: r.messageId ? whatsappManager.getOutboundDebugById(companyId, r.messageId) : null,
    });
  } catch (e) {
    // Some providers throw Axios-like errors; include details to help debug quickly.
    const err = await safeStringifyError(e);
    res.status(500).json({ ok: false, message: err.message, error: err });
  }
});
}
