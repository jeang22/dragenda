import axios from 'axios';
import { getAuthToken } from '@/services/authStorage';

// Same origin when unset (Vite proxy in dev, nginx in prod), like services/apiClient.ts.
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const agendaApi = axios.create({
  baseURL: `${API_BASE_URL}/api/agenda`,
  headers: {
    'Content-Type': 'application/json',
  },
});

agendaApi.interceptors.request.use(
  (config) => {
    const token = getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

agendaApi.interceptors.response.use(
  (response) => {
    const data: any = response?.data;
    const isObject = !!data && typeof data === 'object' && !Array.isArray(data);
    const looksLikeErrorEnvelope =
      isObject &&
      (data.httpError !== undefined ||
        data.httpStatus !== undefined ||
        data.httpStatusText !== undefined ||
        data.success === false);

    const code = Number(isObject ? data.code : NaN);
    if (looksLikeErrorEnvelope && Number.isFinite(code) && code >= 400) {
      const normalizedError: any = new Error(data?.message || data?.error || 'Erro na API');
      normalizedError.response = { status: code, data };
      normalizedError.isAxiosError = true;
      return Promise.reject(normalizedError);
    }

    return response;
  },
  (error) => {
    return Promise.reject(error);
  }
);
