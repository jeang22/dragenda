import { AxiosRequestConfig } from 'axios';

export class ApiError extends Error {
  status?: number;
  data?: unknown;
  endpoint?: string;
  method?: AxiosRequestConfig['method'];
  response?: { status?: number; data?: unknown };

  constructor(
    message: string,
    params: {
      status?: number;
      data?: unknown;
      endpoint?: string;
      method?: AxiosRequestConfig['method'];
      cause?: unknown;
    } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = params.status;
    this.data = params.data;
    this.endpoint = params.endpoint;
    this.method = params.method;
    this.response = { status: params.status, data: params.data };
    (this as any).cause = params.cause;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}
export const MAX_RETRIES = 2;
export const RETRY_DELAY = 1000;
export const isDev = import.meta.env.MODE === 'development';
export const CACHE_TTL = 60_000;
export function shouldTriggerAuthRequired(status?: number, backendMessage?: unknown): boolean {
  if (status === 401) return true;
  if (status !== 403) return false;
  const msg = String(backendMessage || '').toLowerCase();
  // Evita falso positivo de "sem permissão" (403) e foca nos casos de token.
  return msg.includes('token') && (msg.includes('inv') || msg.includes('expir') || msg.includes('invalid') || msg.includes('unauthor'));
}
export const getCacheKey = (endpoint: string, params?: Record<string, unknown>) =>
  `${endpoint}${params ? JSON.stringify(params) : ''}`;
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
