import { AxiosRequestConfig } from 'axios';

export type ApiCallOptions<T = unknown> = {
  endpoint: string;
  method?: AxiosRequestConfig['method'];
  data?: unknown;
  headers?: Record<string, string>;
  params?: Record<string, unknown>;
  timeout?: number;
  signal?: AbortSignal;
  useCache?: boolean;
  retry?: boolean;
  maxRetries?: number;
  isFormData?: boolean;
};
export type ApiMockHandler = (params: ApiCallOptions) => Promise<unknown> | unknown | undefined;
