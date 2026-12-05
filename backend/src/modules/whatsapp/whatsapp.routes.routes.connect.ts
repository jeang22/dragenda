import type { Router } from 'express';
import { getCompanyIdFromAuth, validateOfficialSettings } from './whatsapp.routes.shared';
import { getProvider, setProvider } from './whatsapp.routes.getProvider';
import { getOfficialSettings, saveOfficialSettings, maskOfficialSettings } from './whatsapp.routes.saveOfficialSettings';
import { whatsappManager } from './whatsapp.manager';

export function registerConnectRoutes(router: Router) {
router.post('/connect', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    let provider = await getProvider(companyId);

    if (provider === 'official') {
      const settings = await getOfficialSettings(companyId);
      const hasCreds = !!String(settings?.accessToken || '').trim() && !!String(settings?.phoneNumberId || '').trim();
      if (!hasCreds) {
        await setProvider(companyId, 'baileys');
        provider = 'baileys';
      } else {
      const info = await validateOfficialSettings(settings);
      const nextValue = await saveOfficialSettings(companyId, {
        displayPhoneNumber: info.displayPhoneNumber ?? null,
        verifiedName: info.verifiedName ?? null,
      });
      return res.json({ ok: true, provider, value: maskOfficialSettings(nextValue) });
      }
    }

    await whatsappManager.connect(companyId);
    res.json({ ok: true, provider });
  } catch (e) {
    next(e);
  }
});
router.post('/disconnect', async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    const provider = await getProvider(companyId);

    if (provider === 'official') {
      await saveOfficialSettings(companyId, { phoneNumberId: '', accessToken: '' });
      return res.json({ ok: true, provider });
    }

    await whatsappManager.disconnect(companyId);
    res.json({ ok: true, provider });
  } catch (e) {
    next(e);
  }
});
}
