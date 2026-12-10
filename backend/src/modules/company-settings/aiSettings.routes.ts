import { Router, type NextFunction, type Response } from 'express';

import { authenticateToken, AuthenticatedRequest } from '../../middlewares/auth';
import { getAiStatus, testAiKeys } from '../../services/ai/aiClient';
import { aiSettingsInputSchema, AI_SETTINGS_KEY, loadAiSettings, maskKey, saveAiSettings } from '../../services/ai/aiSettings';
import { getManagedAi, loadPlatformAi } from '../../services/ai/platformAi';
import { getAgendaWhatsAppMode } from '../agenda-whatsapp-mode/agendaWhatsAppMode.service';
import { canWrite, getCompanyIdFromAuth } from './companySettings.routes';

type Handler = (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown>;

// whatsappMode: a IA só age no modo "agent"; o painel avisa quando não estiver.
const view = async (companyId: string, s: { provider: string; apiKeys: string[]; configured?: boolean }) => {
  const [managed, platform] = await Promise.all([getManagedAi(companyId), loadPlatformAi()]);
  const ready = platform.provider !== 'none' && platform.apiKeys.length > 0;
  return {
    success: true,
    provider: s.configured === false && managed.included && ready ? 'platform' : s.provider,
    apiKeys: s.apiKeys.map(maskKey),
    status: getAiStatus(companyId),
    whatsappMode: await getAgendaWhatsAppMode(companyId).catch(() => 'bot'),
    platform: { ...managed, ready, addonPrice: platform.addonPrice },
  };
};

export const getAiHandler: Handler = async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    res.json(await view(companyId, await loadAiSettings(companyId)));
  } catch (err) {
    next(err);
  }
};

export const putAiHandler: Handler = async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    if (!canWrite(String(req.user?.role || ''), AI_SETTINGS_KEY)) {
      return res.status(403).json({ success: false, message: 'Acesso negado.' });
    }
    const parsed = aiSettingsInputSchema.safeParse(req.body ?? {});
    if (!parsed.success) return res.status(400).json({ success: false, message: 'Dados inválidos.' });
    const ownKeys = parsed.data.provider === 'groq' || parsed.data.provider === 'gemini';
    if (ownKeys && !parsed.data.apiKeys.length) {
      return res.status(400).json({ success: false, message: 'Informe ao menos 1 chave.' });
    }
    if (parsed.data.provider === 'platform' && !(await getManagedAi(companyId)).included) {
      return res.status(400).json({ success: false, message: 'Seu plano não inclui a IA do Studio Time.' });
    }
    const current = await loadAiSettings(companyId);
    const saved = await saveAiSettings(companyId, parsed.data);
    if (ownKeys && !saved.apiKeys.length) {
      await saveAiSettings(companyId, current); // desfaz: máscaras não casaram com nenhuma chave salva
      return res.status(400).json({ success: false, message: 'Nenhuma chave válida. Cole as chaves de novo.' });
    }
    res.json(await view(companyId, saved));
  } catch (err) {
    next(err);
  }
};

export const testAiHandler: Handler = async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    if (!canWrite(String(req.user?.role || ''), AI_SETTINGS_KEY)) {
      return res.status(403).json({ success: false, message: 'Acesso negado.' });
    }
    const parsed = aiSettingsInputSchema.safeParse(req.body ?? {});
    if (!parsed.success || parsed.data.provider === 'none' || parsed.data.provider === 'platform') {
      return res.status(400).json({ success: false, message: 'Escolha Groq ou Gemini.' });
    }
    const saved = await loadAiSettings(companyId);
    const keys = parsed.data.apiKeys
      .map((k) => (k.startsWith('••••') ? saved.apiKeys.find((s) => maskKey(s) === k) : k))
      .filter((k): k is string => !!k);
    const results = await testAiKeys(parsed.data.provider, keys);
    res.json({ success: true, results: results.map((r, i) => ({ key: maskKey(keys[i]), ...r })) });
  } catch (err) {
    next(err);
  }
};

const router = Router();
router.use(authenticateToken);
router.get('/', getAiHandler);
router.put('/', putAiHandler);
router.post('/test', testAiHandler);
export default router;
