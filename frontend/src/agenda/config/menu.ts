import {
  Boxes,
  Briefcase,
  Calendar,
  ClipboardCheck,
  CreditCard,
  DollarSign,
  FileText,
  Globe,
  LayoutDashboard,
  ListOrdered,
  Megaphone,
  MessageCircle,
  MonitorSmartphone,
  Percent,
  Settings,
  Shield,
  Sparkles,
  SquareKanban,
  Star,
  TicketPercent,
  UserRound,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AgendaMenuSection } from '../types';
import type { AgendaProfile, AgendaProfileKey } from '../profile/profiles';
import { IconBeard, IconChair, IconRazor, IconScissors } from '../ui/barberIcons';
import { PRODUCT } from '@/config/product';

// Ícones que mudam por perfil (identidade visual); os demais são comuns.
const PROFILE_ICONS: Record<
  AgendaProfileKey,
  { dashboard: LucideIcon; services: LucideIcon; professionals: LucideIcon; clients: LucideIcon; team: LucideIcon }
> = {
  agenda: { dashboard: LayoutDashboard, services: Briefcase, professionals: Users, clients: Users, team: Shield },
  studio: { dashboard: LayoutDashboard, services: Sparkles, professionals: UserRound, clients: Users, team: Users },
  tatuagem: { dashboard: LayoutDashboard, services: Sparkles, professionals: UserRound, clients: Users, team: Users },
  barbearia: { dashboard: IconChair, services: IconScissors, professionals: IconBeard, clients: Shield, team: IconRazor },
};

/** Menu do painel, com nomenclatura e ícones do perfil da empresa. */
export function buildAgendaMenu(profile: AgendaProfile): AgendaMenuSection[] {
  const base = PRODUCT.basePath;
  const t = profile.terms;
  const icon = PROFILE_ICONS[profile.key];

  return [
    {
      id: 'main',
      label: '',
      items: [
        { id: 'dashboard', label: t.menuDashboard, path: base, icon: icon.dashboard, module: 'dashboard' },
        { id: 'agenda', label: t.menuAgenda, path: `${base}/agenda`, icon: Calendar, module: 'agenda' },
      ],
    },
    {
      id: 'cadastros',
      label: 'Cadastros',
      items: [
        { id: 'servicos', label: t.menuServices, path: `${base}/servicos`, icon: icon.services, module: 'servicos' },
        { id: 'profissionais', label: t.menuProfessionals, path: `${base}/profissionais`, icon: icon.professionals, module: 'profissionais' },
        { id: 'clientes', label: t.menuClients, path: `${base}/clientes`, icon: icon.clients, module: 'clientes' },
      ],
    },
    {
      id: 'operacao',
      label: 'Operação',
      items: [
        { id: 'fila', label: 'Fila', path: `${base}/fila`, icon: ListOrdered, module: 'fila' },
        { id: 'atendimento', label: 'Atendimento', path: `${base}/atendimento`, icon: ClipboardCheck, module: 'atendimento' },
        { id: 'conversas', label: 'Conversas', path: `${base}/conversas`, icon: MessageCircle, module: 'conversas' },
        { id: 'quadro', label: 'Quadro', path: `${base}/quadro`, icon: SquareKanban, module: 'conversas' },
        { id: 'totens', label: 'Totens', path: `${base}/totens`, icon: MonitorSmartphone, module: 'totens' },
        { id: 'marketing', label: 'Marketing', path: `${base}/marketing`, icon: Megaphone, module: 'marketing' },
        { id: 'whatsapp', label: 'WhatsApp', path: `${base}/whatsapp`, icon: MessageCircle, module: 'whatsapp' },
        { id: 'site', label: 'Site de Agendamento', path: `${base}/site`, icon: Globe, module: 'site' },
        { id: 'clube', label: 'Clube de Assinatura', path: `${base}/clube`, icon: Sparkles, module: 'clube' },
        { id: 'estoque', label: 'Estoque', path: `${base}/estoque`, icon: Boxes, module: 'estoque' },
        { id: 'financeiro', label: 'Financeiro', path: `${base}/financeiro`, icon: DollarSign, module: 'financeiro' },
        { id: 'comissoes', label: 'Comissões', path: `${base}/comissoes?tab=commissions`, icon: Percent, module: 'comissoes' },
        { id: 'pagamentos', label: 'Pagamentos', path: `${base}/pagamentos`, icon: CreditCard, module: 'pagamentos' },
        { id: 'relatorios', label: 'Relatórios', path: `${base}/relatorios`, icon: FileText, module: 'relatorios' },
        { id: 'cupons', label: 'Cupons', path: `${base}/marketing?tab=coupons`, icon: TicketPercent, module: 'cupons' },
        { id: 'pesquisas', label: 'Pesquisas', path: `${base}/pesquisas`, icon: Star, module: 'pesquisas' },
      ],
    },
    {
      id: 'acesso',
      label: 'Acesso',
      items: [
        { id: 'usuarios', label: t.menuTeam, path: `${base}/usuarios`, icon: icon.team, module: 'usuarios' },
        { id: 'plano', label: 'Plano', path: `${base}/plano`, icon: CreditCard, module: 'plano' },
        { id: 'configuracoes', label: 'Configurações', path: `${base}/configuracoes`, icon: Settings, module: 'configuracoes' },
      ],
    },
  ];
}
