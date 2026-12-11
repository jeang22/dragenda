import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MessageCircle, RefreshCw, Send, XCircle, ArrowLeftRight, Loader2, MessageSquare, Search, CheckCircle2, Clock, ChevronDown, Instagram } from 'lucide-react';

import {
  closeAgendaWhatsAppInboxConversation,
  getAgendaWhatsAppInboxMessages,
  listAgendaWhatsAppInboxConversations,
  returnBotAgendaWhatsAppInboxConversation,
  sendAgendaWhatsAppInboxMessage,
  type InboxConversation,
  type InboxConversationStatus,
  type InboxMessage,
} from '@/agenda/services/agendaWhatsAppInbox.service';
import { fmtDateTime, sourceIcon, statusBadge } from './WhatsAppInboxPage.shared';
import { QuotePanel } from '@/agenda/components/QuotePanel';

export function WhatsAppInboxPage({ embedded = false }: { embedded?: boolean }) {
  // ?c=<id> vem do quadro: abre a conversa mesmo que esteja fora do filtro.
  const linkedId = new URLSearchParams(window.location.search).get('c');
  const [status, setStatus] = useState<InboxConversationStatus>('handoff');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(linkedId);

  const [thread, setThread] = useState<{ conversation: InboxConversation; messages: InboxMessage[] } | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const pollRef = useRef<number | null>(null);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return conversations.find((c) => c.id === selectedId) || (thread?.conversation.id === selectedId ? thread.conversation : null);
  }, [conversations, selectedId, thread]);

  const visible = useMemo(() => {
    const digits = searchTerm.replace(/\D/g, '');
    const term = searchTerm.trim().toLowerCase().replace(/^@/, '');
    if (!term) return conversations;
    return conversations.filter((c) => (digits && c.phone.includes(digits)) || String(c.displayName || '').toLowerCase().includes(term));
  }, [conversations, searchTerm]);

  async function refreshList(opts?: { keepSelection?: boolean }) {
    setLoadingList(true);
    try {
      const res = await listAgendaWhatsAppInboxConversations({ status, limit: 60 });
      setConversations(res.conversations || []);
      if (linkedId && selectedId === linkedId) return;
      if (!opts?.keepSelection) {
        const first = (res.conversations || [])[0];
        if (first?.id) setSelectedId(first.id);
      } else if (selectedId) {
        const still = (res.conversations || []).some((c) => c.id === selectedId);
        if (!still) setSelectedId((res.conversations || [])[0]?.id || null);
      }
    } catch (e: any) {
      toast.error('Falha ao sincronizar conversas');
    } finally {
      setLoadingList(false);
    }
  }

  async function openThread(conversationId: string) {
    setSelectedId(conversationId);
    setLoadingThread(true);
    try {
      const res = await getAgendaWhatsAppInboxMessages(conversationId, 200);
      setThread({ conversation: res.conversation, messages: res.messages || [] });
    } catch (e: any) {
      toast.error('Erro ao carregar chat');
      setThread(null);
    } finally {
      setLoadingThread(false);
    }
  }

  async function send() {
    if (!thread?.conversation?.id) return;
    const text = String(draft || '').trim();
    if (!text) return;
    setSending(true);
    try {
      const res = await sendAgendaWhatsAppInboxMessage(thread.conversation.id, text);
      setDraft('');
      setThread((prev) => {
        if (!prev || prev.conversation.id !== res.conversation.id) return prev;
        return { conversation: res.conversation, messages: [...prev.messages, res.message] };
      });
      await refreshList({ keepSelection: true });
    } catch (e: any) {
      toast.error('Falha ao enviar mensagem');
    } finally {
      setSending(false);
    }
  }

  async function closeConversation() {
    if (!thread?.conversation?.id) return;
    try {
      const res = await closeAgendaWhatsAppInboxConversation(thread.conversation.id);
      setThread((prev) => (prev ? { ...prev, conversation: res.conversation } : prev));
      await refreshList({ keepSelection: true });
      toast.success('Conversa encerrada com sucesso');
    } catch (e: any) {
      toast.error('Falha ao encerrar');
    }
  }

  async function returnBot() {
    if (!thread?.conversation?.id) return;
    try {
      const res = await returnBotAgendaWhatsAppInboxConversation(thread.conversation.id);
      setThread((prev) => (prev ? { ...prev, conversation: res.conversation } : prev));
      await refreshList({ keepSelection: true });
      toast.success('IA reativada para este cliente');
    } catch (e: any) {
      toast.error('Falha ao reativar IA');
    }
  }

  useEffect(() => { void refreshList({ keepSelection: false }); }, [status]);

  useEffect(() => {
    if (!selectedId) { setThread(null); return; }
    void openThread(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => {
      void refreshList({ keepSelection: true });
      if (selectedId) void openThread(selectedId);
    }, 5000);
    return () => { if (pollRef.current) window.clearInterval(pollRef.current); pollRef.current = null; };
  }, [status, selectedId]);

  return (
    <div className={`w-full min-h-[100dvh] bg-slate-50 font-sans animate-in fade-in duration-700 ${embedded ? '' : 'p-6 md:p-8'}`}>
      
      {!embedded && (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="flex flex-col">
            <h1 className="text-3xl md:text-4xl font-black tracking-tighter text-slate-900 leading-none mb-2">Omnichannel</h1>
            <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Inbox unificado e atendimento humano</p>
          </div>

          <div className="flex items-center gap-3 bg-white p-2 rounded-[24px] shadow-sm border border-slate-200/80">
            <div className="relative">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="h-12 pl-4 pr-10 rounded-2xl bg-slate-50 border-none text-xs font-black uppercase tracking-widest text-slate-700 focus:ring-4 focus:ring-indigo-500/10 appearance-none cursor-pointer"
              >
                <option value="handoff">Aguardando Humano</option>
                <option value="in_progress">Em Atendimento</option>
                <option value="open">Todos Abertos</option>
                <option value="closed">Histórico Encerrado</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            </div>
            <button
              onClick={() => void refreshList({ keepSelection: true })}
              disabled={loadingList}
              className="h-12 w-12 flex items-center justify-center rounded-2xl bg-slate-900 text-white shadow-lg shadow-slate-900/20 active:scale-95 transition-all"
            >
              <RefreshCw size={20} className={loadingList ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-200px)] min-h-[600px] w-full">
        
        {/* === COLUNA ESQUERDA: LISTAGEM === */}
        <div className="lg:col-span-4 bg-white rounded-[32px] border border-slate-200/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between shrink-0">
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-900 flex items-center gap-2">
              <MessageSquare size={16} className="text-indigo-600" /> Conversas
            </h3>
            <span className="bg-white border border-slate-200 px-2 py-1 rounded-lg text-[10px] font-black text-slate-400 uppercase">{conversations.length}</span>
          </div>

          <div className="p-4 border-b border-slate-50 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300" size={16} />
              <input 
                type="text" 
                placeholder="Buscar por número..." 
                className="w-full h-10 bg-slate-50 border-none rounded-xl pl-10 text-xs font-bold focus:ring-4 focus:ring-indigo-500/10 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-slate-50">
            {visible.length > 0 ? visible.map((c) => {
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  onClick={() => void setSelectedId(c.id)}
                  className={`w-full text-left p-6 transition-all duration-300 relative group
                    ${active ? 'bg-indigo-50/30' : 'hover:bg-slate-50'}
                  `}
                >
                  {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-10 bg-indigo-600 rounded-r-full shadow-[0_0_8px_rgba(79,70,229,0.4)]" />}
                  
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <span className="flex items-center gap-1.5 min-w-0 font-black text-slate-900 tracking-tight text-base tabular-nums">
                      {c.channel === 'instagram' && <Instagram size={16} className="shrink-0 text-pink-600" aria-label="Instagram" />}
                      <span className="truncate">{c.displayName || c.phone}</span>
                    </span>
                    {statusBadge(c.status)}
                  </div>
                  
                  <p className="text-xs font-medium text-slate-500 line-clamp-2 leading-relaxed mb-3">
                    {c.lastMessagePreview || 'Nenhuma mensagem recente...'}
                  </p>
                  
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-300">
                    <Clock size={12} /> {fmtDateTime(c.lastMessageAt || null)}
                  </div>
                </button>
              );
            }) : (
              <div className="p-12 text-center">
                 <div className="w-16 h-16 rounded-[24px] bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-200">
                   <MessageCircle size={32} />
                 </div>
                 <p className="text-xs font-black uppercase tracking-widest text-slate-400">Caixa de entrada vazia</p>
              </div>
            )}
          </div>
        </div>

        {/* === COLUNA DIREITA: THREAD === */}
        <div className="lg:col-span-8 bg-white rounded-[32px] border border-slate-200/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden flex flex-col">
          
          <header className="px-8 py-6 border-b border-slate-100 flex items-center justify-between gap-6 bg-white shrink-0">
            <div className="min-w-0">
              <h2 className="text-xl font-black text-slate-900 tracking-tighter truncate leading-none mb-1">
                {selected ? selected.displayName || selected.phone : 'Central de Mensagens'}
              </h2>
              <div className="flex items-center gap-2">
                {selected ? (
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Ativo via {selected.channel === 'instagram' ? 'Instagram' : 'WhatsApp'}</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">Selecione uma conversa para iniciar</span>
                )}
              </div>
            </div>

            {selected && (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => void returnBot()}
                  disabled={!thread?.conversation?.id}
                  className="h-11 px-6 rounded-[18px] border-2 border-slate-100 bg-white text-slate-600 text-xs font-black uppercase tracking-widest transition-all hover:border-indigo-600 hover:text-indigo-600 active:scale-95 disabled:opacity-50 flex items-center gap-2"
                  title="Devolver para a IA"
                >
                  <ArrowLeftRight size={16} /> <span className="hidden sm:inline">IA Atender</span>
                </button>

                <button
                  onClick={() => void closeConversation()}
                  disabled={!thread?.conversation?.id}
                  className="h-11 px-6 rounded-[18px] bg-rose-50 text-rose-600 border-2 border-rose-100 text-xs font-black uppercase tracking-widest transition-all hover:bg-rose-500 hover:text-white hover:border-rose-500 active:scale-95 disabled:opacity-50 flex items-center gap-2"
                >
                  <XCircle size={16} /> <span className="hidden sm:inline">Encerrar</span>
                </button>
              </div>
            )}
          </header>

          {thread?.conversation?.id && <QuotePanel conversationId={thread.conversation.id} />}

          <div className="flex-1 p-6 md:p-8 overflow-y-auto bg-slate-50/50 custom-scrollbar flex flex-col-reverse">
             <div className="space-y-6">
                {loadingThread ? (
                  <div className="flex flex-col items-center justify-center py-20 gap-4">
                     <Loader2 size={32} className="animate-spin text-indigo-600" />
                     <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Carregando histórico...</span>
                  </div>
                ) : thread ? thread.messages.map((m) => {
                  const isOut = m.direction === 'out';
                  return (
                    <div key={m.id} className={`flex ${isOut ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2 duration-300`}>
                      <div className={`max-w-[75%] flex flex-col ${isOut ? 'items-end' : 'items-start'}`}>
                        <div className={`flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.15em] mb-1.5 ${isOut ? 'flex-row-reverse text-slate-400' : 'text-indigo-500'}`}>
                          <span className="flex items-center gap-1">
                            {sourceIcon(m.source)} {m.source === 'bot' ? 'Inteligência Artificial' : m.source === 'human' ? 'Atendente VIA' : 'Cliente'}
                          </span>
                          <span className="opacity-40">•</span>
                          <span>{fmtDateTime(m.createdAt)}</span>
                        </div>
                        <div
                          className={`rounded-[24px] px-6 py-4 shadow-sm text-sm font-medium leading-relaxed border
                            ${isOut ? 'bg-slate-900 text-white border-slate-900 rounded-tr-sm shadow-xl shadow-slate-900/10' : 'bg-white text-slate-800 border-slate-200 rounded-tl-sm'}
                          `}
                        >
                          <div className="whitespace-pre-wrap">{m.text}</div>
                        </div>
                      </div>
                    </div>
                  );
                }) : !loadingThread && (
                  <div className="py-20 text-center opacity-40">
                     <MessageSquare size={48} className="mx-auto mb-4" />
                     <p className="text-sm font-bold uppercase tracking-widest">Nenhuma conversa selecionada</p>
                  </div>
                )}
             </div>
          </div>

          {selected && (
            <div className="p-6 md:p-8 bg-white border-t border-slate-100 shadow-[0_-10px_40px_rgba(0,0,0,0.02)]">
              {(selected.replyWindow === 'human_only' || selected.replyWindow === 'closed') && (
                <p role="status" className="mb-3 rounded-xl bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
                  {selected.replyWindow === 'closed'
                    ? 'Fora da janela do Instagram: o cliente precisa mandar mensagem primeiro.'
                    : 'Passou de 24h: no Instagram só dá para responder como atendente humano até 7 dias depois da última mensagem.'}
                </p>
              )}
              <div className="flex items-end gap-3 w-full">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Escreva sua resposta humana aqui..."
                  rows={2}
                  className="flex-1 min-h-[56px] max-h-[200px] resize-none rounded-[24px] border border-slate-200 bg-slate-50 px-6 py-4 text-sm font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:bg-white transition-all shadow-inner"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <button
                  onClick={() => void send()}
                  disabled={sending || !thread?.conversation?.id || !draft.trim() || selected.replyWindow === 'closed'}
                  className="h-14 w-14 shrink-0 rounded-[22px] bg-slate-900 text-white flex items-center justify-center shadow-xl shadow-slate-900/20 active:scale-90 transition-all hover:bg-indigo-600 hover:shadow-indigo-600/20 disabled:opacity-30"
                >
                  {sending ? <Loader2 size={24} className="animate-spin" /> : <Send size={24} strokeWidth={2.5} />}
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between px-2">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-300">
                  <CheckCircle2 size={12} className="text-indigo-400" /> Atendimento VIA Protegido
                </div>
                <div className="text-[10px] font-bold text-slate-400">Pressione <kbd className="bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">⌘ + Enter</kbd> para enviar</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default WhatsAppInboxPage;