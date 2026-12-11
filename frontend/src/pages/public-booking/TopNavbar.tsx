import React from 'react';
import { Sparkles, User } from 'lucide-react';
import { T } from '@/agenda/profile/terms';

export function TopNavbar({ ui, brandName, aboutEnabled, pp, locationEnabled, setCustomerDrawerOpen, customerSession, scrollToBooking, heroTopCtaText }: { ui: import("@/services/publicAgenda").PublicAgendaUiConfig; brandName: string; aboutEnabled: boolean; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; locationEnabled: boolean; setCustomerDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>; customerSession: import("@/pages/public-booking/types").CustomerSession; scrollToBooking: () => void; heroTopCtaText: string }) {
  return (
<header className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-slate-100 shadow-sm h-16 lg:h-20 transition-all">
        <div className="max-w-6xl mx-auto px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            {ui?.logoUrl ? (
              <>
                <img src={ui.logoUrl} alt="" className="h-10 lg:h-12 w-auto object-contain" />
                <span className="font-black text-base lg:text-xl text-slate-900 tracking-tight truncate max-w-[45vw] lg:max-w-none">{brandName}</span>
              </>
            ) : (
              <div className="flex items-center gap-2 text-rose-500">
                <Sparkles size={26} strokeWidth={2.5} />
                <h1 className="font-black text-xl lg:text-2xl text-slate-900 tracking-tight">
                  {brandName}
                </h1>
              </div>
            )}
          </div>
          
          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-8">
            {aboutEnabled ? (
              <a href="#sobre" className="text-sm font-bold text-slate-500 hover:text-rose-500 transition-colors">{T.business}</a>
            ) : null}
            <a href="#equipe" className="text-sm font-bold text-slate-500 hover:text-rose-500 transition-colors">{T.specialists}</a>
            <a href="#agendamento" className="text-sm font-bold text-slate-500 hover:text-rose-500 transition-colors">{pp.servicesLabel}</a>
            {locationEnabled ? (
              <a href="#localizacao" className="text-sm font-bold text-slate-500 hover:text-rose-500 transition-colors">Localização</a>
            ) : null}
          </nav>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setCustomerDrawerOpen(true)}
              className="px-5 h-11 rounded-full bg-slate-50 border border-slate-200 hover:bg-slate-100 text-sm font-bold text-slate-700 flex items-center gap-2 transition-colors"
            >
               {customerSession?.customer?.name ? (
                <>
                  <span className="w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center text-xs font-bold">
                    {String(customerSession.customer.name || '').trim().slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden sm:inline">Minha Conta</span>
                </>
              ) : (
                <><User size={18} /> <span className="hidden sm:inline">Entrar</span></>
              )}
            </button>
            <button 
              onClick={scrollToBooking}
              className="hidden sm:flex px-6 h-11 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold transition-all items-center gap-2 shadow-[0_4px_14px_0_rgb(var(--b-600)_/_0.39)] hover:shadow-[0_6px_20px_rgb(var(--b-600)_/_0.23)] hover:-translate-y-0.5"
            >
              {heroTopCtaText}
            </button>
          </div>
        </div>
      </header>
  );
}
