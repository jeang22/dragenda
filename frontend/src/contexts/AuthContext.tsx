import { createContext, useContext, type ReactNode } from 'react';
import { useAppAuth } from '@/hooks/useAppAuth';

const AuthContext = createContext<ReturnType<typeof useAppAuth> | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useAppAuth();
  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return context;
}
