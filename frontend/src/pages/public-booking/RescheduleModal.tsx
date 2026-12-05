import React from 'react';
import { Badge } from '@/pages/public-booking/ui';
import { X, AlertTriangle, Clock, User, Calendar as CalendarIcon, Loader2, ChevronRight, Check } from 'lucide-react';
import { formatDateTimeBR } from '@/pages/public-booking/format';
import { T } from '@/agenda/profile/terms';
import { getPublicAgendaBusy, PublicAgendaBusyInterval, reschedulePublicAgendaBooking } from '@/services/publicAgenda';

export function RescheduleModal({ rescheduleModalOpen, rescheduleBooking, rescheduleSubmitting, setRescheduleModalOpen, setRescheduleBooking, rescheduleError, services, professionals, todayString, rescheduleForm, setRescheduleForm, rescheduleProKeyForSlots, rescheduleBusyKey, rescheduleBusyCache, getAvailableSlots, pp, resolvedCompanyId, customerSession, setRescheduleError, setRescheduleSubmitting, reloadCustomerBookings }: { rescheduleModalOpen: boolean; rescheduleBooking: import("@/services/publicAgenda").PublicAgendaBooking; rescheduleSubmitting: boolean; setRescheduleModalOpen: React.Dispatch<React.SetStateAction<boolean>>; setRescheduleBooking: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaBooking>>; rescheduleError: string; services: import("@/services/publicAgenda").PublicAgendaService[]; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; todayString: string; rescheduleForm: { date: string; time: string; professionalKey: string; }; setRescheduleForm: React.Dispatch<React.SetStateAction<{ date: string; time: string; professionalKey: string; }>>; rescheduleProKeyForSlots: string; rescheduleBusyKey: (date: string, proId: string) => string; rescheduleBusyCache: Record<string, import("@/services/publicAgenda").PublicAgendaBusyInterval[]>; getAvailableSlots: (serviceId: string, dateStr: string, proId: string, busyOverride?: import("@/services/publicAgenda").PublicAgendaBusyInterval[]) => string[]; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; resolvedCompanyId: string; customerSession: import("@/pages/public-booking/types").CustomerSession; setRescheduleError: React.Dispatch<React.SetStateAction<string>>; setRescheduleSubmitting: React.Dispatch<React.SetStateAction<boolean>>; reloadCustomerBookings: (session: import("@/pages/public-booking/types").CustomerSession) => Promise<void> }) {
  return (
<>{rescheduleModalOpen && rescheduleBooking && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 sm:p-8">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => { if (rescheduleSubmitting) return; setRescheduleModalOpen(false); setRescheduleBooking(null); }}
          />
          <div className="relative w-full max-w-[95vw] sm:max-w-lg bg-white rounded-[2.5rem] shadow-[0_20px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="p-6 sm:p-10 max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
              <div className="flex items-start justify-between gap-5 mb-8 border-b border-slate-100 pb-6">
                <div>
                  <Badge className="bg-rose-50 text-rose-500 mb-4 shadow-sm">Remarcar Horário</Badge>
                  <h3 className="text-3xl font-black text-slate-900">Nova Data</h3>
                  <p className="text-sm text-slate-500 mt-2 font-medium">Sua reserva atual será atualizada com os novos dados.</p>
                </div>
                <button
                  type="button"
                  onClick={() => { if (rescheduleSubmitting) return; setRescheduleModalOpen(false); setRescheduleBooking(null); }}
                  className="w-12 h-12 rounded-full bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-800 border border-slate-200 transition-colors flex items-center justify-center shrink-0 shadow-sm"
                >
                  <X size={20} strokeWidth={2.5} />
                </button>
              </div>

              {rescheduleError && (
                <div className="mb-8 p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3">
                  <AlertTriangle size={20} /> {rescheduleError}
                </div>
              )}

              <div className="space-y-8">
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 shadow-inner">
                  {(() => {
                    const dt = formatDateTimeBR(rescheduleBooking.startsAt);
                    const serviceName = rescheduleBooking.serviceKey ? (services.find((s) => s.id === rescheduleBooking.serviceKey)?.name || rescheduleBooking.serviceKey) : '—';
                    const proName = rescheduleBooking.professionalKey ? (professionals.find((p) => p.id === rescheduleBooking.professionalKey)?.name || rescheduleBooking.professionalKey) : '—';
                    return (
                      <>
                        <div className="text-lg font-black text-slate-800 mb-3">{serviceName}</div>
                        <div className="text-sm text-slate-500 flex items-center gap-2 mb-2 font-medium"><Clock size={16} className="text-rose-400"/> Momento atual: <strong className="text-slate-700">{dt.date} às {dt.time}</strong></div>
                        <div className="text-sm text-slate-500 flex items-center gap-2 font-medium"><User size={16} className="text-rose-400"/> Com: <strong className="text-slate-700">{proName}</strong></div>
                      </>
                    );
                  })()}
                </div>

                <div>
                  <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2"><CalendarIcon size={16} className="text-rose-400"/> Escolha o Novo Dia</p>
                  <div className="relative mb-8">
                    <CalendarIcon size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="date"
                      min={todayString}
                      className="w-full h-14 pl-14 pr-5 bg-white border border-slate-200 rounded-2xl outline-none text-base font-bold text-slate-800 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all cursor-pointer shadow-sm"
                      value={rescheduleForm.date}
                      onChange={(e) => setRescheduleForm((p) => ({ ...p, date: e.target.value, time: '' }))}
                    />
                  </div>

                  {(() => {
                    const dateStr = String(rescheduleForm.date || '').trim();
                    const serviceId = String(rescheduleBooking.serviceKey || '').trim();
                    const proKey = rescheduleProKeyForSlots;
                    
                    if (!dateStr) {
                      return (
                        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-500 text-sm font-semibold text-center">
                          Defina a data no calendário acima.
                        </div>
                      );
                    }
                    if (!proKey) {
                      return (
                        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-500 text-sm font-semibold text-center">
                          {T.theSpecialist[0].toUpperCase() + T.theSpecialist.slice(1)} deve ser mantid{T.specialistLower === 'especialista' ? 'a' : 'o'} ou selecionad{T.specialistLower === 'especialista' ? 'a' : 'o'}.
                        </div>
                      );
                    }

                    const k = rescheduleBusyKey(dateStr, proKey);
                    const busyList = rescheduleBusyCache[k];
                    const slots = serviceId ? getAvailableSlots(serviceId, dateStr, proKey, Array.isArray(busyList) ? busyList : undefined) : [];

                    if (!serviceId) {
                      return (
                        <div className="p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold text-center">
                          Erro ao identificar o {pp.serviceWord}.
                        </div>
                      );
                    }

                    if (busyList == null) {
                      return (
                        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-500 text-sm font-bold text-center flex items-center justify-center gap-3">
                          <Loader2 className="animate-spin" size={20} /> Carregando disponibilidade...
                        </div>
                      );
                    }

                    if (slots.length === 0) {
                      return (
                        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-100 text-center">
                          <p className="text-base font-black text-rose-600 mb-2">Agenda Lotada</p>
                          <p className="text-sm text-rose-500/80 font-medium">Por favor, selecione outro dia.</p>
                        </div>
                      );
                    }

                    const selectedTime = String(rescheduleForm.time || '').trim();
                    if (selectedTime && !slots.includes(selectedTime)) {
                      queueMicrotask(() => setRescheduleForm((p) => ({ ...p, time: '' })));
                    }

                    return (
                      <div className="animate-in fade-in duration-500">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2"><Clock size={16} className="text-rose-400"/> Horários Livres</p>
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                          {slots.map((time) => (
                            <button
                              key={time}
                              type="button"
                              onClick={() => setRescheduleForm((p) => ({ ...p, time }))}
                              className={`h-12 rounded-2xl text-sm font-bold transition-all border shadow-sm ${rescheduleForm.time === time ? 'bg-rose-500 text-white border-rose-500 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)] scale-105' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'}`}
                            >
                              {time}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-4">Trocar {T.selectedSpecialist.split(' ')[0]} (Opcional)</p>
                  <div className="relative">
                    <select
                      className="w-full h-14 px-5 rounded-2xl bg-white border border-slate-200 text-sm font-bold text-slate-800 outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 transition-all appearance-none cursor-pointer shadow-sm"
                      value={rescheduleForm.professionalKey || ''}
                      onChange={(e) => setRescheduleForm((p) => ({ ...p, professionalKey: e.target.value ? e.target.value : null, time: '' }))}
                    >
                      <option value="">Manter a {T.professionalLower} atual</option>
                      {(professionals || []).filter((p) => (p?.active ?? true) !== false).map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <ChevronRight className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none rotate-90" size={18} />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={rescheduleSubmitting}
                  onClick={async () => {
                    if (!resolvedCompanyId) return;
                    if (!customerSession?.token) { setRescheduleError('Faça login para remarcar.'); return; }
                    const dateStr = String(rescheduleForm.date || '').trim();
                    const timeStr = String(rescheduleForm.time || '').trim();
                    if (!dateStr) { setRescheduleError('Selecione a nova data.'); return; }
                    if (!timeStr) { setRescheduleError('Selecione o novo horário.'); return; }
                    if (!/^([01]\d|2[0-3]):(00|30)$/.test(timeStr)) { setRescheduleError('Horário inválido.'); return; }

                    const nextDate = new Date(`${dateStr}T${timeStr}:00`);
                    if (Number.isNaN(nextDate.getTime())) { setRescheduleError('Data/hora inválida.'); return; }

                    const serviceId = String(rescheduleBooking.serviceKey || '').trim();
                    const proKeyForCheck = rescheduleProKeyForSlots;
                    if (!proKeyForCheck) { setRescheduleError(`Selecione ${T.aSpecialist}.`); return; }

                    setRescheduleError(null);
                    setRescheduleSubmitting(true);
                    try {
                      if (serviceId) {
                        const busyResp = await getPublicAgendaBusy({
                          companyId: resolvedCompanyId,
                          date: dateStr,
                          professionalKey: proKeyForCheck,
                        });
                        const busyList = Array.isArray((busyResp as any)?.busy) ? ((busyResp as any).busy as PublicAgendaBusyInterval[]) : [];
                        const slots = getAvailableSlots(serviceId, dateStr, proKeyForCheck, busyList);
                        if (!slots.includes(timeStr)) {
                          setRescheduleError('Este horário não está mais disponível. Escolha outro.');
                          return;
                        }
                      }

                      await reschedulePublicAgendaBooking({
                        companyId: resolvedCompanyId,
                        token: customerSession.token,
                        id: rescheduleBooking.id,
                        startsAt: nextDate.toISOString(),
                        professionalKey: rescheduleForm.professionalKey,
                      });
                      await reloadCustomerBookings(customerSession);
                      setRescheduleModalOpen(false);
                      setRescheduleBooking(null);
                    } catch (e: any) {
                      setRescheduleError(String(e?.message || 'Falha ao remarcar o horário.'));
                    } finally {
                      setRescheduleSubmitting(false);
                    }
                  }}
                  className="w-full h-16 bg-rose-500 hover:bg-rose-600 disabled:opacity-50 text-white rounded-full font-black text-lg transition-all flex items-center justify-center gap-3 shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)]"
                >
                  {rescheduleSubmitting ? <Loader2 className="animate-spin" size={24} /> : <><Check size={24} strokeWidth={3} /> Salvar Alteração</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}</>
  );
}
