import { type AgendaPanelBranding } from '@/domains/company/companySettingsApi';

export const BRANDING_CHANGE_EVENT = 'agenda-panel-branding-change';
export function readBrandingFromStorage(storageKey: string): AgendaPanelBranding | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
    const logo = typeof parsed.logo === 'string' ? parsed.logo.trim() : '';
    return {
      name: name || undefined,
      logo: logo || undefined,
    };
  } catch {
    return null;
  }
}
