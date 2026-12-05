import React from 'react';
import { Card } from '@/pages/public-booking/ui';
import { QrCode, AlertCircle, Loader2, Check } from 'lucide-react';

export function PixPaymentScreen({ status, qrBase64, pixCopyPaste, bookingPaymentError, checkBookingPaymentStatus, bookingPaymentChecking, setBookingPayment, setBookingPaymentBookingId }: { status: string; qrBase64: string; pixCopyPaste: string; bookingPaymentError: string; checkBookingPaymentStatus: () => Promise<void>; bookingPaymentChecking: boolean; setBookingPayment: React.Dispatch<any>; setBookingPaymentBookingId: React.Dispatch<React.SetStateAction<string>> }) {
  return (
<div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg">
          <Card className="p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center">
                <QrCode className="text-rose-500" size={24} />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800">Pagamento Pendente</h2>
                <p className="text-sm text-slate-500">Finalize para confirmar seu momento</p>
              </div>
            </div>
            
            <div className="rounded-2xl border border-slate-100 p-6 bg-slate-50">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</span>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-600 text-xs font-bold">{status || 'Pendente'}</span>
              </div>
              {qrBase64 ? (
                <div className="flex items-center justify-center py-4">
                  <div className="p-4 bg-white rounded-3xl border border-slate-100 shadow-sm">
                    <img alt="QR Code Pix" className="w-56 h-56" src={`data:image/png;base64,${qrBase64}`} />
                  </div>
                </div>
              ) : null}
              
              {pixCopyPaste ? (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-slate-500 mb-2">Pix copia e cola</p>
                  <textarea
                    className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 font-mono resize-none focus:ring-rose-400/20"
                    rows={3}
                    value={pixCopyPaste}
                    readOnly
                  />
                </div>
              ) : null}
            </div>
            
            {bookingPaymentError ? (
              <div className="mt-5 p-4 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm font-semibold flex items-center gap-2">
                <AlertCircle size={16} /> {bookingPaymentError}
              </div>
            ) : null}
            
            <div className="mt-8 flex gap-3">
              <button
                type="button"
                onClick={checkBookingPaymentStatus}
                disabled={bookingPaymentChecking}
                className="flex-1 inline-flex items-center justify-center gap-2 h-12 rounded-full bg-rose-500 text-white text-sm font-semibold hover:bg-rose-600 transition-colors disabled:opacity-50 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)]"
              >
                {bookingPaymentChecking ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}
                {bookingPaymentChecking ? 'Verificando…' : 'Já realizei o pagamento'}
              </button>
              <button
                type="button"
                onClick={() => { setBookingPayment(null); setBookingPaymentBookingId(null); }}
                className="h-12 px-6 rounded-full bg-white border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                Voltar
              </button>
            </div>
          </Card>
        </div>
      </div>
  );
}
