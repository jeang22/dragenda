import { type InboxConversationStatus, type InboxMessage } from '@/agenda/services/agendaWhatsAppInbox.service';
import { Bot, User, Phone } from 'lucide-react';

export function fmtDateTime(iso?: string | null) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return String(iso);
  }
}
export function statusBadge(s: InboxConversationStatus) {
  const map = {
    handoff: { label: 'Aguardando Humano', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    in_progress: { label: 'Em Atendimento', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    closed: { label: 'Encerrado', color: 'bg-slate-100 text-slate-500 border-slate-200' },
    open: { label: 'Aberto', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  };
  const current = map[s] || map.open;
  return (
    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-widest ${current.color}`}>
      {current.label}
    </span>
  );
}
export function sourceIcon(source: InboxMessage['source']) {
  if (source === 'bot') return <Bot size={14} strokeWidth={2.5} />;
  if (source === 'human') return <User size={14} strokeWidth={2.5} />;
  return <Phone size={14} strokeWidth={2.5} />;
}
