import React from 'react';
import { Card, Badge } from '@/pages/public-booking/ui';
import { AlertCircle, Clock, X, User, Star, Calendar as CalendarIcon, CalendarCheck, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { T } from '@/agenda/profile/terms';

export function StepSchedule({ step, samePerson, setSamePerson, selectedItemsDetailed, getConflictsFor, selections, getAvailableSlots, ServiceIcon, removeItem, professionals, updateSelection, todayString, openWaitlistModal, waitlistJoinedByItemId, isConfigurationValid, items, setStep, mobilePrimaryButtonBase }: { step: number; samePerson: boolean; setSamePerson: React.Dispatch<React.SetStateAction<boolean>>; selectedItemsDetailed: { item: import("@/pages/public-booking/types").BookingItem; service: import("@/services/publicAgenda").PublicAgendaService; selection: import("@/pages/public-booking/types").ItemSelection; }[]; getConflictsFor: (itemId: string) => string[]; selections: import("@/pages/public-booking/types").SelectionState; getAvailableSlots: (serviceId: string, dateStr: string, proId: string, busyOverride?: import("@/services/publicAgenda").PublicAgendaBusyInterval[]) => string[]; ServiceIcon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; removeItem: (itemId: string) => void; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; updateSelection: (itemId: string, field: keyof import("@/pages/public-booking/types").ItemSelection, value: string) => void; todayString: string; openWaitlistModal: (itemId: string) => void; waitlistJoinedByItemId: Record<string, boolean>; isConfigurationValid: boolean; items: import("@/pages/public-booking/types").BookingItem[]; setStep: React.Dispatch<React.SetStateAction<number>>; mobilePrimaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed box-border" }) {
  return (
<>{step === 2 && (
            <div className="space-y-8 pb-32">
              
              <Card
                className={`p-5 sm:p-8 transition-all w-full box-border ${samePerson == null ? 'border-rose-200 bg-rose-50 ring-4 ring-rose-100 shadow-[0_16px_40px_rgb(var(--b-600)_/_0.14)]' : ''}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
                  <div>
                    <h3 className="text-lg sm:text-xl font-black text-slate-800 mb-1 sm:mb-2">Para quem é o atendimento?</h3>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">Isso ajuda a organizar nossa agenda se for para mais de uma pessoa.</p>
                    {samePerson == null ? (
                      <div className="mt-3 inline-flex items-center gap-2 text-xs font-black text-rose-600 bg-rose-100 border border-rose-200 px-3 py-1.5 rounded-full">
                        <AlertCircle size={14} /> Selecione uma opção para continuar
                      </div>
                    ) : null}
                  </div>
                  <div
                    className={`flex flex-col sm:flex-row bg-slate-50 p-1.5 rounded-2xl border w-full sm:w-auto shrink-0 transition-all ${samePerson == null ? 'border-rose-200 ring-2 ring-rose-200/70 bg-white' : 'border-slate-200'}`}
                  >
                    <button
                      onClick={() => setSamePerson(true)}
                      className={`w-full sm:w-auto px-6 h-12 rounded-xl text-sm font-bold transition-all ${samePerson === true ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      Apenas Eu
                    </button>
                    <button
                      onClick={() => setSamePerson(false)}
                      className={`w-full sm:w-auto px-6 h-12 rounded-xl text-sm font-bold transition-all ${samePerson === false ? 'bg-white text-slate-900 shadow-sm border border-slate-200' : 'text-slate-500 hover:text-slate-800'}`}
                    >
                      Outras Pessoas
                    </button>
                  </div>
                </div>
              </Card>

              {selectedItemsDetailed.map(({ item, service }) => {
                const conflicts = getConflictsFor(item.id);
                const hasConflict = conflicts.length > 0;
                const currentSelection = selections[item.id] || { proId: '', date: '', time: '', attendeeProfileId: null };
                const slots = currentSelection.date && currentSelection.proId
                  ? getAvailableSlots(service.id, currentSelection.date, currentSelection.proId)
                  : [];
                const showWaitlistCta = Boolean(currentSelection.date && currentSelection.proId && slots.length === 0);

                return (
                  <Card key={item.id} className={`overflow-hidden transition-all duration-300 ${hasConflict ? 'border-red-300 shadow-[0_0_20px_rgba(239,68,68,0.1)] ring-4 ring-red-50' : 'border-slate-200'}`}>
                    
                    {/* Item Header */}
                    <div className={`px-8 py-6 flex items-center justify-between border-b ${hasConflict ? 'border-red-100 bg-red-50/50' : 'border-slate-100 bg-slate-50/50'}`}>
                      <div className="flex items-center gap-5">
                        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border shadow-sm ${hasConflict ? 'bg-white text-red-500 border-red-200' : 'bg-white text-rose-500 border-slate-100'}`}>
                          <ServiceIcon size={24} strokeWidth={1.5} />
                        </div>
                        <div>
                          <h3 className={`text-xl font-black ${hasConflict ? 'text-red-600' : 'text-slate-800'}`}>{service.name}</h3>
                          <div className="flex items-center gap-3 mt-1.5">
                            <span className="text-sm font-bold text-slate-500 flex items-center gap-1.5"><Clock size={14} className="text-rose-400"/> {service.durationMinutes} min</span>
                            {hasConflict && <Badge className="bg-red-500 text-white text-[10px] px-2 shadow-sm">Conflito de Horário</Badge>}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="w-12 h-12 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors flex items-center justify-center shadow-sm"
                      >
                        <X size={20} />
                      </button>
                    </div>

                    <div className="p-5 sm:p-8 grid lg:grid-cols-2 gap-8 sm:gap-10 w-full box-border">
                      {/* Professional Selection */}
                      <div className="w-full">
                        <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-4 sm:mb-5 flex items-center gap-2"><User size={16} className="text-rose-400"/> 1. Escolha {T.theSpecialist}</p>
                        <div className="grid grid-cols-1 gap-3 sm:gap-4">
                          {professionals
                            .filter(p => !service.enabledProfessionalIds?.length || service.enabledProfessionalIds.includes(p.id))
                            .map(p => {
                              const isProSelected = currentSelection.proId === p.id;
                              return (
                                <button
                                  key={p.id}
                                  onClick={() => updateSelection(item.id, 'proId', p.id)}
                                  className={`p-4 rounded-2xl border text-left transition-all flex items-center gap-4 group ${isProSelected ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-500/10 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                                >
                                  <div className={`w-14 h-14 rounded-full border-[3px] overflow-hidden shrink-0 transition-colors shadow-sm ${isProSelected ? 'border-rose-400' : 'border-slate-100 group-hover:border-slate-200'}`}>
                                    {p.photoUrl ? <img src={p.photoUrl} className="w-full h-full object-cover" alt={p.name} /> : (
                                      <div className="w-full h-full flex items-center justify-center text-sm font-black bg-slate-100 text-slate-400">
                                        {p.name.slice(0, 2).toUpperCase()}
                                      </div>
                                    )}
                                  </div>
                                  <div>
                                    <p className={`text-base font-bold leading-tight mb-1 ${isProSelected ? 'text-rose-600' : 'text-slate-800 group-hover:text-slate-900'}`}>
                                      {p.name}
                                    </p>
                                    <div className="flex text-amber-400"><Star size={12} fill="currentColor"/><Star size={12} fill="currentColor"/><Star size={12} fill="currentColor"/><Star size={12} fill="currentColor"/><Star size={12} fill="currentColor"/></div>
                                  </div>
                                </button>
                              );
                            })}
                        </div>
                      </div>

                      {/* Date & Time */}
                      <div className="space-y-6 sm:space-y-8 w-full">
                        <div>
                          <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-4 sm:mb-5 flex items-center gap-2"><CalendarIcon size={16} className="text-rose-400"/> 2. Data Desejada</p>
                          <div className="relative w-full">
                            <CalendarIcon size={20} className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                              type="date"
                              min={todayString}
                              className="w-full h-12 sm:h-14 pl-12 sm:pl-14 pr-4 sm:pr-5 bg-white border border-slate-200 rounded-2xl outline-none text-sm sm:text-base font-bold text-slate-800 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all cursor-pointer shadow-sm box-border"
                              value={currentSelection.date}
                              onChange={e => updateSelection(item.id, 'date', e.target.value)}
                            />
                          </div>
                        </div>

                        {currentSelection.date && (
                          <div className="animate-in fade-in slide-in-from-top-4 duration-500">
                            <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-5 flex items-center gap-2"><Clock size={16} className="text-rose-400"/> 3. Horário</p>

                            {!currentSelection.proId && (
                              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-500 text-sm font-semibold text-center">
                                Selecione {T.aSpecialist} para visualizar a agenda.
                              </div>
                            )}

                            {currentSelection.proId && slots.length > 0 && (
                              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3 w-full">
                                {slots.map(time => (
                                  <button
                                    key={time}
                                    onClick={() => updateSelection(item.id, 'time', time)}
                                    className={`h-12 rounded-2xl text-sm font-bold transition-all border shadow-sm w-full box-border ${currentSelection.time === time ? 'bg-rose-500 text-white border-rose-500 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)] scale-105' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'}`}
                                  >
                                    {time}
                                  </button>
                                ))}
                              </div>
                            )}

                            {showWaitlistCta && (
                              <div className="p-6 rounded-2xl bg-rose-50 border border-rose-100 text-center">
                                <p className="text-base font-black text-rose-600 mb-2">Agenda Completa</p>
                                <p className="text-sm text-rose-500/80 mb-5 font-medium">Não há horários vagos neste dia.</p>
                                <div className="flex flex-col sm:flex-row gap-3 justify-center w-full">
                                  <button
                                    type="button"
                                    onClick={() => openWaitlistModal(item.id)}
                                    className="w-full sm:w-auto h-12 px-6 rounded-full bg-white text-rose-600 text-sm font-bold border border-rose-200 hover:bg-rose-50 transition-colors flex items-center justify-center gap-2 shadow-sm"
                                  >
                                    <CalendarCheck size={18} /> Avise-me se vagar
                                  </button>
                                  {waitlistJoinedByItemId[item.id] && (
                                    <div className="w-full sm:w-auto h-12 px-6 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 text-sm font-bold flex items-center justify-center gap-2 shadow-sm">
                                      <CheckCircle2 size={18} /> Fila Confirmada
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}

              {/* Validation Warning */}
              {!isConfigurationValid && items.length > 0 && (
                <div className="p-5 rounded-2xl bg-amber-50 border border-amber-100 flex items-center gap-4 text-amber-700 shadow-sm">
                  <AlertTriangle size={24} className="shrink-0 text-amber-500" />
                  <p className="text-sm font-bold">Por favor, preencha todos os campos obrigatórios ({T.specialistLower}, data e horário) para continuar.</p>
                </div>
              )}

              {/* Next Button Floating Desktop/Mobile */}
              <div className="fixed bottom-0 left-0 right-0 p-4 sm:p-8 z-40 pb-[calc(1rem+env(safe-area-inset-bottom))] pointer-events-none bg-gradient-to-t from-slate-50 via-slate-50/80 to-transparent pt-12">
                <div className="max-w-4xl mx-auto flex justify-end pointer-events-auto w-full">
                   <button
                    disabled={!isConfigurationValid}
                    onClick={() => {
                      setStep(3);
                    }}
                    className={`${mobilePrimaryButtonBase} bg-slate-900 hover:bg-slate-800 text-white shadow-[0_10px_30px_rgba(15,23,42,0.3)] active:scale-[0.99] w-full sm:w-auto sm:px-10 sm:min-h-[64px] disabled:bg-slate-300 disabled:shadow-none`}
                  >
                    Avançar para o Resumo <ArrowRight size={22} />
                  </button>
                </div>
              </div>
            </div>
          )}</>
  );
}
