import { lazy } from 'react';
import { PRODUCT } from '@/config/product';
import type { RouteObject } from 'react-router-dom';
import { RequireAuth } from '@/components/RequireAuth';
import { AgendaLayout } from './layouts/AgendaLayout';
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AgendaPage = lazy(() => import('./pages/AgendaPage').then((m) => ({ default: m.AgendaPage })));
const QueuePage = lazy(() => import('./pages/QueuePage').then((m) => ({ default: m.QueuePage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const ProfessionalsPage = lazy(() => import('./pages/ProfessionalsPage').then((m) => ({ default: m.ProfessionalsPage })));
const ClientsPage = lazy(() => import('./pages/ClientsPage').then((m) => ({ default: m.ClientsPage })));
const MarketingPage = lazy(() => import('./pages/MarketingPage').then((m) => ({ default: m.MarketingPage })));
const StockPage = lazy(() => import('./pages/StockPage').then((m) => ({ default: m.StockPage })));
const AttendancesPage = lazy(() => import('./pages/AttendancesPage').then((m) => ({ default: m.AttendancesPage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const SurveysPage = lazy(() => import('./pages/SurveysPage').then((m) => ({ default: m.SurveysPage })));
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const WhatsAppPage = lazy(() => import('./pages/WhatsAppPage').then((m) => ({ default: m.WhatsAppPage })));
const WhatsAppInboxPage = lazy(() => import('@/agenda/pages/WhatsAppInboxPage').then((m) => ({ default: m.WhatsAppInboxPage })));
const KanbanPage = lazy(() => import('./pages/KanbanPage').then((m) => ({ default: m.KanbanPage })));
const ConfiguracoesPage = lazy(() => import('./pages/ConfiguracoesPage').then((m) => ({ default: m.ConfiguracoesPage })));
const CouponsPage = lazy(() => import('./pages/CouponsPage').then((m) => ({ default: m.CouponsPage })));
const TotemsListPage = lazy(() => import('./pages/TotemsListPage').then((m) => ({ default: m.TotemsListPage })));
const TotemCreatePage = lazy(() => import('./pages/TotemCreatePage').then((m) => ({ default: m.TotemCreatePage })));
const TotemIdlePage = lazy(() => import('./pages/TotemIdlePage').then((m) => ({ default: m.TotemIdlePage })));
const TotemEditorPage = lazy(() => import('./pages/TotemEditorPage').then((m) => ({ default: m.TotemEditorPage })));
const AgendaSitePage = lazy(() => import('./pages/AgendaSitePage').then((m) => ({ default: m.AgendaSitePage })));
const AgendaSubscriptionClubPage = lazy(() => import('./pages/AgendaSubscriptionClubPage').then((m) => ({ default: m.AgendaSubscriptionClubPage })));
const PagamentosPage = lazy(() => import('./pages/PagamentosPage').then((m) => ({ default: m.PagamentosPage })));
const RelatoriosPage = lazy(() => import('./pages/RelatoriosPage').then((m) => ({ default: m.RelatoriosPage })));
const PlanoPage = lazy(() => import('@/pages/PlanoPage').then((m) => ({ default: m.PlanoPage })));

export const agendaRoutes: RouteObject[] = [
  {
    path: PRODUCT.basePath,
    element: (
      <RequireAuth
        allowedRoles={[
          'admin',
          'company_admin',
          'company_operator',
          'master_admin',
          'superadmin',
        ]}
      >
        <AgendaLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'agenda', element: <AgendaPage /> },
      { path: 'fila', element: <QueuePage /> },
      { path: 'servicos', element: <ServicesPage /> },
      { path: 'profissionais', element: <ProfessionalsPage /> },
      { path: 'clientes', element: <ClientsPage /> },
      { path: 'marketing', element: <MarketingPage /> },
      { path: 'conversas', element: <WhatsAppInboxPage /> },
      { path: 'quadro', element: <KanbanPage /> },
      { path: 'whatsapp', element: <WhatsAppPage /> },
      { path: 'site', element: <AgendaSitePage /> },
      { path: 'clube', element: <AgendaSubscriptionClubPage /> },
      { path: 'pagamentos', element: <PagamentosPage /> },
      { path: 'plano', element: <PlanoPage /> },
      { path: 'relatorios', element: <RelatoriosPage /> },
      { path: 'atendimento', element: <AttendancesPage /> },
      { path: 'totens', element: <TotemsListPage /> },
      { path: 'totens/new', element: <TotemCreatePage /> },
      { path: 'totens/:totemId/idle', element: <TotemIdlePage /> },
      { path: 'totens/:totemId/pages', element: <TotemEditorPage /> },
      { path: 'estoque', element: <StockPage /> },
      { path: 'financeiro', element: <FinancePage /> },
      { path: 'comissoes', element: <FinancePage /> },
      { path: 'cupons', element: <CouponsPage /> },
      { path: 'pesquisas', element: <SurveysPage /> },
      { path: 'usuarios', element: <UsersPage /> },
      { path: 'configuracoes', element: <ConfiguracoesPage /> },
    ],
  },
];
