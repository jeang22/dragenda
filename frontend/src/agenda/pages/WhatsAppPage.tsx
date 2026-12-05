import { useEffect, useMemo, useRef, useState } from 'react';
import { apiCall } from '@/utils/api';
import { toast } from 'sonner';

import {
  getAgendaWhatsAppTemplates,
  saveAgendaWhatsAppTemplates,
  type AgendaWhatsAppTemplates,
} from '@/agenda/services/agendaWhatsAppTemplates.service';
import {
  getAgendaWhatsAppMode,
  setAgendaWhatsAppMode,
  type AgendaWhatsAppMode,
} from '@/agenda/services/agendaWhatsAppMode.service';
import { T } from '@/agenda/profile/terms';
import { appLogger } from '@/utils/logger';
import { WhatsAppStatus } from './WhatsAppPage.types';
import { WhatsAppOutboxSection } from '@/agenda/components/WhatsAppOutboxSection';
import { Card, DEFAULT_BOOKING_CONFIRMATION_BATCH_TEMPLATE, DEFAULT_BOOKING_CONFIRMATION_TEMPLATE, IconWrapper } from './WhatsAppPage.shared';

export function WhatsAppPage() {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'connection' | 'templates' | 'attendant' | 'outbox'>('connection');
  const pollRef = useRef<number | null>(null);

  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesSaving, setTemplatesSaving] = useState(false);
  const [templatesDirty, setTemplatesDirty] = useState(false);
  const [templates, setTemplates] = useState<AgendaWhatsAppTemplates>({
    templates: {
      couponAfterReview: '',
      reviewLink: '',
      bookingConfirmation: '',
      bookingConfirmationBatch: '',
      bookingReminder: '',
      initialMessage: '',
      initialMessageBot: '',
      initialMessageAgent: '',

      botFollowUp15m: '',

      waitlistOffer: '',
      waitlistOfferNoReply: '',
      inactiveNoBooking: '',
      waitlistAutoReturnOffer: '',
    },
    bookingReminderMinutesBefore: 60,
    waitlistOfferTtlMinutes: 15,
    inactiveNoBookingDays: 15,
    inactiveNoBookingMode: 'fixed',
    waitlistAutoReturnMax: 3,
    autoMessagesEnabledByKey: {
      couponAfterReview: true,
      reviewLink: true,
      bookingConfirmation: true,
      bookingReminder: true,
      inactiveNoBooking: true,
      waitlistAutoReturnOffer: false,
    },
  });

  const [modeLoading, setModeLoading] = useState(false);
  const [modeSaving, setModeSaving] = useState(false);
  const [mode, setMode] = useState<AgendaWhatsAppMode>('bot');

  const isConnected = !!status?.connected;
  const provider = status?.provider || 'baileys';

  const statusLabel = useMemo(() => {
    if (!status) return 'Verificando...';
    if (status.connected) return 'Conectado';
    if (status.connection) return `Desconectado (${status.connection})`;
    return 'Desconectado';
  }, [status]);

  async function refresh() {
    const next = await apiCall<WhatsAppStatus>({ endpoint: '/whatsapp/status', method: 'GET', retry: true });
    setStatus(next);

    if (!next.connected && next.qrAvailable) {
      try {
        const qr = await apiCall<{ qrDataUrl?: string | null }>({ endpoint: '/whatsapp/qr', method: 'GET', retry: true });
        setQrDataUrl(qr.qrDataUrl ?? null);
      } catch {
        setQrDataUrl(null);
      }
    } else {
      setQrDataUrl(null);
    }
  }


  async function handleConnect() {
    setLoading(true);
    try {
      await apiCall({ endpoint: '/whatsapp/connect', method: 'POST', retry: true });
      await refresh();

      if (pollRef.current) window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(() => {
        refresh().catch(() => undefined);
      }, 2500);
    } finally {
      setLoading(false);
    }
  }

  async function handleDisconnect() {
    setLoading(true);
    try {
      await apiCall({ endpoint: '/whatsapp/disconnect', method: 'POST', retry: true });
      await refresh();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh().catch(() => undefined);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  async function loadTemplates() {
    setTemplatesLoading(true);
    try {
      const resp = await getAgendaWhatsAppTemplates();
      setTemplates({
        templates: {
          couponAfterReview: resp.templates?.couponAfterReview || '',
          reviewLink: resp.templates?.reviewLink || '',
          bookingConfirmation: resp.templates?.bookingConfirmation || '',
          bookingConfirmationBatch: (resp.templates as any)?.bookingConfirmationBatch || '',
          bookingReminder: resp.templates?.bookingReminder || '',
          initialMessage: resp.templates?.initialMessage || '',
          initialMessageBot: resp.templates?.initialMessageBot || resp.templates?.initialMessage || '',
          initialMessageAgent: resp.templates?.initialMessageAgent || resp.templates?.initialMessage || '',

          botFollowUp15m: (resp.templates as any)?.botFollowUp15m || '',

          waitlistOffer: (resp.templates as any)?.waitlistOffer || '',
          waitlistOfferNoReply: (resp.templates as any)?.waitlistOfferNoReply || '',
          inactiveNoBooking: resp.templates?.inactiveNoBooking || '',
          waitlistAutoReturnOffer: resp.templates?.waitlistAutoReturnOffer || '',
        },
        bookingReminderMinutesBefore: Number(resp.bookingReminderMinutesBefore || 60),
        waitlistOfferTtlMinutes: Number((resp as any).waitlistOfferTtlMinutes || 15),
        inactiveNoBookingDays: Number(resp.inactiveNoBookingDays || 15),
        inactiveNoBookingMode: resp.inactiveNoBookingMode === 'history' ? 'history' : 'fixed',
        waitlistAutoReturnMax: Number(resp.waitlistAutoReturnMax || 3),
        autoMessagesEnabledByKey: {
          couponAfterReview: resp.autoMessagesEnabledByKey?.couponAfterReview ?? true,
          reviewLink: resp.autoMessagesEnabledByKey?.reviewLink ?? true,
          bookingConfirmation: resp.autoMessagesEnabledByKey?.bookingConfirmation ?? true,
          bookingReminder: resp.autoMessagesEnabledByKey?.bookingReminder ?? true,
          inactiveNoBooking: resp.autoMessagesEnabledByKey?.inactiveNoBooking ?? true,
          waitlistAutoReturnOffer: resp.autoMessagesEnabledByKey?.waitlistAutoReturnOffer ?? false,
        },
      });
      setTemplatesDirty(false);
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Falha ao carregar templates'));
    } finally {
      setTemplatesLoading(false);
    }
  }

  async function saveTemplates() {
    setTemplatesSaving(true);
    try {
      const payload: AgendaWhatsAppTemplates = {
        templates: {
          couponAfterReview: String(templates.templates.couponAfterReview || ''),
          reviewLink: String(templates.templates.reviewLink || ''),
          bookingConfirmation: String(templates.templates.bookingConfirmation || ''),
          bookingConfirmationBatch: String((templates.templates as any).bookingConfirmationBatch || ''),
          bookingReminder: String(templates.templates.bookingReminder || ''),
          initialMessage: String(templates.templates.initialMessage || ''),
          initialMessageBot: String(templates.templates.initialMessageBot || ''),
          initialMessageAgent: String(templates.templates.initialMessageAgent || ''),

          botFollowUp15m: String((templates.templates as any).botFollowUp15m || ''),

          waitlistOffer: String((templates.templates as any).waitlistOffer || ''),
          waitlistOfferNoReply: String((templates.templates as any).waitlistOfferNoReply || ''),
          inactiveNoBooking: String(templates.templates.inactiveNoBooking || ''),
          waitlistAutoReturnOffer: String(templates.templates.waitlistAutoReturnOffer || ''),
        },
        bookingReminderMinutesBefore: Math.max(1, Math.round(Number(templates.bookingReminderMinutesBefore || 60))),
        waitlistOfferTtlMinutes: Math.max(1, Math.round(Number((templates as any).waitlistOfferTtlMinutes || 15))),
        inactiveNoBookingDays: Math.min(3650, Math.max(1, Math.round(Number(templates.inactiveNoBookingDays || 15)))),
        inactiveNoBookingMode: templates.inactiveNoBookingMode === 'history' ? 'history' : 'fixed',
        waitlistAutoReturnMax: Math.min(10, Math.max(1, Math.round(Number(templates.waitlistAutoReturnMax || 3)))),
        autoMessagesEnabledByKey: {
          couponAfterReview: templates.autoMessagesEnabledByKey?.couponAfterReview ?? true,
          reviewLink: templates.autoMessagesEnabledByKey?.reviewLink ?? true,
          bookingConfirmation: templates.autoMessagesEnabledByKey?.bookingConfirmation ?? true,
          bookingReminder: templates.autoMessagesEnabledByKey?.bookingReminder ?? true,
          inactiveNoBooking: templates.autoMessagesEnabledByKey?.inactiveNoBooking ?? true,
          waitlistAutoReturnOffer: templates.autoMessagesEnabledByKey?.waitlistAutoReturnOffer ?? false,
        },
      };

      await saveAgendaWhatsAppTemplates(payload);
      setTemplatesDirty(false);
      toast.success('Templates salvos');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar templates'));
    } finally {
      setTemplatesSaving(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'templates') loadTemplates().catch(() => undefined);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'attendant') return;
    setModeLoading(true);
    getAgendaWhatsAppMode()
      .then((resp) => {
        setMode(resp.mode || 'bot');
      })
      .catch((e: any) => {
        appLogger.error(e);
        toast.error(String(e?.message || 'Falha ao carregar modo do WhatsApp'));
      })
      .finally(() => setModeLoading(false));
  }, [activeTab]);

  async function handleSaveMode() {
    setModeSaving(true);
    try {
      const resp = await setAgendaWhatsAppMode(mode);
      setMode(resp.mode || mode);
      toast.success('Modo de atendimento atualizado');
    } catch (e: any) {
      appLogger.error(e);
      toast.error(String(e?.message || 'Erro ao salvar modo'));
    } finally {
      setModeSaving(false);
    }
  }

  useEffect(() => {
    if (status?.connected && pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [status?.connected]);

  return (
    <div className="w-full max-w-[100vw] min-h-[calc(100vh-4rem)] overflow-x-hidden bg-slate-50/50 p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 font-sans">
      
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">WhatsApp</h2>
          <p className="text-sm sm:text-base text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Configure a inteligência artificial para interagir com seus clientes e gerenciar agendamentos.
          </p>
        </div>
        
        {/* Tabs - Pills Design - Scrollable on mobile */}
        <div className="w-full -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto custom-scrollbar pb-2 sm:pb-0 sm:w-auto">
          <div className="inline-flex bg-slate-200/50 p-1.5 rounded-xl sm:rounded-2xl border border-slate-200/60 shadow-inner min-w-max w-full sm:w-auto">
            {(['connection', 'templates', 'attendant', 'outbox'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`flex-1 sm:flex-none px-6 py-2.5 min-h-[44px] sm:min-h-[40px] text-sm font-semibold rounded-lg sm:rounded-xl transition-all duration-200 whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'connection' ? 'Conexão' : tab === 'templates' ? 'Templates' : tab === 'attendant' ? 'Atendente' : 'Fila de envio'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto space-y-6 w-full">
        
        {activeTab === 'outbox' && <WhatsAppOutboxSection />}

        {/* --- CONNECTION TAB --- */}
        {activeTab === 'connection' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 animate-in fade-in slide-in-from-bottom-2 duration-500 w-full">
            
            {/* Main Status Card */}
            <Card className="lg:col-span-8 p-4 sm:p-6 w-full">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
                <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto">
                  <IconWrapper color={isConnected ? "green" : "amber"}>
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                  </IconWrapper>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-slate-400 truncate">Status do Sistema</h3>
                    <div className="flex items-center gap-2 mt-0.5 sm:mt-1">
                      <span className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                      <span className="text-lg sm:text-xl font-bold text-slate-900 truncate">{statusLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-row gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={loading || isConnected}
                    onClick={() => handleConnect().catch(() => undefined)}
                    className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-4 sm:px-6 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-md shadow-indigo-100 hover:bg-indigo-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Processando...' : 'Conectar Agora'}
                  </button>
                  <button
                    type="button"
                    disabled={loading || !status}
                    onClick={() => handleDisconnect().catch(() => undefined)}
                    className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-4 sm:px-6 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-all disabled:opacity-40"
                  >
                    Desconectar
                  </button>
                </div>
              </div>

              {/* Status Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 sm:py-6 border-t border-slate-100">
                <div className="space-y-1">
                  <span className="text-[10px] sm:text-xs font-medium text-slate-400 uppercase tracking-wider">Telefone Vinculado</span>
                  <p className="text-sm font-semibold text-slate-700 truncate">{status?.phone || 'Nenhum número conectado'}</p>
                </div>
                <div className="space-y-1 sm:text-right">
                  <span className="text-[10px] sm:text-xs font-medium text-slate-400 uppercase tracking-wider">Provedor</span>
                  <p className="text-sm font-semibold text-slate-700 truncate">{provider === 'official' ? 'API Oficial' : 'Baileys (QR Code)'}</p>
                </div>
                <div className="flex sm:col-span-2 justify-end items-end mt-2 sm:mt-0">
                   <button
                    type="button"
                    disabled={loading || !status}
                    onClick={() => refresh().catch(() => undefined)}
                    className="min-h-[44px] sm:min-h-0 text-indigo-600 text-xs font-bold hover:underline flex items-center gap-1 w-full sm:w-auto justify-center sm:justify-end"
                  >
                    <svg className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Atualizar Status
                  </button>
                </div>
              </div>

              {status?.lastError && (
                <div className="mt-4 sm:mt-6 p-4 rounded-xl bg-rose-50 border border-rose-100 flex items-start gap-3 w-full overflow-hidden">
                  <svg className="w-5 h-5 text-rose-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-bold text-rose-900">Último erro registrado</span>
                    <p className="text-xs text-rose-700 mt-0.5 break-words">{status.lastError}</p>
                  </div>
                </div>
              )}
            </Card>

            {/* QR Code Card */}
            <div className="lg:col-span-4 space-y-4 sm:space-y-6 w-full">
              {!isConnected ? (
                <Card className="p-4 sm:p-6 text-center w-full">
                  <h4 className="text-sm font-bold text-slate-900">Escaneie o QR Code</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-[200px] mx-auto sm:max-w-none">Abra o WhatsApp, vá em Dispositivos Conectados e aponte a câmera</p>
                  
                  <div className="mt-4 sm:mt-6 relative mx-auto inline-block p-4 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden group">
                    {qrDataUrl ? (
                      <img src={qrDataUrl} alt="QR Code WhatsApp" className="h-48 w-48 sm:h-48 sm:w-48 transition-transform group-hover:scale-105 duration-300" />
                    ) : (
                      <div className="h-48 w-48 sm:h-48 sm:w-48 flex flex-col items-center justify-center space-y-3">
                        <div className="w-10 h-10 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
                        <span className="text-[10px] font-medium text-slate-400">Aguardando geração...</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="mt-4 sm:mt-6 text-[10px] text-slate-400 uppercase font-bold tracking-widest leading-loose px-4">
                    Segurança garantida via <br className="hidden sm:block" /> criptografia ponta-a-ponta
                  </div>
                </Card>
              ) : (
                <Card className="p-4 sm:p-6 bg-indigo-900 text-white border-0 shadow-indigo-100 w-full text-center sm:text-left">
                  <h4 className="text-lg font-bold">Conexão Ativa</h4>
                  <p className="text-indigo-200 text-xs sm:text-sm mt-1 leading-relaxed">
                    Sua IA está operacional e processando mensagens em tempo real.
                  </p>
                  <div className="mt-6 sm:mt-8 flex justify-center">
                    <div className="relative">
                      <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-25" />
                      <div className="relative p-4 sm:p-5 bg-white/10 rounded-full border border-white/20">
                        <svg className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </Card>
              )}

            </div>
          </div>
        )}

        {/* --- TEMPLATES TAB --- */}
        {activeTab === 'templates' && (
          <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500 w-full">
            <Card className="p-4 bg-white/50 border-dashed border-2 w-full">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3 w-full">
                  <IconWrapper color="indigo">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </IconWrapper>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 truncate">Personalização de Fluxos</h4>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">As alterações refletem imediatamente.</p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto mt-2 md:mt-0">
                  <button
                    type="button"
                    disabled={templatesLoading || templatesSaving}
                    onClick={() => loadTemplates().catch(() => undefined)}
                    className="min-h-[44px] sm:min-h-[40px] px-6 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 transition-all disabled:opacity-50 w-full sm:w-auto"
                  >
                    Restaurar
                  </button>
                  <button
                    type="button"
                    disabled={templatesLoading || templatesSaving || !templatesDirty}
                    onClick={() => saveTemplates().catch(() => undefined)}
                    className="min-h-[44px] sm:min-h-[40px] px-8 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-md shadow-indigo-100 hover:bg-indigo-700 transition-all disabled:opacity-40 w-full sm:w-auto"
                  >
                    {templatesSaving ? 'Salvando...' : 'Salvar Alterações'}
                  </button>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full">
              {[
                { label: "Pós-Avaliação (Cupom)", key: "couponAfterReview", ph: "Olá, {{nome}}! Seu cupom é {{cupom}} ({{desconto}} de desconto)..." },
                { label: "Solicitação de Avaliação", key: "reviewLink", ph: "Como foi seu atendimento? Avalie em..." },
                { label: "Confirmação de Agendamento", key: "bookingConfirmation", ph: "Agendamento confirmado! 🎉\n\nPerfeito, {{nome}} 👋\n\nSeu horário já está reservado em nossa agenda:" },
                { label: "Lembrete de Horário", key: "bookingReminder", ph: "Lembramos que você tem um horário amanhã..." },
                { label: "Follow-up (15 min sem agendar)", key: "botFollowUp15m", ph: "Oi! Conseguiu agendar pelo link? 😊\n\nSe preferir, posso te ajudar por aqui...\n\n📅 {{link_agendamento}}", toggle: false },
                { label: "Waitlist (Vaga Liberada)", key: "waitlistOffer", ph: `🎯 Vaga liberada - {{empresa}}
Serviço: {{servico}}
Dia: {{data}}
Hora: {{hora}}
${T.professional}: {{${T.professionalLower}}}

Você tem {{ttl_minutos}} minutos para responder...` },
                { label: "Waitlist (Sem Resposta)", key: "waitlistOfferNoReply", ph: "Como não recebemos sua resposta em {{ttl_minutos}} minutos, precisamos ofertar essa vaga para outra pessoa..." },
                { label: "Lembrete de Retorno", key: "inactiveNoBooking", ph: "Olá, {{nome}}! Seu último {{servico}} já faz {{dias}} dias... 👉 {{link_agendamento}}" },
                { label: "Vaga para Clientes na Época", key: "waitlistAutoReturnOffer", ph: "Oi, {{nome}}! Abriu um horário na {{empresa}}: {{servico}}, {{data}} às {{hora}}. Quer? Responda SIM em até {{ttl_minutos}} minutos." },
              ].map((item) => (
                <Card key={item.key} className="p-4 sm:p-5 flex flex-col w-full">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                    <label className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest">{item.label}</label>

                    <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                      {item.key === 'bookingConfirmation' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTemplates((prev) => ({
                              ...prev,
                              templates: { ...prev.templates, bookingConfirmation: DEFAULT_BOOKING_CONFIRMATION_TEMPLATE },
                            }));
                            setTemplatesDirty(true);
                          }}
                          className="min-h-[32px] sm:min-h-0 text-[10px] font-bold text-indigo-600 hover:underline uppercase tracking-widest"
                          title="Aplicar mensagem padrão recomendada"
                        >
                          Usar padrão
                        </button>
                      )}

                      {item.key === 'bookingConfirmationBatch' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTemplates((prev) => ({
                              ...prev,
                              templates: { ...prev.templates, bookingConfirmationBatch: DEFAULT_BOOKING_CONFIRMATION_BATCH_TEMPLATE },
                            }));
                            setTemplatesDirty(true);
                          }}
                          className="min-h-[32px] sm:min-h-0 text-[10px] font-bold text-indigo-600 hover:underline uppercase tracking-widest"
                          title="Aplicar mensagem padrão recomendada para múltiplos serviços"
                        >
                          Usar padrão
                        </button>
                      )}

                      {item.toggle === false ? null : (
                        <button
                          type="button"
                          onClick={() => {
                            const key = item.key as keyof NonNullable<AgendaWhatsAppTemplates['autoMessagesEnabledByKey']>;
                            const current = templates.autoMessagesEnabledByKey?.[key] ?? true;
                            setTemplates((prev) => ({
                              ...prev,
                              autoMessagesEnabledByKey: {
                                ...(prev.autoMessagesEnabledByKey || {}),
                                [key]: !current,
                              },
                            }));
                            setTemplatesDirty(true);
                          }}
                          className="inline-flex items-center gap-2 min-h-[32px] sm:min-h-0"
                          title="Ativar/desativar envio automático deste template"
                        >
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            {(templates.autoMessagesEnabledByKey as any)?.[item.key] === false ? 'Desativado' : 'Ativo'}
                          </span>
                          <span
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors border ${
                              (templates.autoMessagesEnabledByKey as any)?.[item.key] === false
                                ? 'bg-slate-200 border-slate-200'
                                : 'bg-emerald-500 border-emerald-500'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                                (templates.autoMessagesEnabledByKey as any)?.[item.key] === false ? 'translate-x-1' : 'translate-x-5'
                              }`}
                            />
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    value={(templates.templates as any)[item.key]}
                    onChange={(e) => {
                      setTemplates((prev) => ({ ...prev, templates: { ...prev.templates, [item.key]: e.target.value } }));
                      setTemplatesDirty(true);
                    }}
                    rows={5}
                    className="flex-1 w-full rounded-xl border border-slate-100 bg-slate-50/50 p-3 sm:p-4 text-sm text-slate-700 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white focus:border-indigo-200 transition-all resize-none"
                    placeholder={item.ph}
                  />

                  {item.key === 'reviewLink' && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 leading-relaxed">
                      Use a variável <span className="font-bold text-slate-700">{'{{link_avaliacao}}'}</span> dentro do texto.
                      Ela será substituída automaticamente pelo link real da avaliação.
                      <div className="mt-1 flex flex-wrap gap-1">
                        Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{nome}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{servico}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{data}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{hora}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{`{{${T.professionalLower}}}`}</span>.
                      </div>
                    </div>
                  )}

                  {item.key === 'couponAfterReview' && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 leading-relaxed">
                      <div className="flex flex-wrap gap-1 mb-1">
                        Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{nome}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{cupom}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{desconto}}'}</span>.
                      </div>
                      Dica: depende da automação <span className="font-semibold">Cupom pós avaliação</span> estar habilitada.
                    </div>
                  )}

                  {item.key === 'botFollowUp15m' && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 leading-relaxed flex flex-wrap gap-1">
                      Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{nome}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{empresa}}'}</span>,{' '}
                      <span className="font-mono bg-slate-100 px-1 rounded">{'{{link_agendamento}}'}</span>.
                    </div>
                  )}

                  {item.key === 'inactiveNoBooking' && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 leading-relaxed flex flex-wrap gap-1">
                      Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{nome}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{servico}}'}</span>,{' '}
                      <span className="font-mono bg-slate-100 px-1 rounded">{'{{dias}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{intervalo}}'}</span>,{' '}
                      <span className="font-mono bg-slate-100 px-1 rounded">{'{{ultima_data}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{link_agendamento}}'}</span>.
                    </div>
                  )}

                  {item.key === 'waitlistAutoReturnOffer' && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 leading-relaxed">
                      Quando alguém desmarca e a lista de espera está vazia, o horário é oferecido, um por vez, a clientes que estão na época de voltar e fizeram o mesmo serviço.
                      <div className="mt-1 flex flex-wrap gap-1">
                        Variáveis: <span className="font-mono bg-slate-100 px-1 rounded">{'{{nome}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{servico}}'}</span>,{' '}
                        <span className="font-mono bg-slate-100 px-1 rounded">{'{{data}}'}</span>, <span className="font-mono bg-slate-100 px-1 rounded">{'{{hora}}'}</span>,{' '}
                        <span className="font-mono bg-slate-100 px-1 rounded">{'{{ttl_minutos}}'}</span>.
                      </div>
                    </div>
                  )}

                  {(templates.autoMessagesEnabledByKey as any)?.[item.key] === false && (
                    <div className="mt-3 text-[10px] sm:text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      Este template está desativado e <span className="font-semibold">não será enviado automaticamente</span>.
                    </div>
                  )}
                </Card>
              ))}

              <Card className="lg:col-span-2 p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-indigo-50/30 border-indigo-100 w-full">
                <div className="flex items-start sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
                  <IconWrapper color="indigo">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </IconWrapper>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Timing do Lembrete</h4>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">Quanto tempo antes do compromisso enviar o lembrete?</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-200 w-full sm:w-auto justify-between sm:justify-start">
                  <input
                    type="number"
                    value={String(templates.bookingReminderMinutesBefore)}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setTemplates((prev) => ({
                        ...prev,
                        bookingReminderMinutesBefore: Number.isFinite(n) ? n : prev.bookingReminderMinutesBefore,
                      }));
                      setTemplatesDirty(true);
                    }}
                    className="w-16 sm:w-20 bg-transparent text-center font-bold text-indigo-600 focus:outline-none min-h-[36px]"
                  />
                  <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest pr-4 border-l pl-3 border-slate-100">Minutos</span>
                </div>
              </Card>

              <Card className="lg:col-span-2 p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-emerald-50/30 border-emerald-100 w-full">
                <div className="flex items-start sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
                  <IconWrapper color="emerald">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </IconWrapper>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Tempo da Oferta (Waitlist)</h4>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">Quanto tempo o cliente tem para responder "SIM"?</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-200 w-full sm:w-auto justify-between sm:justify-start">
                  <input
                    type="number"
                    value={String((templates as any).waitlistOfferTtlMinutes || 15)}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setTemplates((prev) => ({
                        ...prev,
                        waitlistOfferTtlMinutes: Number.isFinite(n) ? n : (prev as any).waitlistOfferTtlMinutes,
                      }));
                      setTemplatesDirty(true);
                    }}
                    className="w-16 sm:w-20 bg-transparent text-center font-bold text-emerald-700 focus:outline-none min-h-[36px]"
                  />
                  <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest pr-4 border-l pl-3 border-slate-100">Minutos</span>
                </div>
              </Card>
              <Card className="lg:col-span-2 p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-amber-50/30 border-amber-100 w-full">
                <div className="flex items-start sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
                  <IconWrapper color="amber">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </IconWrapper>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Quando lembrar o cliente de voltar</h4>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">
                      {templates.inactiveNoBookingMode === 'history'
                        ? 'Cada cliente no próprio ritmo, pelo intervalo das últimas visitas. Quem tem menos de 3 visitas usa o prazo em dias.'
                        : 'Mesmo prazo para todos, contado da última visita.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <select
                    aria-label="Como calcular o retorno"
                    value={templates.inactiveNoBookingMode === 'history' ? 'history' : 'fixed'}
                    onChange={(e) => {
                      const nextMode = e.target.value === 'history' ? 'history' : 'fixed';
                      setTemplates((prev) => ({
                        ...prev,
                        inactiveNoBookingMode: nextMode,
                        // No modo histórico o prazo vale só para quem tem pouco histórico: padrão 30.
                        inactiveNoBookingDays: nextMode === 'history' && Number(prev.inactiveNoBookingDays || 15) === 15 ? 30 : prev.inactiveNoBookingDays,
                      }));
                      setTemplatesDirty(true);
                    }}
                    className="ui-field min-h-[44px]"
                  >
                    <option value="fixed">Mesmo prazo para todos</option>
                    <option value="history">Pelo histórico de cada cliente</option>
                  </select>
                  <div className="flex items-center gap-3 bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-200 justify-between">
                    <input
                      type="number"
                      min={1}
                      aria-label="Dias depois da última visita"
                      value={String(templates.inactiveNoBookingDays ?? 15)}
                      onChange={(e) => {
                        if (e.target.value === '') return;
                        const n = Number(e.target.value);
                        setTemplates((prev) => ({ ...prev, inactiveNoBookingDays: Number.isFinite(n) ? n : prev.inactiveNoBookingDays }));
                        setTemplatesDirty(true);
                      }}
                      className="w-16 sm:w-20 bg-transparent text-center font-bold text-amber-700 focus:outline-none min-h-[36px]"
                    />
                    <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest pr-4 border-l pl-3 border-slate-100">Dias</span>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-2 p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-indigo-50/30 border-indigo-100 w-full">
                <div className="flex items-start sm:items-center gap-3 sm:gap-4 w-full sm:w-auto">
                  <IconWrapper color="indigo">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </IconWrapper>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Vaga desmarcada sem lista de espera</h4>
                    <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">
                      Oferecer a até quantos clientes na época de voltar? Liga e desliga no card "Vaga para Clientes na Época".
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 bg-white p-1.5 sm:p-2 rounded-xl shadow-sm border border-slate-200 w-full sm:w-auto justify-between sm:justify-start">
                  <input
                    type="number"
                    min={1}
                    max={10}
                    aria-label="Quantidade máxima de clientes"
                    value={String(templates.waitlistAutoReturnMax ?? 3)}
                    onChange={(e) => {
                      if (e.target.value === '') return;
                      const n = Number(e.target.value);
                      setTemplates((prev) => ({ ...prev, waitlistAutoReturnMax: Number.isFinite(n) ? n : prev.waitlistAutoReturnMax }));
                      setTemplatesDirty(true);
                    }}
                    className="w-16 sm:w-20 bg-transparent text-center font-bold text-indigo-600 focus:outline-none min-h-[36px]"
                  />
                  <span className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest pr-4 border-l pl-3 border-slate-100">Clientes</span>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* --- ATTENDANT TAB --- */}
        {activeTab === 'attendant' && (
          <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500 w-full">
            <Card className="p-4 sm:p-8 w-full">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 w-full">
                <div className="w-full md:max-w-md">
                  <h4 className="text-lg sm:text-xl font-bold text-slate-900">Modo de Operação</h4>
                  <p className="text-xs sm:text-sm text-slate-500 mt-2 leading-relaxed">
                    Escolha como o sistema se comporta no primeiro contato. O modo Agente oferece uma conversa mais profunda e fluida.
                  </p>
                </div>
                
                <div className="flex flex-col sm:flex-row p-1.5 bg-slate-100 rounded-2xl sm:rounded-3xl border border-slate-200 w-full md:w-auto gap-1">
                  {[
                    { id: 'bot', label: 'Bot Automático', desc: 'Rápido & Direto' },
                    { id: 'agent', label: 'Agente de IA', desc: 'Humanizado' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id as AgendaWhatsAppMode)}
                      className={`flex flex-col items-center justify-center px-4 sm:px-8 py-3 min-h-[60px] rounded-xl sm:rounded-2xl transition-all duration-300 w-full sm:w-auto ${
                        mode === m.id
                          ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200'
                          : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
                      }`}
                    >
                      <span className="text-sm font-bold">{m.label}</span>
                      <span className="text-[10px] uppercase font-black tracking-wider opacity-60 mt-1">{m.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 sm:mt-10 pt-4 sm:pt-6 border-t border-slate-100 flex justify-end w-full">
                <button
                  type="button"
                  disabled={modeLoading || modeSaving}
                  onClick={() => handleSaveMode().catch(() => undefined)}
                  className="min-h-[44px] w-full sm:w-auto sm:h-12 px-8 rounded-xl bg-slate-900 text-white text-sm font-bold shadow-md shadow-slate-200 hover:bg-slate-800 transition-all active:scale-95 disabled:opacity-50"
                >
                  {modeSaving ? 'Processando...' : 'Aplicar Configuração'}
                </button>
              </div>
            </Card>

            <Card className="p-4 sm:p-6 w-full">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <IconWrapper color="blue">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5h12M9 3v2m1.048 9.582a7.303 7.303 0 01-2.153-3.048m-2.153 3.048a7.303 7.303 0 01-2.153-3.048m2.153 3.048a7.303 7.303 0 002.153-3.048M1.048 10a7.303 7.303 0 002.153 3.048M1.048 10c0-4.03 3.27-7.303 7.303-7.303s7.303 3.27 7.303 7.303a7.303 7.303 0 00-2.153 3.048" />
                    </svg>
                  </IconWrapper>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-widest">Script de Boas-vindas</h4>
                </div>
                <div className="flex flex-wrap gap-1.5 sm:gap-2 text-[10px] font-bold text-slate-500 w-full sm:w-auto">
                  {['{{saudacao}}', '{{empresa}}', '{{link_agendamento}}'].map(v => (
                    <span key={v} className="bg-slate-100 px-2 py-1 rounded-md border border-slate-200">{v}</span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 w-full">
                <div className="space-y-2 w-full">
                  <label className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Mensagem Bot</label>
                  <textarea
                    value={templates.templates.initialMessageBot || ''}
                    onChange={(e) => {
                      setTemplates((prev) => ({
                        ...prev,
                        templates: { ...prev.templates, initialMessageBot: e.target.value },
                      }));
                      setTemplatesDirty(true);
                    }}
                    rows={6}
                    className="w-full rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-700 leading-relaxed placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:bg-white focus:border-blue-200 transition-all resize-none"
                    placeholder="Defina a saudação do robô..."
                  />
                </div>

                <div className="space-y-2 w-full">
                  <label className="text-[10px] sm:text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Mensagem Agente IA</label>
                  <textarea
                    value={templates.templates.initialMessageAgent || ''}
                    onChange={(e) => {
                      setTemplates((prev) => ({
                        ...prev,
                        templates: { ...prev.templates, initialMessageAgent: e.target.value },
                      }));
                      setTemplatesDirty(true);
                    }}
                    rows={6}
                    className="w-full rounded-2xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-700 leading-relaxed placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white focus:border-indigo-200 transition-all resize-none"
                    placeholder="Defina como a IA deve se apresentar..."
                  />
                </div>
              </div>

              <div className="mt-6 sm:mt-8 pt-4 border-t border-slate-100 flex justify-end w-full">
                <button
                  type="button"
                  disabled={templatesLoading || templatesSaving || !templatesDirty}
                  onClick={() => saveTemplates().catch(() => undefined)}
                  className="min-h-[44px] w-full sm:w-auto px-8 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-all shadow-md shadow-indigo-100 disabled:opacity-40"
                >
                  {templatesSaving ? 'Salvando...' : 'Salvar Textos'}
                </button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}