import { Suspense, lazy } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { TotemCompanyGateLayout } from '@/totem/base/layouts/TotemCompanyGateLayout';
import { MediaIdleScreen } from '@/totem/base/screens/Idle/MediaIdleScreen';
import { AndroidTotemDevLinkPage } from '@/totem/public/pages/AndroidTotemDevLinkPage';

const AgendaHomeScreen = lazy(() => import('@/totem/agenda/screens/HomeScreen').then((m: any) => ({ default: m.AgendaHomeScreen })));
const AgendaCheckInScreen = lazy(() => import('@/totem/agenda/screens/CheckInScreen').then((m: any) => ({ default: m.AgendaCheckInScreen })));
const AgendaBookingScreen = lazy(() => import('@/totem/agenda/screens/BookingScreen').then((m: any) => ({ default: m.AgendaBookingScreen })));
const AgendaReviewScreen = lazy(() => import('@/totem/agenda/screens/ReviewScreen').then((m: any) => ({ default: m.AgendaReviewScreen })));

const lazyScreen = (node: React.ReactNode) => <Suspense fallback={null}>{node}</Suspense>;

// Totem de autoatendimento do Studio Time. Qualquer perfil (agenda, barbearia, studio) usa a mesma experiência.
export const totemRoutes: RouteObject[] = [
  { path: '/dev/totem/:companyId/:totemSlug', element: <AndroidTotemDevLinkPage /> },
  {
    path: '/totem/:companyId/:totemSlug',
    element: <TotemCompanyGateLayout />,
    children: [
      { index: true, element: <Navigate to="agenda" replace /> },
      { path: 'welcome', element: <Navigate to="../agenda" replace /> },
      { path: 'menu', element: <Navigate to="../agenda" replace /> },
      { path: 'idle', element: <MediaIdleScreen /> },
      { path: 'agenda', element: lazyScreen(<AgendaHomeScreen />) },
      { path: 'agenda/checkin', element: lazyScreen(<AgendaCheckInScreen />) },
      { path: 'agenda/agendar', element: lazyScreen(<AgendaBookingScreen />) },
      { path: 'agenda/avaliar', element: lazyScreen(<AgendaReviewScreen />) },
    ],
  },
];
