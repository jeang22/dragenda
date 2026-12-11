import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Instagram } from 'lucide-react';

import { getAgendaKanban, KANBAN_STAGES, setAgendaKanbanStage, type KanbanCard, type KanbanStage } from '@/agenda/services/agendaWhatsAppInbox.service';
import { PRODUCT } from '@/config/product';
import { formatBRL } from '@/agenda/services/agendaQuotes.service';

// 10 etapas não cabem lado a lado: o quadro mostra 4 fases e a etapa exata vai no cartão.
const PHASES: Array<{ label: string; stages: KanbanStage[] }> = [
  { label: 'Entrada', stages: ['novo', 'coletando_dados'] },
  { label: 'Orçamento', stages: ['aguardando_orcamento', 'orcamento_enviado', 'negociando'] },
  { label: 'Agendamento', stages: ['aguardando_sinal', 'agendado', 'em_andamento'] },
  { label: 'Encerrado', stages: ['concluido', 'perdido'] },
];
const STAGE_LABEL = Object.fromEntries(KANBAN_STAGES) as Record<KanbanStage, string>;

function idleFor(iso: string) {
  const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / 1440)} d`;
}

export function KanbanPage() {
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await getAgendaKanban();
      setCards(res.cards);
      setEnabled(res.enabled);
    } catch {
      toast.error('Falha ao carregar o quadro');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => window.clearInterval(timer);
  }, [load]);

  const move = async (id: string, stage: KanbanStage) => {
    const card = cards.find((c) => c.id === id);
    if (!card || card.stage === stage) return;
    let reason: string | undefined;
    if (stage === 'perdido') {
      const answer = window.prompt('Motivo da perda (opcional):', '');
      if (answer === null) return;
      reason = answer.trim().slice(0, 300) || undefined;
    }
    setCards((cur) => cur.map((c) => (c.id === id ? { ...c, stage, stageChangedAt: new Date().toISOString(), lostReason: reason ?? null } : c)));
    try {
      await setAgendaKanbanStage(id, stage, reason);
    } catch {
      toast.error('Falha ao mover o card');
      void load();
    }
  };

  if (loading) return <p className="p-6 text-sm text-slate-500">Carregando quadro...</p>;
  if (!enabled) {
    return (
      <p className="p-6 text-sm text-slate-600">
        O quadro está desligado. Ative em <Link className="underline" to={`${PRODUCT.basePath}/configuracoes`}>Configurações</Link>, em “Como você cobra”.
      </p>
    );
  }

  return (
    <div className="p-4 md:p-6">
      <h1 className="text-2xl font-bold text-slate-900 mb-4">Quadro de atendimento</h1>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3 items-start">
        {PHASES.map(({ label, stages }) => {
          const list = cards.filter((c) => stages.includes(c.stage));
          return (
            <section
              key={label}
              aria-label={label}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/plain');
                // Soltar na mesma fase não muda nada; em outra, vai para a 1ª etapa dela.
                if (!stages.includes(cards.find((c) => c.id === id)?.stage as KanbanStage)) void move(id, stages[0]);
              }}
              className="min-w-0 rounded-xl border border-slate-200 bg-slate-100/70 p-2 min-h-[240px]"
            >
              <h2 className="px-1 py-1 text-sm font-semibold text-slate-700 flex justify-between">
                {label} <span className="text-slate-400">{list.length}</span>
              </h2>
              <ul className="space-y-2">
                {list.map((c) => (
                  <li
                    key={c.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}
                    className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5 cursor-grab"
                  >
                    <Link to={`${PRODUCT.basePath}/conversas?c=${c.id}`} className="block text-sm font-semibold text-slate-900 truncate hover:underline">
                      {c.channel === 'instagram' && <Instagram size={14} className="inline mr-1 -mt-0.5 text-pink-600" aria-label="Instagram" />}
                      {c.customerName || c.displayName || c.phone}
                    </Link>
                    <p className="text-xs text-slate-500 line-clamp-2">{c.lastMessagePreview || 'Sem mensagens'}</p>
                    <div className="flex flex-wrap gap-1 text-[11px]">
                      <span className={`rounded px-1.5 py-0.5 font-medium ${c.stage === 'perdido' ? 'bg-rose-100 text-rose-700' : 'bg-indigo-50 text-indigo-700'}`}>{STAGE_LABEL[c.stage]}</span>
                      {c.status === 'handoff' && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">Precisa de humano</span>}
                      {c.quote?.totalPriceCents ? (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                          {formatBRL(c.quote.totalPriceCents)}{c.quote.sessions && c.quote.sessions > 1 ? ` · ${c.quote.sessions} sessões` : ''}
                        </span>
                      ) : c.quote ? <span className="rounded bg-violet-50 px-1.5 py-0.5 text-violet-700">Orçamento</span> : null}
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                        {c.lastDirection === 'in' ? 'Vez do estúdio' : 'Vez do cliente'}
                      </span>
                      <span className="px-1 py-0.5 text-slate-400">{idleFor(c.stageChangedAt)}</span>
                    </div>
                    {c.lostReason && <p className="text-[11px] text-rose-600">{c.lostReason}</p>}
                    <select
                      aria-label={`Mover ${c.customerName || c.phone}`}
                      value={c.stage}
                      onChange={(e) => void move(c.id, e.target.value as KanbanStage)}
                      className="w-full rounded-md border border-slate-200 bg-white text-xs py-1"
                    >
                      {KANBAN_STAGES.map(([value, text]) => (
                        <option key={value} value={value}>{text}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
