import { AgendaCustomQuestion, AgendaCustomQuestionType, AgendaReviewSettings } from './AgendaReviewTab.types';

export function newId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* ignore */ }
  return `q_${Date.now()}_${Math.floor(Math.random() * 1e9)}`;
}
export function normalizeCustomQuestions(raw: unknown): AgendaCustomQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: AgendaCustomQuestion[] = [];
  for (const it of raw) {
    const obj = (it ?? {}) as any;
    const id = String(obj.id || '').trim() || newId();
    const type = (String(obj.type || '').trim() as AgendaCustomQuestionType) || 'nps_0_10';
    const prompt = String(obj.prompt || '').trim();
    if (!prompt) continue;

    const conditionalRaw = obj.conditional && typeof obj.conditional === 'object' ? obj.conditional : null;
    const enabledRaw = conditionalRaw?.enabled;
    const enabled = typeof enabledRaw === 'boolean' ? enabledRaw : undefined;
    const lte = conditionalRaw?.lte;
    const followUpPrompt = String(conditionalRaw?.followUpPrompt || '').trim() || undefined;

    const shouldKeepConditional = type === 'nps_0_10' && (conditionalRaw != null || !!followUpPrompt);
    const conditional = shouldKeepConditional
      ? {
          enabled: enabled ?? (followUpPrompt ? true : false),
          lte: typeof lte === 'number' && Number.isFinite(lte) ? Math.max(0, Math.min(10, Math.floor(lte))) : 6,
          followUpPrompt,
        }
      : undefined;

    out.push({
      id,
      type: type === 'text' ? 'text' : 'nps_0_10',
      prompt,
      required: obj.required === undefined ? true : Boolean(obj.required),
      conditional,
    });
  }
  return out;
}
export function normalizeSettings(raw: unknown): AgendaReviewSettings {
  const value = (raw ?? {}) as any;
  const hasAny =
    value &&
    typeof value === 'object' &&
    ['rateCompany', 'rateProfessional', 'rateService', 'sendCoupon', 'couponCode', 'customQuestions'].some((k) => k in value);

  if (!hasAny) {
    return {
      rateCompany: true,
      rateProfessional: true,
      rateService: true,
      sendCoupon: false,
      couponCode: '',
      customQuestions: [],
    };
  }

  return {
    rateCompany: value.rateCompany === undefined ? true : Boolean(value.rateCompany),
    rateProfessional: value.rateProfessional === undefined ? true : Boolean(value.rateProfessional),
    rateService: value.rateService === undefined ? true : Boolean(value.rateService),
    sendCoupon: Boolean(value.sendCoupon),
    couponCode: String(value.couponCode || ''),
    customQuestions: normalizeCustomQuestions(value.customQuestions),
  };
}
