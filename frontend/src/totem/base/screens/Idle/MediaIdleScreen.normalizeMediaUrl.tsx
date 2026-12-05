import { getTotemApiBaseUrl } from '@/totem/public/apiBase';

export const API_URL = getTotemApiBaseUrl();
export function normalizeMediaUrl(url: unknown): string {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  if (value.startsWith('/')) {
    const base = String(API_URL || '').trim().replace(/\/$/, '');
    return base ? `${base}${value}` : value;
  }
  return '';
}
