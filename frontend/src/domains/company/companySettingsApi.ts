import { apiCall } from '@/utils/api';

export type CompanySettingResponse<T = unknown> = {
  success: boolean;
  companyId: string;
  settingKey: string;
  value: T;
  updatedAt: string | null;
};

export async function companySettingGet<T = unknown>(settingKey: string) {
  const companyId = typeof window !== 'undefined' ? (localStorage.getItem('companyId') || '').trim() : '';
  return apiCall<CompanySettingResponse<T>>({
    endpoint: `/company/settings/${encodeURIComponent(settingKey)}`,
    method: 'GET',
    params: companyId ? { companyId } : undefined,
  });
}

export async function companySettingUpsert<T = unknown>(settingKey: string, value: T) {
  const companyId = typeof window !== 'undefined' ? (localStorage.getItem('companyId') || '').trim() : '';
  return apiCall<CompanySettingResponse<T>>({
    endpoint: `/company/settings/${encodeURIComponent(settingKey)}`,
    method: 'PUT',
    data: { value },
    params: companyId ? { companyId } : undefined,
  });
}

export type ClinicPanelBranding = {
  name?: string;
  logo?: string;
};

export const CLINIC_PANEL_BRANDING_KEY = 'clinic_panel_branding';

export type AgendaPanelBranding = ClinicPanelBranding;
export const AGENDA_PANEL_BRANDING_KEY = 'agenda_panel_branding';
