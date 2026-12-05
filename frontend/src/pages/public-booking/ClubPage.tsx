import React from 'react';
import { ChevronLeft, Star, AlertCircle, Check, CreditCard, ShieldCheck, Loader2 } from 'lucide-react';
import { Card, Badge, Input } from '@/pages/public-booking/ui';
import { formatMoneyBRLFromCents } from '@/pages/public-booking/format';

export function ClubPage({ clubPageOpen, setClubPageOpen, ui, selectedClubPlanImageUrl, clubMeSubscribed, clubMeMpStatus, clubMePlanId, clubMeError, clubPlans, clubSelectedPlanId, selectedClubPlan, setClubSelectedPlanId, clubNeedsCard, clubPayerEmail, setClubPayerEmail, clubCardNumber, setClubCardNumber, clubCardName, setClubCardName, clubCardExpMonth, setClubCardExpMonth, clubCardExpYear, setClubCardExpYear, clubCardCvv, setClubCardCvv, clubCardDoc, setClubCardDoc, clubMeLoading, clubActionLoading, handleSubscribeOrChangeClub, handleCancelClub }: { clubPageOpen: boolean; setClubPageOpen: React.Dispatch<React.SetStateAction<boolean>>; ui: import("@/services/publicAgenda").PublicAgendaUiConfig; selectedClubPlanImageUrl: string; clubMeSubscribed: boolean; clubMeMpStatus: string; clubMePlanId: string; clubMeError: string; clubPlans: any[]; clubSelectedPlanId: string; selectedClubPlan: any; setClubSelectedPlanId: React.Dispatch<React.SetStateAction<string>>; clubNeedsCard: boolean; clubPayerEmail: string; setClubPayerEmail: React.Dispatch<React.SetStateAction<string>>; clubCardNumber: string; setClubCardNumber: React.Dispatch<React.SetStateAction<string>>; clubCardName: string; setClubCardName: React.Dispatch<React.SetStateAction<string>>; clubCardExpMonth: string; setClubCardExpMonth: React.Dispatch<React.SetStateAction<string>>; clubCardExpYear: string; setClubCardExpYear: React.Dispatch<React.SetStateAction<string>>; clubCardCvv: string; setClubCardCvv: React.Dispatch<React.SetStateAction<string>>; clubCardDoc: string; setClubCardDoc: React.Dispatch<React.SetStateAction<string>>; clubMeLoading: boolean; clubActionLoading: boolean; handleSubscribeOrChangeClub: () => Promise<void>; handleCancelClub: () => Promise<void> }) {
  return (
<>{clubPageOpen ? (
        <div className="fixed inset-0 z-[130] bg-slate-50 overflow-y-auto">
          <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-lg border-b border-slate-100 shadow-sm">
            <div className="max-w-4xl mx-auto px-6 h-20 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setClubPageOpen(false)}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-full bg-slate-50 text-slate-600 text-sm font-bold hover:bg-slate-100 border border-slate-200 transition-colors"
              >
                <ChevronLeft size={18} /> Voltar
              </button>
              <div className="text-lg font-black text-slate-900 flex items-center gap-2"><Star size={20} className="text-amber-400" /> {ui?.subscriptionClub?.title || 'Clubes & Planos'}</div>
              <div className="w-24" />
            </div>
          </div>

          <div className="max-w-4xl mx-auto px-6 py-12 pb-32">
            {!ui?.subscriptionClub?.enabled ? (
              <Card className="p-10 text-center">
                <div className="text-2xl font-black text-slate-900 mb-3">Planos Indisponíveis</div>
                <div className="text-base font-medium text-slate-500">Não há planos ativos no momento.</div>
              </Card>
            ) : (
              <>
                <Card className="p-8 md:p-12 overflow-hidden relative">
                  {selectedClubPlanImageUrl ? (
                    <div className="mb-10 rounded-3xl overflow-hidden border border-slate-100 bg-slate-50 relative h-56 sm:h-72 shadow-sm">
                      <img src={selectedClubPlanImageUrl} alt="Banner do plano" className="absolute inset-0 w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/30 to-transparent" />
                      <div className="absolute bottom-8 left-8 right-8">
                         <h2 className="text-4xl font-black text-white">{ui?.subscriptionClub?.title || 'Plano Premium'}</h2>
                         <p className="text-slate-200 mt-2 text-base font-medium">{ui?.subscriptionClub?.description}</p>
                      </div>
                    </div>
                  ) : (
                     <div className="mb-10 text-center">
                        <h2 className="text-4xl font-black text-slate-900 mb-3">{ui?.subscriptionClub?.title || 'Planos Premium'}</h2>
                        <p className="text-slate-500 text-lg font-medium">{ui?.subscriptionClub?.description}</p>
                     </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 mb-8">
                    {clubMeSubscribed ? (
                      <Badge className="bg-emerald-50 text-emerald-600 border border-emerald-200 px-5 py-2 text-sm">Sua Assinatura está Ativa</Badge>
                    ) : (
                      <Badge className="bg-slate-100 text-slate-500 border border-slate-200 px-5 py-2 text-sm">Não assinante</Badge>
                    )}
                  </div>

                  {clubMeSubscribed && (
                    <div className="mt-6 grid grid-cols-2 gap-5 mb-10">
                      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Status</div>
                        <div className="text-lg font-black text-emerald-500 mt-1">{clubMeMpStatus || 'Ativo'}</div>
                      </div>
                      <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Plano Atual</div>
                        <div className="text-lg font-black text-slate-900 mt-1">{clubMePlanId || '—'}</div>
                      </div>
                    </div>
                  )}

                  {clubMeError ? (
                    <div className="mt-5 mb-8 p-5 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-bold flex items-center gap-3">
                      <AlertCircle size={20} /> {clubMeError}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {clubPlans.filter((p) => p?.enabled !== false).map((p: any) => {
                      const active = String(clubSelectedPlanId || '').trim()
                        ? String(p?.id || '') === String(clubSelectedPlanId)
                        : String(p?.id || '') === String(selectedClubPlan?.id || '');
                      return (
                        <button
                          key={String(p?.id || '')}
                          type="button"
                          onClick={() => setClubSelectedPlanId(String(p?.id || ''))}
                          className={`text-left rounded-3xl border p-8 transition-all ${active ? 'bg-rose-50 border-rose-400 ring-4 ring-rose-500/10 shadow-[0_8px_30px_rgb(var(--b-600)_/_0.1)]' : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-sm'}`}
                        >
                          <div className="flex items-start justify-between gap-5 mb-5">
                            <div className="min-w-0">
                              <div className="text-xl font-black text-slate-900">{String(p?.title || 'Plano')}</div>
                              {p?.description ? (
                                <div className="text-sm font-medium text-slate-500 mt-2 line-clamp-2">{String(p.description)}</div>
                              ) : null}
                            </div>
                            <div className="text-2xl font-black text-rose-500 shrink-0 text-right">
                              {formatMoneyBRLFromCents(p?.priceCents ?? null)}
                              <span className="block text-[11px] text-slate-400 font-bold mt-1 uppercase tracking-widest">por mês</span>
                            </div>
                          </div>

                          {Array.isArray(p?.benefits) && p.benefits.length > 0 ? (
                            <div className="mt-6 space-y-3 pt-6 border-t border-slate-200/60">
                              {p.benefits.slice(0, 5).map((b: any, idx: number) => (
                                <div key={`${String(p?.id)}-${idx}`} className="text-sm font-semibold text-slate-600 flex items-start gap-3">
                                  <Check size={18} className="mt-0.5 text-rose-400 shrink-0" strokeWidth={3} />
                                  <span>{String(b)}</span>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  {clubNeedsCard && (
                    <div className="mt-10 bg-slate-50 rounded-[2rem] border border-slate-200 p-8 space-y-5 shadow-sm">
                      <div className="text-lg font-black text-slate-800 flex items-center gap-3 mb-4">
                        <CreditCard size={24} className="text-rose-400" /> Detalhes do Pagamento
                      </div>
                      <Input value={clubPayerEmail} onChange={(e) => setClubPayerEmail(e.target.value)} placeholder="E-mail do titular" type="email" />
                      <Input value={clubCardNumber} onChange={(e) => setClubCardNumber(e.target.value)} placeholder="Número do cartão" />
                      <Input value={clubCardName} onChange={(e) => setClubCardName(e.target.value)} placeholder="Nome impresso no cartão" />
                      <div className="grid grid-cols-3 gap-4">
                        <Input value={clubCardExpMonth} onChange={(e) => setClubCardExpMonth(e.target.value)} placeholder="Mês (MM)" />
                        <Input value={clubCardExpYear} onChange={(e) => setClubCardExpYear(e.target.value)} placeholder="Ano (AAAA)" />
                        <Input value={clubCardCvv} onChange={(e) => setClubCardCvv(e.target.value)} placeholder="CVV" />
                      </div>
                      <Input value={clubCardDoc} onChange={(e) => setClubCardDoc(e.target.value)} placeholder="CPF do titular" />
                      <p className="text-xs font-bold text-slate-400 mt-4 pt-4 border-t border-slate-200 text-center flex items-center justify-center gap-2 uppercase tracking-widest"><ShieldCheck size={16}/> Pagamento Seguro via Mercado Pago</p>
                    </div>
                  )}

                  <div className="mt-10 space-y-5">
                    <button
                      type="button"
                      disabled={clubMeLoading || clubActionLoading}
                      onClick={handleSubscribeOrChangeClub}
                      className="w-full h-16 rounded-full bg-rose-500 text-white font-black text-lg hover:bg-rose-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-3 shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)]"
                    >
                      {(clubMeLoading || clubActionLoading) ? <Loader2 className="animate-spin" size={24} /> : <Check size={24} strokeWidth={3} />}
                      {clubMeSubscribed
                        ? (clubMePlanId && clubMePlanId !== String(selectedClubPlan?.id || '') ? 'Confirmar Troca de Plano' : 'Atualizar Meus Dados')
                        : 'Assinar Plano Selecionado'}
                    </button>

                    {clubMeSubscribed ? (
                      <button
                        type="button"
                        disabled={clubMeLoading || clubActionLoading}
                        onClick={handleCancelClub}
                        className="w-full h-14 rounded-full bg-white text-red-500 font-bold border border-slate-200 hover:bg-red-50 transition-colors disabled:opacity-50 shadow-sm"
                      >
                        Cancelar minha assinatura
                      </button>
                    ) : null}
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      ) : null}</>
  );
}
