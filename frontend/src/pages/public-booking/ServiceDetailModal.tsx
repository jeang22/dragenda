import React from 'react';
import { X, Clock, Check } from 'lucide-react';

export function ServiceDetailModal({ modalService, setModalServiceId, ServiceIcon, setModalAddQty, modalAddQty, addServiceItems }: { modalService: import("@/services/publicAgenda").PublicAgendaService; setModalServiceId: React.Dispatch<React.SetStateAction<string>>; ServiceIcon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; setModalAddQty: React.Dispatch<React.SetStateAction<number>>; modalAddQty: number; addServiceItems: (service: import("@/services/publicAgenda").PublicAgendaService, qtyRaw: number) => void }) {
  return (
<>{modalService && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setModalServiceId(null)} />
          {/* Mobile-first: modal no máximo 95% da largura */}
          <div className="relative w-full max-w-[95vw] sm:max-w-lg bg-white rounded-t-[2.5rem] sm:rounded-[2.5rem] shadow-[0_20px_60px_rgba(0,0,0,0.15)] border border-slate-100 overflow-hidden animate-in slide-in-from-bottom-10 duration-500">
            <div className="h-64 bg-slate-50 relative">
              {modalService.imageUrl
                ? <img src={modalService.imageUrl} className="w-full h-full object-cover" alt="" />
                : <div className="w-full h-full flex items-center justify-center"><ServiceIcon className="text-slate-300" size={56} strokeWidth={1.5} /></div>
              }
              <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent"></div>
              <button
                onClick={() => setModalServiceId(null)}
                className="absolute top-5 right-5 w-12 h-12 bg-white/90 backdrop-blur-md rounded-full flex items-center justify-center text-slate-600 hover:text-rose-500 transition-colors border border-slate-200 shadow-sm"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
              {modalService.category && (
                <div className="absolute top-5 left-5">
                  <span className="px-4 py-2 rounded-full bg-white/95 backdrop-blur-md text-[10px] font-black text-rose-500 border border-slate-200 uppercase tracking-widest shadow-sm">{modalService.category}</span>
                </div>
              )}
            </div>
            <div className="p-5 sm:p-8">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-2xl font-black text-slate-900 leading-tight pr-4">{modalService.name}</h3>
                <span className="text-2xl font-black text-rose-500 whitespace-nowrap pt-1">R$ {modalService.price.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-600 font-bold mb-6 bg-slate-50 inline-flex px-4 py-2 rounded-xl border border-slate-100 shadow-sm">
                <Clock size={16} className="text-rose-400" /> {modalService.durationMinutes} minutos
              </div>
              {modalService.description && (
                <p className="text-base text-slate-500 leading-relaxed font-medium mb-10">{modalService.description}</p>
              )}

              <div className="flex gap-4 items-center">
                <div className="flex items-center border border-slate-200 bg-slate-50 rounded-2xl h-16 px-3 shadow-sm">
                  <button
                    onClick={() => setModalAddQty(q => Math.max(1, q - 1))}
                    className="w-12 h-12 flex items-center justify-center text-slate-500 hover:text-slate-900 font-bold text-2xl rounded-xl hover:bg-white transition-colors"
                  >
                    −
                  </button>
                  <span className="w-12 text-center text-lg font-black text-slate-800">{modalAddQty}</span>
                  <button
                    onClick={() => setModalAddQty(q => Math.min(10, q + 1))}
                    className="w-12 h-12 flex items-center justify-center text-slate-500 hover:text-slate-900 font-bold text-2xl rounded-xl hover:bg-white transition-colors"
                  >
                    +
                  </button>
                </div>
                <button
                  onClick={() => addServiceItems(modalService, modalAddQty)}
                  className="flex-1 h-16 bg-rose-500 text-white rounded-2xl font-black text-lg hover:bg-rose-600 transition-all active:scale-95 shadow-[0_8px_30px_rgb(var(--b-600)_/_0.3)] flex items-center justify-center gap-3"
                >
                  <Check size={20} strokeWidth={3} /> Adicionar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}</>
  );
}
