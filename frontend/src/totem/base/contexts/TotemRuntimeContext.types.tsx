import React from 'react';

export type TotemRuntimeContextValue = {
  loading: boolean;
  error: string | null;
  pages: any[];
  totemConfig: any;
  queueConfig?: any;
  services?: any[];
  ticketTypes?: any[];
  rooms?: any[];
  groups?: any[];
  companyId?: string;
  totemSlug?: string;
};
export type TotemRuntimeProviderProps = {
  children: React.ReactNode;
  companyId: string;
  totemSlug: string;
  authHeaders?: Record<string, string>;
  useSecureSlugEndpoint?: boolean;
  refreshIntervalMs?: number;
};
