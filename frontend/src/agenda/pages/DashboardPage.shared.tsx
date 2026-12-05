import { Card } from '@/design-system';

// --- Helpers Originais Mantidos ---

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export function monthLabel(d: Date) {
  const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function weekOfMonthUTC(date: Date) {
  return Math.floor((date.getUTCDate() - 1) / 7) + 1;
}
// --- Novos Componentes de UI ---

export function DashboardCard({ title, subtitle, action, children, className = '' }: { title: string; subtitle?: string | React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card title={title} subtitle={subtitle} actions={action} padding="lg" className={`flex flex-col w-full min-w-0 ${className}`}>
      <div className="flex-1 w-full min-w-0">{children}</div>
    </Card>
  );
}
export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-32 w-full flex-col justify-center border-l-2 border-slate-200 pl-4" role="status">
      <p className="text-sm text-slate-600">{message}</p>
    </div>
  );
}
