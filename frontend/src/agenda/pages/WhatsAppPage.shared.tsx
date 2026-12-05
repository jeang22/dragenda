import { type ReactNode } from 'react';

// --- Componentes de UI Auxiliares ---

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`bg-white rounded-2xl border border-slate-200/60 shadow-sm w-full ${className}`}>
    {children}
  </div>
);
export const IconWrapper = ({ children, color = "blue" }: { children: ReactNode, color?: string }) => {
  const colors: Record<string, string> = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-rose-50 text-rose-600",
    amber: "bg-amber-50 text-amber-600",
    indigo: "bg-indigo-50 text-indigo-600",
  };
  return (
    <div className={`p-2 rounded-xl flex-shrink-0 ${colors[color]}`}>
      {children}
    </div>
  );
};
// --- Página Principal ---

export const DEFAULT_BOOKING_CONFIRMATION_TEMPLATE =
  'Agendamento confirmado! 🎉\n\nPerfeito, {{nome}} 👋\n\nSeu horário já está reservado em nossa agenda:\n\n📌 {{servico}}\n📅 {{data}}\n⏰ {{hora}}\n\nSe houver qualquer imprevisto, você pode reagendar ou cancelar por aqui.\nNos vemos em breve! 💙';
export const DEFAULT_BOOKING_CONFIRMATION_BATCH_TEMPLATE =
  '✨ Agendamento Confirmado ✨\n\n' +
  'Perfeito, {{nome}} 💖\n\n' +
  'Seus horários foram reservados com sucesso:\n\n' +
  '{{itens}}\n\n' +
  'Se surgir qualquer imprevisto, você pode reagendar ou cancelar respondendo aqui 💌\n\n' +
  'Estamos ansiosas para cuidar de você 🌸✨';
