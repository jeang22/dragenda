import React, { createContext, useMemo, useContext } from 'react';
import { TotemRuntimeContextValue } from './TotemRuntimeContext.types';

export const TotemRuntimeContext = createContext<TotemRuntimeContextValue | null>(null);
export function TotemRuntimeStaticProvider(params: {
  children: React.ReactNode;
  companyId: string;
  totemSlug?: string;
  pages?: any[];
  totemConfig?: any;
}) {
  const normalizedCompanyId = String(params.companyId || '').trim();
  const normalizedSlug = String(params.totemSlug || '').trim();
  const pages = Array.isArray(params.pages) ? params.pages : [];

  const value = useMemo<TotemRuntimeContextValue>(
    () => ({
      loading: false,
      error: null,
      pages,
      totemConfig: params.totemConfig ?? null,
      companyId: normalizedCompanyId,
      totemSlug: normalizedSlug,
    }),
    [pages, params.totemConfig, normalizedCompanyId, normalizedSlug]
  );

  return <TotemRuntimeContext.Provider value={value}>{params.children}</TotemRuntimeContext.Provider>;
}
export function useTotemRuntime() {
  const ctx = useContext(TotemRuntimeContext);
  if (!ctx) {
    throw new Error('useTotemRuntime deve ser usado dentro de TotemRuntimeProvider');
  }
  return ctx;
}
