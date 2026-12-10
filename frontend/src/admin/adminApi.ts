import axios from 'axios';
import { API_URL } from '@/services/apiClient';

// Sessão do super admin: separada da sessão das empresas (sem cookies, token próprio).
export const ADMIN_TOKEN_KEY = 'studiotime:admin';

export const getAdminToken = () => localStorage.getItem(ADMIN_TOKEN_KEY);
export const setAdminToken = (t: string | null) => (t ? localStorage.setItem(ADMIN_TOKEN_KEY, t) : localStorage.removeItem(ADMIN_TOKEN_KEY));

export const adminApi = axios.create({ baseURL: `${API_URL}/api/admin`, withCredentials: false, headers: { 'Content-Type': 'application/json' } });

adminApi.interceptors.request.use((config) => {
  const t = getAdminToken();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

adminApi.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err?.response?.status === 401 && !String(err.config?.url || '').endsWith('/login')) {
      setAdminToken(null);
      window.location.assign('/admin/login');
    }
    return Promise.reject(err);
  }
);

export const errorMessage = (err: any, fallback: string) => err?.response?.data?.message || fallback;

export const SEGMENTS = [
  { id: 'barbearia', label: 'Barbearia' },
  { id: 'studio', label: 'Beleza' },
  { id: 'tatuagem', label: 'Tatuagem' },
  { id: 'agenda', label: 'Outro' },
  { id: 'todos', label: 'Todos os tipos' },
] as const;
export const segmentLabel = (s: string | null | undefined) => SEGMENTS.find((x) => x.id === s)?.label ?? (s ? s : 'Todos os tipos');

export const VALIDITIES = [
  { id: 'MONTHLY', label: 'Mensal' },
  { id: 'QUARTERLY', label: 'Trimestral' },
  { id: 'SEMIANNUAL', label: 'Semestral' },
  { id: 'ANNUAL', label: 'Anual' },
] as const;
export const validityLabel = (v: string | null | undefined) => VALIDITIES.find((x) => x.id === v)?.label ?? 'Qualquer';

export const brl = (v: unknown) => Number(v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dateBR = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
