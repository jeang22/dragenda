import { companySettingGet, companySettingUpsert } from '@/domains/company/companySettingsApi';

export type AgendaUiVariant = 'default' | 'estetica';

export type AgendaUiConfig = {
  variant: AgendaUiVariant;
};

const SETTINGS_KEY = 'agenda_ui';

function normalizeVariant(raw: any): AgendaUiVariant {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'estetica' || v === 'estética') return 'estetica';
  return 'default';
}

export function normalizeAgendaUiConfig(raw: any): AgendaUiConfig {
  return {
    variant: normalizeVariant(raw?.variant ?? raw),
  };
}

export async function getAgendaUiConfig(): Promise<AgendaUiConfig> {
  const resp = await companySettingGet<unknown>(SETTINGS_KEY);
  const raw = (resp as any)?.value;
  return normalizeAgendaUiConfig(raw);
}

export async function saveAgendaUiConfig(config: AgendaUiConfig) {
  const payload = normalizeAgendaUiConfig(config);
  return companySettingUpsert(SETTINGS_KEY, payload as any);
}
