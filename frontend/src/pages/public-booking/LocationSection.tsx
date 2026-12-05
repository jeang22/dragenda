import { Badge } from '@/pages/public-booking/ui';
import { getActiveProfile, T } from '@/agenda/profile/terms';
import { MapPin, Clock } from 'lucide-react';
import { renderMultiline } from '@/pages/public-booking/text';

export function LocationSection({ locationEnabled, ui }: { locationEnabled: boolean; ui: import("@/services/publicAgenda").PublicAgendaUiConfig }) {
  return (
<>{locationEnabled ? (
        <section id="localizacao" className="py-24 bg-white border-t border-slate-100 relative overflow-hidden">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            <div>
              <Badge className="bg-rose-50 text-rose-500 mb-5">Nosso Espaço</Badge>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900 mb-6">
                {String(ui?.location?.title || 'Venha nos visitar')}
              </h2>
              <p className="text-slate-500 mb-10 text-lg leading-relaxed">
                {String(
                  ui?.location?.description ||
                    getActiveProfile().publicPage.locationDescription
                )}
              </p>

              <div className="space-y-8">
                <div className="flex items-start gap-5">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center text-rose-500 border border-slate-100 shadow-sm shrink-0">
                    <MapPin size={26} />
                  </div>
                  <div>
                    <h4 className="text-slate-900 font-bold text-lg mb-1">Localização</h4>
                    <p className="text-slate-500 text-base leading-relaxed">
                      {renderMultiline(ui?.location?.addressText || 'Avenida Elegância, 100 - Meireles\nFortaleza - CE')}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-5">
                  <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center text-rose-500 border border-slate-100 shadow-sm shrink-0">
                    <Clock size={26} />
                  </div>
                  <div>
                    <h4 className="text-slate-900 font-bold text-lg mb-1">Horários de Atendimento</h4>
                    <p className="text-slate-500 text-base leading-relaxed">
                      {renderMultiline(ui?.location?.hoursText || 'Terça a Sábado: 09:00 às 19:00\nDomingo e Segunda: Fechado')}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <a
              href={String(ui?.location?.mapsUrl || '#')}
              target={ui?.location?.mapsUrl ? '_blank' : undefined}
              rel={ui?.location?.mapsUrl ? 'noreferrer' : undefined}
              className="h-[450px] bg-slate-100 rounded-[2.5rem] overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.06)] border border-slate-200 relative block group"
            >
              <img
                src={String(ui?.location?.mapImageUrl || 'https://images.unsplash.com/photo-1524661135-423995f22d0b?q=80&w=1000&auto=format&fit=crop')}
                className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-700"
                alt="Mapa"
              />
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/10 group-hover:bg-transparent transition-colors duration-500">
                <div className="bg-white/95 p-6 rounded-3xl border border-slate-100 shadow-xl backdrop-blur-md flex flex-col items-center transform transition-transform group-hover:-translate-y-2">
                  <MapPin className="text-rose-500 mb-3" size={36} />
                  <span className="text-slate-900 font-black text-lg">{String(ui?.brandName || T.fallbackBrand)}</span>
                  {ui?.location?.mapsUrl ? <span className="text-xs font-bold text-slate-400 mt-2 uppercase tracking-widest bg-slate-50 px-3 py-1 rounded-md">Abrir no Maps</span> : null}
                </div>
              </div>
            </a>
          </div>
        </section>
      ) : null}</>
  );
}
