import React from 'react';
import { Card, Input } from '@/pages/public-booking/ui';
import { User, AlertTriangle, LogOut, Loader2, ArrowRight, Users, ChevronRight, Heart } from 'lucide-react';
import { createPublicAgendaCustomerProfile, getPublicAgendaCustomerProfiles } from '@/services/publicAgenda';
import { OrderSummaryColumn } from '@/pages/public-booking/OrderSummaryColumn';

export function ConfirmDetailsColumn({ customerSession, authMode, setAuthMode, setAuthError, pp, authError, handleCustomerLogout, authForm, setAuthForm, isAuthPasswordValid, handleAuthSubmit, authLoading, mobilePrimaryButtonBase, profilesError, profilesLoading, samePerson, singleAttendeeProfileId, setSingleAttendeeProfileId, setNewProfileTargetItemId, scrollToNewProfile, profiles, selectedItemsDetailed, selections, updateSelection, isAttendeeAssignmentValid, newProfileForm, setNewProfileForm, resolvedCompanyId, setProfilesError, setProfilesLoading, setProfiles, newProfileTargetItemId, items, mobileSecondaryButtonBase, totalPrice, bookingPayEnabled, bookingPayHasAnyMethod, singleSelectedDepositEnabled, singleSelectedService, bookingPayAllowDeposit, singleDepositAmount, setBookingPayMode, bookingPayMode, bookingPayAllowFull, bookingPayCanPix, setBookingPayMethod, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, setBookingPayPayerEmail, bookingPayCardNumber, setBookingPayCardNumber, bookingPayCardName, setBookingPayCardName, bookingPayCardExpMonth, setBookingPayCardExpMonth, bookingPayCardExpYear, setBookingPayCardExpYear, bookingPayCardCvv, setBookingPayCardCvv, bookingPayCardDoc, setBookingPayCardDoc, lgpdAccepted, setLgpdAccepted, handleFinalSubmit, submitting, isConfigurationValid }: { customerSession: import("@/pages/public-booking/types").CustomerSession; authMode: "login" | "register"; setAuthMode: React.Dispatch<React.SetStateAction<"login" | "register">>; setAuthError: React.Dispatch<React.SetStateAction<string>>; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; authError: string; handleCustomerLogout: () => void; authForm: { identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }; setAuthForm: React.Dispatch<React.SetStateAction<{ identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }>>; isAuthPasswordValid: boolean; handleAuthSubmit: () => Promise<import("@/pages/public-booking/types").CustomerSession>; authLoading: boolean; mobilePrimaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed box-border"; profilesError: string; profilesLoading: boolean; samePerson: boolean; singleAttendeeProfileId: string; setSingleAttendeeProfileId: React.Dispatch<React.SetStateAction<string>>; setNewProfileTargetItemId: React.Dispatch<React.SetStateAction<string>>; scrollToNewProfile: () => void; profiles: import("@/services/publicAgenda").PublicAgendaCustomerProfile[]; selectedItemsDetailed: { item: import("@/pages/public-booking/types").BookingItem; service: import("@/services/publicAgenda").PublicAgendaService; selection: import("@/pages/public-booking/types").ItemSelection; }[]; selections: import("@/pages/public-booking/types").SelectionState; updateSelection: (itemId: string, field: keyof import("@/pages/public-booking/types").ItemSelection, value: string) => void; isAttendeeAssignmentValid: boolean; newProfileForm: { name: string; birthDate: string; }; setNewProfileForm: React.Dispatch<React.SetStateAction<{ name: string; birthDate: string; }>>; resolvedCompanyId: string; setProfilesError: React.Dispatch<React.SetStateAction<string>>; setProfilesLoading: React.Dispatch<React.SetStateAction<boolean>>; setProfiles: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaCustomerProfile[]>>; newProfileTargetItemId: string; items: import("@/pages/public-booking/types").BookingItem[]; mobileSecondaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-bold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed box-border"; totalPrice: number; bookingPayEnabled: boolean; bookingPayHasAnyMethod: boolean; singleSelectedDepositEnabled: boolean; singleSelectedService: import("@/services/publicAgenda").PublicAgendaService; bookingPayAllowDeposit: boolean; singleDepositAmount: number; setBookingPayMode: React.Dispatch<React.SetStateAction<"deposit" | "full">>; bookingPayMode: "deposit" | "full"; bookingPayAllowFull: boolean; bookingPayCanPix: boolean; setBookingPayMethod: React.Dispatch<React.SetStateAction<"pix" | "card">>; bookingPayMethod: "pix" | "card"; bookingPayCanCard: boolean; bookingPayPayerEmail: string; setBookingPayPayerEmail: React.Dispatch<React.SetStateAction<string>>; bookingPayCardNumber: string; setBookingPayCardNumber: React.Dispatch<React.SetStateAction<string>>; bookingPayCardName: string; setBookingPayCardName: React.Dispatch<React.SetStateAction<string>>; bookingPayCardExpMonth: string; setBookingPayCardExpMonth: React.Dispatch<React.SetStateAction<string>>; bookingPayCardExpYear: string; setBookingPayCardExpYear: React.Dispatch<React.SetStateAction<string>>; bookingPayCardCvv: string; setBookingPayCardCvv: React.Dispatch<React.SetStateAction<string>>; bookingPayCardDoc: string; setBookingPayCardDoc: React.Dispatch<React.SetStateAction<string>>; lgpdAccepted: boolean; setLgpdAccepted: React.Dispatch<React.SetStateAction<boolean>>; handleFinalSubmit: (e: React.FormEvent<Element>) => Promise<void>; submitting: boolean; isConfigurationValid: boolean }) {
  return (
<div className="grid lg:grid-cols-12 gap-6 lg:gap-10 pb-[calc(8rem+env(safe-area-inset-bottom))]">
                <div className="lg:col-span-7 space-y-6 lg:space-y-8 w-full max-w-full">
                
                {/* Auth Card */}
                <Card className="p-4 sm:p-8 md:p-10 border-slate-200 w-full max-w-full box-border">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8 pb-5 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-500 flex items-center justify-center shadow-sm shrink-0">
                        <User size={24} strokeWidth={2.5} />
                      </div>
                      <div>
                        <h2 className="text-lg sm:text-xl font-black text-slate-900">{customerSession ? 'Sua Conta' : authMode === 'login' ? 'Identificação' : 'Criar Perfil'}</h2>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">Ambiente seguro e protegido.</p>
                      </div>
                    </div>
                    {!customerSession && (
                      <button
                        type="button"
                        onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(null); }}
                        className="w-full sm:w-auto text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-full shadow-sm text-center"
                      >
                        {authMode === 'login' ? pp.newHere : 'Já sou cliente'}
                      </button>
                    )}
                  </div>

                  {authError && (
                    <div className="mb-8 p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3 shadow-sm">
                      <AlertTriangle size={20} /> {authError}
                    </div>
                  )}

                  {customerSession ? (
                    <div className="p-4 sm:p-6 rounded-2xl sm:rounded-3xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5 relative shadow-sm w-full box-border">
                      <button onClick={handleCustomerLogout} className="absolute top-4 right-4 text-slate-400 hover:text-red-500 transition-colors flex items-center gap-1.5 text-xs font-bold bg-white px-3 py-1.5 rounded-full border border-slate-200 shadow-sm" title="Sair">
                        Sair <LogOut size={14} />
                      </button>
                      <div className="flex items-center gap-4 w-full">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-rose-500 flex items-center justify-center shrink-0 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)]">
                          <span className="text-xl sm:text-2xl font-black text-white">{String(customerSession.customer.name || '?').slice(0, 1).toUpperCase()}</span>
                        </div>
                        <div className="pr-12 min-w-0 flex-1">
                          <p className="text-lg sm:text-xl font-black text-slate-900 mb-1 truncate">{customerSession.customer.name}</p>
                          <p className="text-xs sm:text-sm font-medium text-slate-500 truncate">{customerSession.customer.email || customerSession.customer.phone}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {authMode === 'register' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                          <Input placeholder="Seu nome completo" value={authForm.name} onChange={e => setAuthForm(p => ({ ...p, name: e.target.value }))} />
                          <Input placeholder="WhatsApp com DDD" value={authForm.phone} onChange={e => setAuthForm(p => ({ ...p, phone: e.target.value }))} />
                          <Input type="date" value={authForm.birthDate} onChange={e => setAuthForm(p => ({ ...p, birthDate: e.target.value }))} />
                        </div>
                      )}
                      <Input
                        placeholder={authMode === 'login' ? 'WhatsApp ou E-mail' : 'Seu melhor e-mail'}
                        value={authMode === 'login' ? authForm.identifier : authForm.email}
                        onChange={e => setAuthForm(p => ({ ...p, [authMode === 'login' ? 'identifier' : 'email']: e.target.value }))}
                      />
                      <Input type="password" placeholder="Sua Senha Segura" value={authForm.password} onChange={e => setAuthForm(p => ({ ...p, password: e.target.value }))} />
                      {authForm.password.length > 0 && !isAuthPasswordValid ? (
                        <div className="text-xs font-semibold text-rose-500">
                          A senha precisa ter no mínimo 6 caracteres.
                        </div>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleAuthSubmit}
                        disabled={authLoading || !isAuthPasswordValid}
                        className={`${mobilePrimaryButtonBase} mt-4 bg-slate-900 hover:bg-slate-800 text-white shadow-[0_8px_20px_rgba(15,23,42,0.2)] w-full`}
                      >
                        {authLoading ? <Loader2 className="animate-spin" size={22} /> : <ArrowRight size={22} />}
                        {authMode === 'login' ? 'Acessar Conta' : 'Criar Perfil'}
                      </button>
                    </div>
                  )}
                </Card>

                {/* Attendees Card */}
                <Card className="p-4 sm:p-8 md:p-10 border-slate-200 w-full max-w-full box-border">
                  <div className="flex items-center gap-4 mb-6 sm:mb-8 pb-5 border-b border-slate-100">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-500 flex items-center justify-center shadow-sm shrink-0">
                      <Users size={24} strokeWidth={2.5} />
                    </div>
                    <div>
                      <h2 className="text-lg sm:text-xl font-black text-slate-900">{pp.clientId}</h2>
                      <p className="text-xs sm:text-sm font-medium text-slate-500">Confirme quem irá realizar os {pp.serviceWords}.</p>
                    </div>
                  </div>

                  {!customerSession && (
                    <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 text-base font-medium text-slate-500 text-center">
                      Acesse sua conta acima para configurar os nomes da reserva.
                    </div>
                  )}

                  {customerSession && (
                    <div className="space-y-8">
                      {profilesError && (
                        <div className="p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3">
                          <AlertTriangle size={20} /> {profilesError}
                        </div>
                      )}

                      {profilesLoading ? (
                        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-100 text-slate-500 text-sm font-bold flex items-center justify-center gap-3">
                          <Loader2 className="animate-spin" size={20} /> Sincronizando dados...
                        </div>
                      ) : (
                        <>
                          {samePerson === true && (
                            <div className="space-y-4">
                              <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">Para quem é a reserva?</p>
                              <div className="relative">
                                <select
                                  value={singleAttendeeProfileId}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    if (v === '__new__') {
                                      setSingleAttendeeProfileId('self');
                                      setNewProfileTargetItemId(null);
                                      scrollToNewProfile();
                                      return;
                                    }
                                    setSingleAttendeeProfileId(v);
                                  }}
                                  className="w-full h-12 sm:h-14 px-4 sm:px-5 rounded-2xl bg-white border border-slate-200 text-sm sm:text-base font-bold text-slate-800 outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 transition-all appearance-none cursor-pointer shadow-sm box-border"
                                >
                                  {(profiles.length ? profiles : [{ id: 'self', name: customerSession.customer.name } as any]).map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}{p.id === 'self' ? ' (Titular)' : ''}</option>
                                  ))}
                                  <option value="__new__">+ Adicionar nova pessoa...</option>
                                </select>
                                <ChevronRight className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none rotate-90" size={20} />
                              </div>
                            </div>
                          )}

                          {samePerson === false && (
                            <div className="space-y-5">
                              <p className="text-[11px] font-black uppercase tracking-widest text-slate-400 mb-3">Quem fará cada serviço?</p>
                              {selectedItemsDetailed.map(({ item, service }) => {
                                const sel = selections[item.id];
                                return (
                                  <div key={item.id} className="p-6 rounded-[2rem] bg-slate-50 border border-slate-100 shadow-sm">
                                    <div className="flex justify-between items-center mb-5">
                                      <div>
                                        <p className="text-lg font-black text-slate-800">{service.name}</p>
                                        <p className="text-sm text-rose-500 mt-1 font-bold">{sel?.date ? sel.date.split('-').reverse().join('/') : '--'} às {sel?.time || '--'}</p>
                                      </div>
                                    </div>
                                    <div className="relative">
                                      <select
                                        value={sel?.attendeeProfileId || ''}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          if (v === '__new__') {
                                            setNewProfileTargetItemId(item.id);
                                            scrollToNewProfile();
                                            return;
                                          }
                                          updateSelection(item.id, 'attendeeProfileId', v);
                                        }}
                                        className="w-full h-12 sm:h-14 px-4 sm:px-5 rounded-2xl bg-white border border-slate-200 text-sm font-bold text-slate-800 outline-none focus:ring-4 focus:ring-rose-500/10 focus:border-rose-400 transition-all appearance-none cursor-pointer shadow-sm box-border"
                                      >
                                        <option value="" disabled>Selecione a pessoa...</option>
                                        {profiles.map((p) => (
                                          <option key={p.id} value={p.id}>{p.name}{p.id === 'self' ? ' (Titular)' : ''}</option>
                                        ))}
                                        <option value="__new__">+ Adicionar nova pessoa...</option>
                                      </select>
                                      <ChevronRight className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none rotate-90" size={18} />
                                    </div>
                                  </div>
                                );
                              })}

                              {!isAttendeeAssignmentValid && (
                                <div className="p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3 mt-4 shadow-sm">
                                  <AlertTriangle size={20} /> Por favor, defina quem fará cada {pp.serviceWord}.
                                </div>
                              )}
                            </div>
                          )}

                          <div id="new-profile-section" className="pt-8 mt-8 border-t border-slate-100">
                            <p className="text-[11px] font-black uppercase tracking-widest text-rose-500 mb-5 flex items-center gap-2"><Heart size={16}/> Cadastrar Amiga / Dependente</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                              <Input placeholder="Nome Completo" value={newProfileForm.name} onChange={(e) => setNewProfileForm((p) => ({ ...p, name: e.target.value }))} />
                              <Input type="date" value={newProfileForm.birthDate} onChange={(e) => setNewProfileForm((p) => ({ ...p, birthDate: e.target.value }))} />
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!resolvedCompanyId) return;
                                if (!customerSession?.token) return;
                                const name = String(newProfileForm.name || '').trim();
                                const birthDate = String(newProfileForm.birthDate || '').trim();
                                if (!name || !birthDate) {
                                  setProfilesError('Informe o nome e data de nascimento.');
                                  return;
                                }
                                setProfilesError(null);
                                setProfilesLoading(true);
                                try {
                                  const created = await createPublicAgendaCustomerProfile({ companyId: resolvedCompanyId, token: customerSession.token, name, birthDate });
                                  const createdId = created?.profile?.id;
                                  const resp = await getPublicAgendaCustomerProfiles({ companyId: resolvedCompanyId, token: customerSession.token });
                                  setProfiles(Array.isArray(resp?.profiles) ? resp.profiles : []);
                                  setNewProfileForm({ name: '', birthDate: '' });
                                  if (createdId) {
                                    if (samePerson === true) setSingleAttendeeProfileId(createdId);
                                    if (samePerson === false) {
                                      const target = newProfileTargetItemId ? items.find((it) => it.id === newProfileTargetItemId) : null;
                                      if (target) {
                                        updateSelection(target.id, 'attendeeProfileId', createdId);
                                      } else {
                                        const firstUnassigned = items.find((it) => !selections[it.id]?.attendeeProfileId);
                                        if (firstUnassigned) updateSelection(firstUnassigned.id, 'attendeeProfileId', createdId);
                                      }
                                    }
                                  }
                                  setNewProfileTargetItemId(null);
                                } catch (err: any) {
                                  setProfilesError(String(err?.message || 'Falha ao adicionar pessoa.'));
                                } finally {
                                  setProfilesLoading(false);
                                }
                              }}
                              className={`${mobileSecondaryButtonBase} mt-4 sm:mt-5 bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 shadow-sm w-full sm:w-auto sm:px-8`}
                            >
                              Salvar Novo Nome
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </Card>
                </div>

                {/* Order Summary Sidebar */}
                <OrderSummaryColumn selectedItemsDetailed={selectedItemsDetailed} selections={selections} totalPrice={totalPrice} bookingPayEnabled={bookingPayEnabled} bookingPayHasAnyMethod={bookingPayHasAnyMethod} singleSelectedDepositEnabled={singleSelectedDepositEnabled} singleSelectedService={singleSelectedService} bookingPayAllowDeposit={bookingPayAllowDeposit} singleDepositAmount={singleDepositAmount} setBookingPayMode={setBookingPayMode} bookingPayMode={bookingPayMode} bookingPayAllowFull={bookingPayAllowFull} bookingPayCanPix={bookingPayCanPix} setBookingPayMethod={setBookingPayMethod} bookingPayMethod={bookingPayMethod} bookingPayCanCard={bookingPayCanCard} bookingPayPayerEmail={bookingPayPayerEmail} setBookingPayPayerEmail={setBookingPayPayerEmail} bookingPayCardNumber={bookingPayCardNumber} setBookingPayCardNumber={setBookingPayCardNumber} bookingPayCardName={bookingPayCardName} setBookingPayCardName={setBookingPayCardName} bookingPayCardExpMonth={bookingPayCardExpMonth} setBookingPayCardExpMonth={setBookingPayCardExpMonth} bookingPayCardExpYear={bookingPayCardExpYear} setBookingPayCardExpYear={setBookingPayCardExpYear} bookingPayCardCvv={bookingPayCardCvv} setBookingPayCardCvv={setBookingPayCardCvv} bookingPayCardDoc={bookingPayCardDoc} setBookingPayCardDoc={setBookingPayCardDoc} lgpdAccepted={lgpdAccepted} setLgpdAccepted={setLgpdAccepted} handleFinalSubmit={handleFinalSubmit} submitting={submitting} authLoading={authLoading} isConfigurationValid={isConfigurationValid} samePerson={samePerson} isAttendeeAssignmentValid={isAttendeeAssignmentValid} mobilePrimaryButtonBase={mobilePrimaryButtonBase} />
              </div>
  );
}
