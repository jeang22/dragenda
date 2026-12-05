import React from 'react';
import { Sparkles } from 'lucide-react';
import { T } from '@/agenda/profile/terms';

export function SiteFooter({ brandName, pp, aboutEnabled, ui, socialsEnabled, socialLinks }: { brandName: string; pp: import("@/agenda/profile/profiles").AgendaPublicPagePreset; aboutEnabled: boolean; ui: import("@/services/publicAgenda").PublicAgendaUiConfig; socialsEnabled: boolean; socialLinks: ({ key: "instagram"; Icon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; url: string; enabled: boolean; } | { key: "facebook"; Icon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; url: string; enabled: boolean; } | { key: "youtube"; Icon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; url: string; enabled: boolean; } | { key: "tiktok"; Icon: React.ForwardRefExoticComponent<Omit<import("s:/DR/DRAgenda/frontend/node_modules/lucide-react/dist/lucide-react").LucideProps, "ref"> & React.RefAttributes<SVGSVGElement>>; url: string; enabled: boolean; })[] }) {
  return (
<footer className="bg-slate-50 pt-20 pb-10 border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 mb-6 text-rose-500">
              <Sparkles size={32} strokeWidth={2.5} />
              <h2 className="font-black text-3xl text-slate-900 tracking-tight">
                {brandName}
              </h2>
            </div>
            <p className="text-slate-500 max-w-sm text-base leading-relaxed">{pp.footerText}</p>
          </div>
          
          <div>
            <h4 className="text-slate-900 font-bold text-lg mb-6">Menu</h4>
            <ul className="space-y-4">
              {aboutEnabled ? (
                <li><a href="#sobre" className="text-slate-500 hover:text-rose-500 transition-colors font-medium">{T.business}</a></li>
              ) : null}
              <li><a href="#equipe" className="text-slate-500 hover:text-rose-500 transition-colors font-medium">{T.ourSpecialists}</a></li>
              <li><a href="#agendamento" className="text-slate-500 hover:text-rose-500 transition-colors font-medium">Agendar Horário</a></li>
              {ui?.subscriptionClub?.enabled && <li><a href="#" className="text-slate-500 hover:text-rose-500 transition-colors font-medium">Planos Premium</a></li>}
            </ul>
          </div>
          
          <div>
            <h4 className="text-slate-900 font-bold text-lg mb-6">Conecte-se</h4>
            {socialsEnabled && socialLinks.length > 0 ? (
              <div className="flex gap-4">
                {socialLinks.map((s) => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="w-12 h-12 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-400 hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-all transform hover:-translate-y-1"
                  >
                    <s.Icon size={20} />
                  </a>
                ))}
              </div>
            ) : (
              <div className="text-slate-400 text-sm">Acompanhe nossas novidades.</div>
            )}
          </div>
        </div>
        
        <div className="max-w-6xl mx-auto px-6 pt-8 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4 text-xs font-bold text-slate-400 uppercase tracking-widest">
          <p>© {new Date().getFullYear()} {brandName}. Todos os direitos reservados.</p>
          <div className="flex items-center gap-2">
             <span>Tecnologia por</span>
             <a href="https://www.viaapp.digital/" target="_blank" rel="noreferrer" className="text-slate-600 hover:text-rose-500 transition-colors font-black">VIAAPP.DIGITAL</a>
          </div>
        </div>
      </footer>
  );
}
