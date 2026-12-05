import React from 'react';
import { CheckCircle2, CreditCard, QrCode, Loader2, Check, ShieldCheck } from 'lucide-react';
import { formatMoneyBRL } from '@/pages/public-booking/format';
import { Input } from '@/pages/public-booking/ui';
import { Link } from 'react-router-dom';

export function OrderSummaryColumn({ selectedItemsDetailed, selections, totalPrice, bookingPayEnabled, bookingPayHasAnyMethod, singleSelectedDepositEnabled, singleSelectedService, bookingPayAllowDeposit, singleDepositAmount, setBookingPayMode, bookingPayMode, bookingPayAllowFull, bookingPayCanPix, setBookingPayMethod, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, setBookingPayPayerEmail, bookingPayCardNumber, setBookingPayCardNumber, bookingPayCardName, setBookingPayCardName, bookingPayCardExpMonth, setBookingPayCardExpMonth, bookingPayCardExpYear, setBookingPayCardExpYear, bookingPayCardCvv, setBookingPayCardCvv, bookingPayCardDoc, setBookingPayCardDoc, lgpdAccepted, setLgpdAccepted, handleFinalSubmit, submitting, authLoading, isConfigurationValid, samePerson, isAttendeeAssignmentValid, mobilePrimaryButtonBase }: { selectedItemsDetailed: { item: import("@/pages/public-booking/types").BookingItem; service: import("@/services/publicAgenda").PublicAgendaService; selection: import("@/pages/public-booking/types").ItemSelection; }[]; selections: import("@/pages/public-booking/types").SelectionState; totalPrice: number; bookingPayEnabled: boolean; bookingPayHasAnyMethod: boolean; singleSelectedDepositEnabled: boolean; singleSelectedService: import("@/services/publicAgenda").PublicAgendaService; bookingPayAllowDeposit: boolean; singleDepositAmount: number; setBookingPayMode: React.Dispatch<React.SetStateAction<"deposit" | "full">>; bookingPayMode: "deposit" | "full"; bookingPayAllowFull: boolean; bookingPayCanPix: boolean; setBookingPayMethod: React.Dispatch<React.SetStateAction<"pix" | "card">>; bookingPayMethod: "pix" | "card"; bookingPayCanCard: boolean; bookingPayPayerEmail: string; setBookingPayPayerEmail: React.Dispatch<React.SetStateAction<string>>; bookingPayCardNumber: string; setBookingPayCardNumber: React.Dispatch<React.SetStateAction<string>>; bookingPayCardName: string; setBookingPayCardName: React.Dispatch<React.SetStateAction<string>>; bookingPayCardExpMonth: string; setBookingPayCardExpMonth: React.Dispatch<React.SetStateAction<string>>; bookingPayCardExpYear: string; setBookingPayCardExpYear: React.Dispatch<React.SetStateAction<string>>; bookingPayCardCvv: string; setBookingPayCardCvv: React.Dispatch<React.SetStateAction<string>>; bookingPayCardDoc: string; setBookingPayCardDoc: React.Dispatch<React.SetStateAction<string>>; lgpdAccepted: boolean; setLgpdAccepted: React.Dispatch<React.SetStateAction<boolean>>; handleFinalSubmit: (e: React.FormEvent<Element>) => Promise<void>; submitting: boolean; authLoading: boolean; isConfigurationValid: boolean; samePerson: boolean; isAttendeeAssignmentValid: boolean; mobilePrimaryButtonBase: "w-full min-h-[48px] px-6 py-3 rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed box-border" }) {
  return (
<div className="lg:col-span-5 space-y-6 lg:space-y-8 w-full max-w-full">
                  <div className="bg-white rounded-[2rem] border border-slate-200 shadow-[0_20px_40px_rgba(0,0,0,0.06)] p-5 sm:p-8 md:p-10 lg:sticky lg:top-28 w-full box-border">
                  <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 mb-8 pb-5 border-b border-slate-100 flex items-center gap-2">
                    <CheckCircle2 size={20} className="text-rose-500"/> Resumo do Agendamento
                  </h3>
                  
                  <div className="space-y-5 sm:space-y-6 mb-8 sm:mb-10">
                    {selectedItemsDetailed.map(({ item, service }) => {
                      const sel = selections[item.id];
                      return (
                        <div key={item.id} className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 sm:gap-5">
                          <div className="min-w-0 w-full">
                            <p className="text-[10px] sm:text-[11px] text-rose-500 font-bold mb-1.5 uppercase tracking-wider bg-rose-50 inline-block px-2.5 py-1 rounded-md border border-rose-100">{sel.date.split('-').reverse().join('/')} às {sel.time}</p>
                            <p className="text-sm sm:text-base font-bold text-slate-900 leading-tight break-words">{service.name}</p>
                          </div>
                          <span className="text-base sm:text-lg font-black text-slate-800 whitespace-nowrap sm:pt-1">R$ {service.price.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-6 sm:pt-8 border-t border-slate-100">
                    <div className="flex justify-between items-end">
                      <span className="text-xs sm:text-sm font-black text-slate-400 uppercase tracking-widest">Total</span>
                      <span className="text-2xl sm:text-3xl md:text-4xl font-black text-rose-500">R$ {totalPrice.toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Payment options */}
                  {bookingPayEnabled && bookingPayHasAnyMethod && singleSelectedDepositEnabled && singleSelectedService ? (
                    <div className="mt-10 pt-8 border-t border-slate-100 space-y-6">
                      <div className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <CreditCard size={20} className="text-rose-400"/> Opção de Pagamento
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                        <button
                          type="button"
                          disabled={!(bookingPayAllowDeposit && singleDepositAmount > 0)}
                          onClick={() => setBookingPayMode('deposit')}
                          className={`p-4 sm:p-5 rounded-2xl border text-left transition-all w-full box-border ${bookingPayMode === 'deposit' ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'} ${!(bookingPayAllowDeposit && singleDepositAmount > 0) ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <div className="text-[10px] font-black uppercase tracking-widest text-rose-500 mb-1 sm:mb-2">Sinal / Reserva</div>
                          <div className="text-lg sm:text-xl font-black text-slate-900 break-words">{formatMoneyBRL(singleDepositAmount)}</div>
                        </button>
                        <button
                          type="button"
                          disabled={!bookingPayAllowFull}
                          onClick={() => setBookingPayMode('full')}
                          className={`p-4 sm:p-5 rounded-2xl border text-left transition-all w-full box-border ${bookingPayMode === 'full' ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20 shadow-sm' : 'bg-white border-slate-200 hover:bg-slate-50'} ${!bookingPayAllowFull ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <div className="text-[10px] font-black uppercase tracking-widest text-rose-500 mb-1 sm:mb-2">Valor Integral</div>
                          <div className="text-lg sm:text-xl font-black text-slate-900 break-words">{formatMoneyBRL(Number(singleSelectedService.price || 0) || 0)}</div>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <button
                          type="button"
                          disabled={!bookingPayCanPix}
                          onClick={() => setBookingPayMethod('pix')}
                          className={`p-3 sm:p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 shadow-sm w-full box-border ${bookingPayMethod === 'pix' ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20' : 'bg-white border-slate-200 hover:bg-slate-50'} ${!bookingPayCanPix ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <QrCode size={24} className={bookingPayMethod === 'pix' ? 'text-emerald-500' : 'text-slate-400'} />
                          <span className={`text-xs sm:text-sm font-bold ${bookingPayMethod === 'pix' ? 'text-emerald-600' : 'text-slate-700'}`}>Pix</span>
                        </button>
                        <button
                          type="button"
                          disabled={!bookingPayCanCard}
                          onClick={() => setBookingPayMethod('card')}
                          className={`p-3 sm:p-4 rounded-2xl border transition-all flex flex-col items-center justify-center gap-2 shadow-sm w-full box-border ${bookingPayMethod === 'card' ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-500/20' : 'bg-white border-slate-200 hover:bg-slate-50'} ${!bookingPayCanCard ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <CreditCard size={24} className={bookingPayMethod === 'card' ? 'text-rose-500' : 'text-slate-400'} />
                          <span className={`text-xs sm:text-sm font-bold ${bookingPayMethod === 'card' ? 'text-rose-600' : 'text-slate-700'}`}>Cartão</span>
                        </button>
                      </div>

                      {bookingPayMethod === 'card' && bookingPayCanCard ? (
                        <div className="space-y-4 pt-5">
                          <Input value={bookingPayPayerEmail} onChange={(e) => setBookingPayPayerEmail(e.target.value)} placeholder="E-mail do titular" type="email" />
                          <Input value={bookingPayCardNumber} onChange={(e) => setBookingPayCardNumber(e.target.value)} placeholder="Número do cartão" />
                          <Input value={bookingPayCardName} onChange={(e) => setBookingPayCardName(e.target.value)} placeholder="Nome impresso no cartão" />
                          <div className="grid grid-cols-3 gap-4">
                            <Input value={bookingPayCardExpMonth} onChange={(e) => setBookingPayCardExpMonth(e.target.value)} placeholder="Mês (MM)" />
                            <Input value={bookingPayCardExpYear} onChange={(e) => setBookingPayCardExpYear(e.target.value)} placeholder="Ano (AAAA)" />
                            <Input value={bookingPayCardCvv} onChange={(e) => setBookingPayCardCvv(e.target.value)} placeholder="CVV" />
                          </div>
                          <Input value={bookingPayCardDoc} onChange={(e) => setBookingPayCardDoc(e.target.value)} placeholder="CPF do titular" />
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Confirm Button */}
                  <label className="mt-6 flex items-start gap-3 text-sm text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lgpdAccepted}
                      onChange={(e) => setLgpdAccepted(e.target.checked)}
                      className="mt-1 h-5 w-5 shrink-0 accent-rose-500"
                    />
                    <span>
                      Li e concordo com a{' '}
                      <Link to="/privacidade" target="_blank" className="underline">Política de Privacidade</Link> e os{' '}
                      <Link to="/termos" target="_blank" className="underline">Termos de Serviço</Link>. Autorizo o uso dos meus dados (nome, telefone e e-mail) para realizar e confirmar este agendamento.
                    </span>
                  </label>

                  <div className="mt-8 sm:mt-10 hidden lg:block">
                    <button
                      onClick={handleFinalSubmit}
                      disabled={!lgpdAccepted || submitting || authLoading || !isConfigurationValid || (samePerson === false && !isAttendeeAssignmentValid)}
                      className={`${mobilePrimaryButtonBase} min-h-[64px] bg-rose-500 hover:bg-rose-600 text-white shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)] disabled:bg-slate-300 disabled:shadow-none active:scale-[0.99] w-full`}
                    >
                      {submitting || authLoading ? <Loader2 className="animate-spin" size={24} /> : <><Check size={24} strokeWidth={3} /> Finalizar Reserva</>}
                    </button>
                  </div>

                  <div className="mt-8 flex flex-col gap-4">
                    <div className="flex items-center justify-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
                      <ShieldCheck size={20} className="text-emerald-500 shrink-0" />
                      <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Reserva Segura & Protegida</p>
                    </div>
                  </div>
                  </div>
                </div>
  );
}
