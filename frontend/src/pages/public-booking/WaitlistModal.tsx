import React from 'react';
import { T } from '@/agenda/profile/terms';
import { Badge, Input } from '@/pages/public-booking/ui';
import { X, AlertTriangle, Loader2, Check } from 'lucide-react';
import { createPublicAgendaWaitlistEntry } from '@/services/publicAgenda';

export function WaitlistModal({ waitlistModalOpen, waitlistModalItemId, items, selections, services, professionals, waitlistModalAnyProfessional, closeWaitlistModal, waitlistModalError, customerSession, authError, authMode, authForm, setAuthForm, handleAuthSubmit, authLoading, mobilePrimaryButtonBase, setAuthMode, setAuthError, mobileSecondaryButtonBase, setWaitlistModalAnyProfessional, setWaitlistModalWindow, getDefaultWaitlistWindow, waitlistModalWindow, waitlistModalNotes, setWaitlistModalNotes, waitlistModalSubmitting, resolvedCompanyId, setWaitlistModalError, setWaitlistModalSubmitting, setWaitlistJoinedByItemId }: { waitlistModalOpen: boolean; waitlistModalItemId: string; items: import("@/pages/public-booking/types").BookingItem[]; selections: import("@/pages/public-booking/types").SelectionState; services: import("@/services/publicAgenda").PublicAgendaService[]; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; waitlistModalAnyProfessional: boolean; closeWaitlistModal: () => void; waitlistModalError: string; customerSession: import("@/pages/public-booking/types").CustomerSession; authError: string; authMode: "login" | "register"; authForm: { identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }; setAuthForm: React.Dispatch<React.SetStateAction<{ identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }>>; handleAuthSubmit: () => Promise<import("@/pages/public-booking/types").CustomerSession>; authLoading: boolean; mobilePrimaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed box-border"; setAuthMode: React.Dispatch<React.SetStateAction<"login" | "register">>; setAuthError: React.Dispatch<React.SetStateAction<string>>; mobileSecondaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-bold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed box-border"; setWaitlistModalAnyProfessional: React.Dispatch<React.SetStateAction<boolean>>; setWaitlistModalWindow: React.Dispatch<React.SetStateAction<{ start: string; end: string; }>>; getDefaultWaitlistWindow: (dateStr: string, proId: string) => { start: string; end: string; }; waitlistModalWindow: { start: string; end: string; }; waitlistModalNotes: string; setWaitlistModalNotes: React.Dispatch<React.SetStateAction<string>>; waitlistModalSubmitting: boolean; resolvedCompanyId: string; setWaitlistModalError: React.Dispatch<React.SetStateAction<string>>; setWaitlistModalSubmitting: React.Dispatch<React.SetStateAction<boolean>>; setWaitlistJoinedByItemId: React.Dispatch<React.SetStateAction<Record<string, boolean>>> }) {
  return (
<>{waitlistModalOpen && waitlistModalItemId && (() => {
        const it = items.find((x) => x.id === waitlistModalItemId) || null;
        const sel = selections[waitlistModalItemId] || null;
        const service = it ? services.find((s) => s.id === it.serviceId) : null;
        const pro = sel?.proId ? professionals.find((p) => p.id === sel.proId) : null;
        const dateStr = String(sel?.date || '').trim();
        const professionalLabel = waitlistModalAnyProfessional ? `Qualquer ${T.specialistLower}` : (pro?.name || T.selectedSpecialist);

        return (
          <div className="fixed inset-0 z-[160] flex items-start sm:items-center justify-center p-4 sm:p-8 overflow-y-auto">
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={closeWaitlistModal} />
            {/* Mobile-first: modal no máximo 95% da largura e scroll interno */}
            <div className="relative w-full max-w-[95vw] sm:max-w-xl bg-white rounded-[2.5rem] shadow-[0_20px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-300">
              <div className="p-6 sm:p-10 max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
                <div className="flex items-start justify-between gap-5 mb-8 border-b border-slate-100 pb-6">
                  <div>
                    <Badge className="bg-rose-50 text-rose-500 border border-rose-100 mb-4 shadow-sm">Fila de Espera</Badge>
                    <h3 className="text-3xl font-black text-slate-900">Avisar se vagar</h3>
                    <p className="text-base text-slate-500 mt-3 font-medium">
                      <strong className="text-slate-800">{service?.name || 'Serviço'}</strong><br/>
                      {dateStr ? dateStr.split('-').reverse().join('/') : '--'} · {professionalLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeWaitlistModal}
                    className="w-12 h-12 rounded-full bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-800 border border-slate-200 transition-colors flex items-center justify-center shrink-0 shadow-sm"
                  >
                    <X size={20} strokeWidth={2.5} />
                  </button>
                </div>

                {waitlistModalError && (
                  <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3">
                    <AlertTriangle size={20} /> {waitlistModalError}
                  </div>
                )}

                {!customerSession && (
                  <div className="space-y-5">
                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-600 text-base font-bold text-center mb-8">
                      Acesse ou crie sua conta para entrar na fila.
                    </div>
                    {authError && (
                      <div className="p-4 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-2">
                        <AlertTriangle size={16} /> {authError}
                      </div>
                    )}
                    <div className="space-y-4">
                      {authMode === 'register' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Input placeholder="Nome completo" value={authForm.name} onChange={e => setAuthForm(p => ({ ...p, name: e.target.value }))} />
                          <Input placeholder="WhatsApp" value={authForm.phone} onChange={e => setAuthForm(p => ({ ...p, phone: e.target.value }))} />
                          <Input type="date" value={authForm.birthDate} onChange={e => setAuthForm(p => ({ ...p, birthDate: e.target.value }))} />
                        </div>
                      )}
                      <Input
                        placeholder={authMode === 'login' ? 'WhatsApp ou E-mail' : 'Seu E-mail'}
                        value={authMode === 'login' ? authForm.identifier : authForm.email}
                        onChange={e => setAuthForm(p => ({ ...p, [authMode === 'login' ? 'identifier' : 'email']: e.target.value }))}
                      />
                      <Input type="password" placeholder="Senha" value={authForm.password} onChange={e => setAuthForm(p => ({ ...p, password: e.target.value }))} />
                      {/* Mobile-first: empilha CTAs no mobile para não quebrar em 320px */}
                      <div className="flex flex-col sm:flex-row gap-3 pt-4">
                        <button
                          type="button"
                          onClick={handleAuthSubmit}
                          disabled={authLoading}
                          className={`${mobilePrimaryButtonBase} bg-slate-900 hover:bg-slate-800 text-white shadow-[0_8px_20px_rgba(15,23,42,0.2)] sm:flex-1`}
                        >
                          {authLoading ? <Loader2 className="animate-spin" size={20} /> : authMode === 'login' ? 'Entrar' : 'Criar conta'}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(null); }}
                          className={`${mobileSecondaryButtonBase} bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 shadow-sm sm:w-auto sm:px-8`}
                        >
                          {authMode === 'login' ? 'Cadastrar' : 'Já tenho conta'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {customerSession && (
                  <div className="space-y-8">
                    <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                      <button
                        type="button"
                        onClick={() => {
                          setWaitlistModalAnyProfessional((v) => {
                            const next = !v;
                            if (dateStr) {
                              setWaitlistModalWindow(getDefaultWaitlistWindow(dateStr, next ? null : (String(sel?.proId || '').trim() || null)));
                            }
                            return next;
                          });
                        }}
                        className="w-full flex items-center gap-5 text-left group"
                      >
                        <div className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all shadow-sm ${waitlistModalAnyProfessional ? 'bg-rose-500 border-rose-500 text-white' : 'bg-slate-50 border-slate-200 group-hover:border-rose-300'}`}>
                          {waitlistModalAnyProfessional && <Check size={16} strokeWidth={3} />}
                        </div>
                        <div>
                          <p className="text-base font-bold text-slate-800">Aceito {T.anySpecialist}</p>
                          <p className="text-sm text-slate-500 mt-1 font-medium">Aumente suas chances de encontrar um horário livre.</p>
                        </div>
                      </button>
                      {!waitlistModalAnyProfessional && pro?.name && (
                        <div className="mt-5 pt-5 border-t border-slate-100 text-sm text-slate-600 font-medium">
                          Prioridade para a {T.professionalLower}: <strong className="text-rose-500 font-bold">{pro.name}</strong>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-3">Disponível a partir de</p>
                        <Input type="time" value={waitlistModalWindow.start} onChange={(e) => setWaitlistModalWindow((p) => ({ ...p, start: e.target.value }))} className="text-center font-black text-xl bg-white border-slate-200" />
                      </div>
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-3">Disponível até</p>
                        <Input type="time" value={waitlistModalWindow.end} onChange={(e) => setWaitlistModalWindow((p) => ({ ...p, end: e.target.value }))} className="text-center font-black text-xl bg-white border-slate-200" />
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-3">Observações (Opcional)</p>
                      <textarea
                        className="w-full h-32 px-5 py-4 rounded-2xl bg-white border border-slate-200 text-base text-slate-800 font-medium outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 transition-all resize-none shadow-sm placeholder:text-slate-400"
                        value={waitlistModalNotes}
                        onChange={(e) => setWaitlistModalNotes(e.target.value)}
                        placeholder="Ex: Gostaria muito de fazer a unha no final da tarde..."
                      />
                    </div>

                    <button
                      type="button"
                      disabled={waitlistModalSubmitting}
                      onClick={async () => {
                        if (!resolvedCompanyId) return;
                        if (!customerSession?.token) return;
                        if (!it || !service) { setWaitlistModalError('Serviço inválido.'); return; }
                        const proId = String(sel?.proId || '').trim();
                        const date = String(sel?.date || '').trim();
                        if (!date) { setWaitlistModalError('Selecione uma data.'); return; }
                        const windowStart = String(waitlistModalWindow.start || '').trim();
                        const windowEnd = String(waitlistModalWindow.end || '').trim();
                        const notes = String(waitlistModalNotes || '').trim();
                        const validHHMM = (v: string) => /^\d{2}:\d{2}$/.test(v);
                        if (!validHHMM(windowStart) || !validHHMM(windowEnd)) { setWaitlistModalError('Horários inválidos.'); return; }
                        const toMin = (v: string) => { const [h, m] = v.split(':').map(Number); return (h * 60) + m; };
                        if (toMin(windowEnd) <= toMin(windowStart)) { setWaitlistModalError('"Até" precisa ser maior que "De".'); return; }
                        setWaitlistModalError(null);
                        setWaitlistModalSubmitting(true);
                        try {
                          await createPublicAgendaWaitlistEntry({
                            companyId: resolvedCompanyId,
                            token: customerSession.token,
                            date,
                            serviceKey: service.id,
                            professionalKey: waitlistModalAnyProfessional ? null : (proId || null),
                            windowStart,
                            windowEnd,
                            notes: notes || null,
                          });
                          setWaitlistJoinedByItemId((prev) => ({ ...prev, [waitlistModalItemId]: true }));
                          closeWaitlistModal();
                        } catch (err: any) {
                          setWaitlistModalError(String(err?.message || 'Falha ao entrar na fila'));
                        } finally {
                          setWaitlistModalSubmitting(false);
                        }
                      }}
                      className={`${mobilePrimaryButtonBase} min-h-[56px] bg-rose-500 hover:bg-rose-600 text-white shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)]`}
                    >
                      {waitlistModalSubmitting ? <Loader2 className="animate-spin" size={24} /> : <><Check size={24} strokeWidth={3} /> Entrar na Fila</>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}</>
  );
}
