import React from 'react';
import { Card, Input } from '@/pages/public-booking/ui';
import { LogOut, Calendar as CalendarIcon, Clock, Star, AlertCircle, Loader2, User, Heart, ChevronRight, Stamp } from 'lucide-react';
import { LoyaltyCardTab, usePublicLoyalty } from '@/pages/public-booking/LoyaltyCardTab';
import { CustomerTabKey } from '@/pages/public-booking/types';
import { formatDateTimeBR, isoToDateTimeLocalValue } from '@/pages/public-booking/format';
import { cancelPublicAgendaBooking } from '@/services/publicAgenda';

export function CustomerPanelCard({ pp, hint, customerSession, handleCustomerLogout, ui, setCustomerTab, setClubPageOpen, variant, setCustomerDrawerOpen, customerTab, bookingsError, bookingsLoading, bookingsUpcoming, services, professionals, setRescheduleBooking, setRescheduleError, setRescheduleForm, setRescheduleModalOpen, resolvedCompanyId, reloadCustomerBookings, setBookingsError, bookingsPast, clubMeSubscribed, clubMeMpStatus, clubMeError, authMode, setAuthMode, setAuthError, authForm, setAuthForm, isAuthPasswordValid, authError, authLoading, handleAuthSubmit }: { pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; hint: string; customerSession: import("@/pages/public-booking/types").CustomerSession; handleCustomerLogout: () => void; ui: import("@/services/publicAgenda").PublicAgendaUiConfig; setCustomerTab: React.Dispatch<React.SetStateAction<import("@/pages/public-booking/types").CustomerTabKey>>; setClubPageOpen: React.Dispatch<React.SetStateAction<boolean>>; variant: "drawer" | "navbar"; setCustomerDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>; customerTab: import("@/pages/public-booking/types").CustomerTabKey; bookingsError: string; bookingsLoading: boolean; bookingsUpcoming: import("@/services/publicAgenda").PublicAgendaBooking[]; services: import("@/services/publicAgenda").PublicAgendaService[]; professionals: import("@/services/publicAgenda").PublicAgendaProfessional[]; setRescheduleBooking: React.Dispatch<React.SetStateAction<import("@/services/publicAgenda").PublicAgendaBooking>>; setRescheduleError: React.Dispatch<React.SetStateAction<string>>; setRescheduleForm: React.Dispatch<React.SetStateAction<{ date: string; time: string; professionalKey: string; }>>; setRescheduleModalOpen: React.Dispatch<React.SetStateAction<boolean>>; resolvedCompanyId: string; reloadCustomerBookings: (session: import("@/pages/public-booking/types").CustomerSession) => Promise<void>; setBookingsError: React.Dispatch<React.SetStateAction<string>>; bookingsPast: import("@/services/publicAgenda").PublicAgendaBooking[]; clubMeSubscribed: boolean; clubMeMpStatus: string; clubMeError: string; authMode: "login" | "register"; setAuthMode: React.Dispatch<React.SetStateAction<"login" | "register">>; setAuthError: React.Dispatch<React.SetStateAction<string>>; authForm: { identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }; setAuthForm: React.Dispatch<React.SetStateAction<{ identifier: string; password: string; name: string; phone: string; email: string; birthDate: string; }>>; isAuthPasswordValid: boolean; authError: string; authLoading: boolean; handleAuthSubmit: () => Promise<import("@/pages/public-booking/types").CustomerSession> }) {
  const loyalty = usePublicLoyalty(resolvedCompanyId, customerSession?.token);
  const rewardName = (loyalty?.rewardServiceKey && services.find((s) => s.id === loyalty.rewardServiceKey)?.name) || 'serviço';
  return (
<div>
        <div className="mb-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{pp.clientArea}</p>
          <p className="text-xs text-slate-500 mt-1">{hint}</p>
        </div>

        <Card className="p-5 relative border-slate-100 shadow-md">
          {customerSession ? (
            <>
              <button
                onClick={handleCustomerLogout}
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-50 text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors flex items-center justify-center"
                title="Sair"
                type="button"
              >
                <LogOut size={14} />
              </button>

              <div className="flex items-center gap-4 pr-10">
                <div className="w-12 h-12 rounded-full bg-rose-100 flex items-center justify-center shrink-0 border border-rose-200">
                  <span className="text-lg font-bold text-rose-600">
                    {String(customerSession.customer?.name || '?').trim().slice(0, 1).toUpperCase()}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-base font-bold text-slate-800 truncate">{customerSession.customer?.name || 'Sua conta'}</div>
                  <div className="text-sm text-slate-500 truncate">{customerSession.customer?.email || customerSession.customer?.phone || ''}</div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                {(
                  [
                    { key: 'agendamentos', label: 'Horários', icon: CalendarIcon },
                    { key: 'historico', label: 'Histórico', icon: Clock },
                    ...(loyalty ? [{ key: 'fidelidade', label: 'Fidelidade', icon: Stamp }] : []),
                    ...(ui?.subscriptionClub?.enabled ? [{ key: 'clube', label: 'Clube', icon: Star }] : []),
                  ] as Array<{ key: CustomerTabKey; label: string; icon: any }>
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setCustomerTab(t.key);
                      if (t.key === 'clube') {
                        setClubPageOpen(true);
                        if (variant === 'drawer') setCustomerDrawerOpen(false);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-xs font-semibold transition-all ${customerTab === t.key ? 'bg-rose-500 text-white shadow-sm' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                  >
                    <t.icon size={14} /> {t.label}
                  </button>
                ))}
              </div>

              {bookingsError ? (
                <div className="mt-4 p-3 rounded-2xl bg-red-50 border border-red-100 text-red-500 text-sm font-medium flex items-center gap-2">
                  <AlertCircle size={16} /> {bookingsError}
                </div>
              ) : null}

              <div className="mt-5">
                {bookingsLoading ? (
                  <div className="text-sm text-slate-500 flex items-center justify-center gap-2 py-4">
                    <Loader2 className="animate-spin" size={16} /> Carregando...
                  </div>
                ) : customerTab === 'agendamentos' ? (
                  <div className="space-y-3">
                    {(bookingsUpcoming || []).length === 0 ? (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-500 text-center">Nenhum horário marcado.</div>
                    ) : (
                      <div className="max-h-[50vh] overflow-y-auto pr-2 space-y-3">
                        {(bookingsUpcoming || []).slice(0, 200).map((b) => {
                          const dt = formatDateTimeBR(b.startsAt);
                          const serviceName = b.serviceKey ? (services.find((s) => s.id === b.serviceKey)?.name || b.serviceKey) : '—';
                          const proName = b.professionalKey ? (professionals.find((p) => p.id === b.professionalKey)?.name || b.professionalKey) : '—';
                          const who = b.attendeeName || b.customerName || null;
                          return (
                            <div key={b.id} className="p-4 rounded-2xl border border-slate-100 bg-white shadow-sm">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-slate-800 truncate mb-1">{serviceName}</div>
                                  <div className="text-xs text-slate-500 flex items-center gap-1 mb-1">
                                    <CalendarIcon size={12} className="text-rose-400"/> {dt.date} às {dt.time}
                                  </div>
                                  <div className="text-xs text-slate-500 flex items-center gap-1">
                                    <User size={12} className="text-rose-400"/> {proName}
                                  </div>
                                  {who ? <div className="text-xs text-slate-400 mt-2 italic flex items-center gap-1"><Heart size={10}/> Para: {who}</div> : null}
                                </div>
                                <div className="flex flex-col gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRescheduleBooking(b);
                                      setRescheduleError(null);
                                      const local = isoToDateTimeLocalValue(b.startsAt);
                                      const [datePart, timePart] = String(local || '').split('T');
                                      setRescheduleForm({
                                        date: String(datePart || '').trim(),
                                        time: String(timePart || '').trim().slice(0, 5),
                                        professionalKey: b.professionalKey || null,
                                      });
                                      setRescheduleModalOpen(true);
                                      if (variant === 'drawer') setCustomerDrawerOpen(false);
                                    }}
                                    className="px-3 h-8 rounded-full text-xs font-semibold bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors"
                                  >
                                    Remarcar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!customerSession?.token) return;
                                      try {
                                        await cancelPublicAgendaBooking({ companyId: resolvedCompanyId, token: customerSession.token, id: b.id });
                                        await reloadCustomerBookings(customerSession);
                                      } catch (e: any) {
                                        setBookingsError(String(e?.message || 'Falha ao cancelar'));
                                      }
                                    }}
                                    className="px-3 h-8 rounded-full text-xs font-semibold bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : customerTab === 'historico' ? (
                  <div className="space-y-3">
                    {(bookingsPast || []).length === 0 ? (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-500 text-center">Sem histórico de visitas.</div>
                    ) : (
                      <div className="max-h-[50vh] overflow-y-auto pr-2 space-y-3">
                        {(bookingsPast || []).slice(0, 300).map((b) => {
                          const dt = formatDateTimeBR(b.startsAt);
                          const serviceName = b.serviceKey ? (services.find((s) => s.id === b.serviceKey)?.name || b.serviceKey) : '—';
                          const proName = b.professionalKey ? (professionals.find((p) => p.id === b.professionalKey)?.name || b.professionalKey) : '—';
                          return (
                            <div key={b.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50">
                              <div className="text-sm font-bold text-slate-700 truncate">{serviceName}</div>
                              <div className="text-xs text-slate-500 mt-1">{dt.date} · {dt.time} · {proName}</div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : customerTab === 'fidelidade' && loyalty ? (
                  <LoyaltyCardTab loyalty={loyalty} rewardName={rewardName} />
                ) : (
                  <div className="space-y-3">
                    {ui?.subscriptionClub?.enabled ? (
                      <>
                        <div className="p-5 rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50 border border-rose-100">
                          <div className="text-sm font-bold text-rose-600 flex items-center gap-1.5 mb-3"><Star size={16}/> {ui?.subscriptionClub?.title || 'Clube Studio'}</div>
                          <div className="flex items-center justify-between">
                            <div className="text-sm text-slate-700">
                              {clubMeSubscribed ? <span>Status: <strong className="text-rose-600">{clubMeMpStatus || 'Ativo'}</strong></span> : <span className="text-slate-500">Você ainda não é assinante</span>}
                            </div>
                            <button
                              type="button"
                              onClick={() => setClubPageOpen(true)}
                              className="text-xs font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 bg-white px-3 py-1.5 rounded-full shadow-sm"
                            >
                              Ver Planos <ChevronRight size={14} />
                            </button>
                          </div>
                        </div>
                        {clubMeError ? (
                          <div className="p-3 rounded-2xl bg-red-50 border border-red-100 text-red-500 text-xs font-medium flex items-center gap-2">
                            <AlertCircle size={14} /> {clubMeError}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-500 text-center">
                        Clube indisponível no momento.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-6 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-lg font-bold text-slate-800">{authMode === 'login' ? pp.welcomeBack : 'Novo Perfil'}</div>
                  <div className="text-sm text-slate-500">Para agendar seus horários</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                    setAuthError(null);
                  }}
                  className="text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors bg-rose-50 px-3 py-1.5 rounded-full"
                >
                  {authMode === 'login' ? 'Cadastrar' : 'Já possuo conta'}
                </button>
              </div>

              {authMode === 'register' ? (
                <div className="grid grid-cols-1 gap-3">
                  <Input placeholder="Seu nome completo" value={authForm.name} onChange={(e) => setAuthForm((p) => ({ ...p, name: e.target.value }))} />
                  <Input placeholder="WhatsApp" value={authForm.phone} onChange={(e) => setAuthForm((p) => ({ ...p, phone: e.target.value }))} />
                  <Input type="date" value={authForm.birthDate} onChange={(e) => setAuthForm((p) => ({ ...p, birthDate: e.target.value }))} />
                  <Input placeholder="Seu melhor e-mail" value={authForm.email} onChange={(e) => setAuthForm((p) => ({ ...p, email: e.target.value }))} />
                  <Input type="password" placeholder="Crie uma senha segura" value={authForm.password} onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))} />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  <Input placeholder="E-mail ou WhatsApp" value={authForm.identifier} onChange={(e) => setAuthForm((p) => ({ ...p, identifier: e.target.value }))} />
                  <Input type="password" placeholder="Sua senha" value={authForm.password} onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))} />
                </div>
              )}

              {authForm.password.length > 0 && !isAuthPasswordValid ? (
                <div className="mt-3 text-xs font-semibold text-rose-500">
                  A senha precisa ter no mínimo 6 caracteres.
                </div>
              ) : null}

              {authError ? (
                <div className="mt-4 p-3 rounded-2xl bg-red-50 border border-red-100 text-red-500 text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={16} /> {authError}
                </div>
              ) : null}

              <button
                type="button"
                disabled={authLoading || !isAuthPasswordValid}
                onClick={async () => {
                  const session = await handleAuthSubmit();
                  if (session?.token) setCustomerTab('agendamentos');
                }}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 h-12 rounded-full bg-rose-500 text-white text-base font-bold hover:bg-rose-600 transition-colors disabled:opacity-50 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)]"
              >
                {authLoading ? <Loader2 className="animate-spin" size={18} /> : null}
                {authMode === 'login' ? 'Acessar' : 'Criar Conta'}
              </button>
            </>
          )}
        </Card>
      </div>
  );
}
