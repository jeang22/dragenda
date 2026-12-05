import axios from 'axios';
import { getAuthToken } from '@/services/authStorage';

// Cliente axios para endpoints `/api/*`.
// Em desenvolvimento usa a mesma origem (proxy do Vite); em produção usa VITE_API_URL quando definida.
const RAW_API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const STRIPPED_API_URL = RAW_API_URL.endsWith('/api') ? RAW_API_URL.slice(0, -4) : RAW_API_URL;
export const API_URL = import.meta.env.DEV ? '' : STRIPPED_API_URL;

const apiClient = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshInFlight: Promise<boolean> | null = null;

async function refreshCookieSession() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const response = await axios({
        url: `${API_URL}/api/auth/refresh`,
        method: 'POST',
        data: {},
        headers: { 'Content-Type': 'application/json', 'X-Auth-Transport': 'cookie' },
        withCredentials: true,
        timeout: 15000,
      });
      return response?.data?.success === true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

// Renova a sessão uma vez em 401. Nunca desloga sozinho: só o botão "Sair" encerra a sessão.
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const originalRequest = error?.config;
    const isAuthEndpoint = String(originalRequest?.url || '').includes('/auth/');
    if (status === 401 && originalRequest && !originalRequest.__retried && !isAuthEndpoint) {
      originalRequest.__retried = true;
      if (await refreshCookieSession()) return apiClient(originalRequest);
    }
    return Promise.reject(error);
  }
);

export default apiClient;
