import { ChevronRight, CheckCircle2, Calendar as CalendarIcon, Heart, User, ArrowRight } from 'lucide-react';
import { Card } from '@/pages/public-booking/ui';

export function SuccessScreen({ brandName, resetFlow, success }: { brandName: string; resetFlow: () => void; success: { bookingIds: string[]; summary?: { serviceName: string; date: string; time: string; professionalName?: string; attendeeName?: string; }[]; sent?: { whatsapp: boolean; email: boolean; }; } }) {
  return (
<div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg">
          <div className="flex items-center justify-between mb-8">
            <div className="font-extrabold text-slate-800 text-xl tracking-tight">{brandName}</div>
            <button
              type="button"
              onClick={resetFlow}
              className="inline-flex items-center gap-2 px-5 h-10 rounded-full bg-white border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors shadow-sm"
            >
              Voltar ao início <ChevronRight size={16} />
            </button>
          </div>

          <Card className="overflow-hidden">
            <div className="h-2 bg-gradient-to-r from-rose-300 via-rose-400 to-rose-500" />
            <div className="p-8">
              <div className="flex flex-col items-center text-center gap-4 mb-8">
                <div className="w-20 h-20 rounded-full bg-rose-50 flex items-center justify-center border border-rose-100 shadow-sm">
                  <CheckCircle2 className="text-rose-500" size={40} />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">Seu horário foi reservado com sucesso ✨</h2>
                  <p className="text-sm text-slate-500 mt-2">
                    {success.sent?.whatsapp && success.sent?.email
                      ? 'Enviamos os detalhes da sua reserva para o seu e-mail e WhatsApp.'
                      : success.sent?.whatsapp
                        ? 'Enviamos os detalhes da sua reserva para o seu WhatsApp.'
                        : success.sent?.email
                          ? 'Enviamos os detalhes da sua reserva para o seu e-mail.'
                          : 'Guarde estes dados: você também pode ver e alterar a reserva em Minha Conta.'}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {(success.summary || []).length > 0 ? (
                  (success.summary || []).map((s, idx) => (
                    <div key={`${s.serviceName}-${s.date}-${s.time}-${idx}`} className="p-5 rounded-2xl border border-slate-100 bg-slate-50/50">
                      <div className="flex flex-col gap-1">
                        <span className="text-base font-bold text-slate-800">{s.serviceName}</span>
                        <span className="text-sm text-slate-500 flex items-center gap-1.5 mt-1">
                          <CalendarIcon size={14} className="text-rose-400" /> {s.date.split('-').reverse().join('/')} às {s.time}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600 mt-3 pt-3 border-t border-slate-200 flex items-center gap-4">
                        {s.attendeeName && <span className="flex items-center gap-1.5"><Heart size={14} className="text-rose-300"/> <strong className="font-semibold">{s.attendeeName}</strong></span>}
                        {s.professionalName && <span className="flex items-center gap-1.5"><User size={14} className="text-rose-300"/> {s.professionalName}</span>}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-5 rounded-2xl border border-slate-100 bg-slate-50 text-sm text-slate-500 text-center">
                    Código de reserva: <strong className="text-slate-800">{success.bookingIds.join(', ')}</strong>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={resetFlow}
                className="mt-8 w-full inline-flex items-center justify-center gap-2 h-14 rounded-full bg-rose-500 text-white font-bold hover:bg-rose-600 transition-all shadow-[0_8px_30px_rgb(var(--b-600)_/_0.2)]"
              >
                Fazer novo agendamento <ArrowRight size={18} />
              </button>
            </div>
          </Card>
        </div>
      </div>
  );
}
