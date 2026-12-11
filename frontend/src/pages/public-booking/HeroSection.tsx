import React from 'react';
import { Badge } from '@/pages/public-booking/ui';
import { splitFirstHighlight } from '@/pages/public-booking/text';
import { ArrowRight, Star } from 'lucide-react';

export function HeroSection({ ui, pp, heroBadgeText, heroTitleText, heroTitleHighlight, heroSubtitleText, scrollToBooking, heroPrimaryCtaText, setStep1Tab }: { ui: import("@/services/publicAgenda").PublicAgendaUiConfig; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; heroBadgeText: string; heroTitleText: string; heroTitleHighlight: string; heroSubtitleText: string; scrollToBooking: () => void; heroPrimaryCtaText: string; setStep1Tab: React.Dispatch<React.SetStateAction<"servicos" | "assinaturas">> }) {
  return (
<section className="relative min-h-[50vh] lg:min-h-[85vh] flex items-center justify-center overflow-hidden bg-white">
        <div className="absolute inset-0 z-0">
          {(ui?.backgroundImage || pp.heroImage) ? (
            <img
              src={ui?.backgroundImage || pp.heroImage}
              alt=""
              className="w-full h-full object-cover object-center"
            />
          ) : null}
          {/* Sofisticado gradient branco/nude transparente sobre a imagem */}
          <div className="absolute inset-0 bg-gradient-to-r from-white/95 via-white/70 to-white/30 backdrop-blur-[2px]"></div>
        </div>
        
        <div className="relative z-10 max-w-6xl w-full mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="max-w-xl text-left py-8 lg:py-0">
            <Badge className="bg-rose-50 text-rose-600 border border-rose-100 mb-6 backdrop-blur-sm shadow-sm">
              {heroBadgeText}
            </Badge>
            <h1 className="text-4xl lg:text-7xl font-black text-slate-900 tracking-tight leading-[1.05] mb-6">
              {heroTitleText ? (
                (() => {
                  const parts = splitFirstHighlight(heroTitleText, heroTitleHighlight);
                  if (!parts) return heroTitleText;
                  return (
                    <>
                      {parts.before}
                      <span className="text-rose-500 italic font-serif font-light">{parts.match}</span>
                      {parts.after}
                    </>
                  );
                })()
              ) : (
                <>
                  {pp.heroTitle.slice(0, pp.heroTitle.length - pp.heroHighlight.length)}<span className="text-rose-500 italic font-serif font-light">{pp.heroHighlight}</span>
                </>
              )}
            </h1>
            <p className="text-lg text-slate-600 mb-6 lg:mb-10 font-medium leading-relaxed">
              {heroSubtitleText}
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <button 
                onClick={scrollToBooking}
                className="w-full sm:w-auto px-8 h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold text-lg transition-all transform hover:scale-105 shadow-[0_8px_30px_rgb(var(--b-600)_/_0.2)] flex items-center justify-center gap-2"
              >
                {heroPrimaryCtaText} <ArrowRight size={20} />
              </button>
              {ui?.subscriptionClub?.enabled && (
                <button 
                  onClick={() => {
                    setStep1Tab('assinaturas');
                    scrollToBooking();
                  }}
                  className="w-full sm:w-auto px-8 h-14 rounded-full bg-white border-2 border-slate-100 hover:border-rose-100 hover:bg-rose-50 text-slate-700 font-bold text-lg transition-all flex items-center justify-center gap-2 shadow-sm"
                >
                  <Star size={20} className="text-rose-400" /> Planos VIP
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
  );
}
