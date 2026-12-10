import { Router, type NextFunction, type Response } from 'express';

import { authenticateToken, AuthenticatedRequest } from '../../middlewares/auth';
import { getAiStatus, testAiKeys } from '../../services/ai/aiClient';
import { aiSettingsInputSchema, AI_SETTINGS_KEY, loadAiSettings, maskKey, saveAiSettings } from '../../services/ai/aiSettings';
import { canWrite, getCompanyIdFromAuth } from './companySettings.routes';

type Handler = (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<unknown>;

const view = (companyId: string, s: { provider: string; apiKeys: string[] }) => ({
  success: true,
  provider: s.provider,
  apiKeys: s.apiKeys.map(maskKey),
  status: getAiStatus(companyId),
});

export const getAiHandler: Handler = async (req, res, next) => {
  try {
    const companyId = getCompanyIdFromAuth(req);
    res.json(view(companyId, await loadAiSettings(companyId)));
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
    if (parsed.data.provider !== 'none' && !parsed.data.apiKeys.length) {
      return res.status(400).json({ success: false, message: 'Informe ao menos 1 chave.' });
    }
    res.json(view(companyId, await saveAiSettings(companyId, parsed.data)));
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
    if (!parsed.success || parsed.data.provider === 'none') {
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
