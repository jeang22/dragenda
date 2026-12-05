import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PRODUCT } from '@/config/product';
import { agendaRoutes } from '@/agenda/router';
import { LoginPage } from '@/pages/LoginPage';
import { SignupPage } from '@/pages/SignupPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import PublicSitePage from '@/pages/PublicSitePage';
import { AgendaPublicReviewPage } from '@/pages/AgendaPublicReviewPage';
import { AgendaGoogleReviewPage } from '@/pages/AgendaGoogleReviewPage';
import { totemRoutes } from '@/totem/router';
import { LEGAL } from '@/config/legal';
import { LegalPage } from '@/pages/legal/LegalPage';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to={PRODUCT.basePath} replace /> },

  // Páginas legais (públicas)
  { path: LEGAL.paths.privacidade, element: <LegalPage doc="privacidade" /> },
  { path: LEGAL.paths.termos, element: <LegalPage doc="termos" /> },
  { path: LEGAL.paths.reembolso, element: <LegalPage doc="reembolso" /> },

  // Autenticação
  { path: PRODUCT.loginPath, element: <LoginPage /> },
  { path: PRODUCT.signupPath, element: <SignupPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },

  // Site público de reservas (o perfil vem da empresa; aliases mantêm links antigos)
  ...['/agenda/:companyId', '/agendar/:companyId', '/barber/:companyId', '/barbearia/:companyId', '/studio/:companyId'].map((path) => ({
    path,
    element: <PublicSitePage />,
  })),
  { path: '/agenda-review/:companyId/avaliar', element: <AgendaPublicReviewPage /> },
  { path: '/agenda-review/:companyId/google', element: <AgendaGoogleReviewPage /> },

  // Painel (protegido por RequireAuth)
  ...agendaRoutes,

  // Totem de autoatendimento (ativação, idle, check-in, agendamento, avaliação)
  ...totemRoutes,

  { path: '*', element: <Navigate to={PRODUCT.basePath} replace /> },
]);
