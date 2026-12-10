import { getSettingValue } from '../agenda-config/agendaConfig.routes.normalizeGoogleReview';

export const QUOTE_DEPOSIT_SETTING_KEY = 'agenda_quote_deposit';

export type DepositSettings = {
  enabled: boolean;
  valueType: 'fixed' | 'percent';
  /** fixed: reais; percent: 0–100 */
  value: number;
  mode: 'manual' | 'auto';
  pixKey: string;
};

export function normalizeDepositSettings(raw: unknown): DepositSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const valueType = r.valueType === 'percent' ? 'percent' : 'fixed';
  const n = Number(r.value);
  const value = Number.isFinite(n) ? Math.max(0, valueType === 'percent' ? Math.min(100, n) : n) : 0;
  return {
    enabled: r.enabled === true,
    valueType,
    value,
    mode: r.mode === 'auto' ? 'auto' : 'manual',
    pixKey: String(r.pixKey ?? '').trim().slice(0, 140),
  };
}

export async function getDepositSettings(companyId: string): Promise<DepositSettings> {
  const { value } = await getSettingValue(companyId, QUOTE_DEPOSIT_SETTING_KEY);
  return normalizeDepositSettings(value);
}

export function suggestDepositCents(settings: DepositSettings, totalPriceCents: number): number {
  if (!settings.enabled) return 0;
  if (settings.valueType === 'percent') return Math.floor((Math.max(0, totalPriceCents) * settings.value) / 100 / 100) * 100;
  return Math.round(settings.value * 100);
}
