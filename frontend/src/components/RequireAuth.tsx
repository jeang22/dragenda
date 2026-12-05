import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { clearSession } from '@/services/authService';
import { PRODUCT } from '@/config/product';

function AuthFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
      <div className="animate-pulse text-center">
        <p className="text-sm uppercase tracking-[0.4em] text-white/60">{PRODUCT.name}</p>
        <p className="text-lg font-semibold">Validando sessão...</p>
      </div>
    </div>
  );
}

type RequireAuthProps = {
  children: ReactNode;
  allowedRoles?: string[];
  requireCompany?: boolean;
};

function loginHref(pathname: string, search: string, hash: string) {
  const next = `${pathname}${search}${hash}`;
  // O login só aceita `next` que aponte para dentro do painel.
  if (next.startsWith(`${PRODUCT.basePath}/`)) {
    return `${PRODUCT.loginPath}?next=${encodeURIComponent(next)}`;
  }
  return PRODUCT.loginPath;
}

export function RequireAuth({ children, allowedRoles, requireCompany }: RequireAuthProps) {
  const { currentUser, isLoggedIn, isBootstrapped } = useAuth();
  const location = useLocation();

  if (!isBootstrapped) {
    return <AuthFallback />;
  }

  if (!isLoggedIn || !currentUser) {
    return <Navigate to={loginHref(location.pathname, location.search, location.hash)} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    // Perfil sem permissão para este painel: encerra a sessão e volta ao login.
    clearSession();
    window.location.href = PRODUCT.loginPath;
    return <AuthFallback />;
  }

  if (requireCompany) {
    const companyId = String((currentUser as any)?.company || '').trim();
    if (!companyId) {
      return <Navigate to={loginHref(location.pathname, location.search, location.hash)} replace />;
    }
  }
  return <>{children}</>;
}
