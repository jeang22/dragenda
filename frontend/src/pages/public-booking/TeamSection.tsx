import { useState } from 'react';
import { Badge, Card } from '@/pages/public-booking/ui';
import { T, getActiveProfile } from '@/agenda/profile/terms';
import { X } from 'lucide-react';

const WORKS_PREVIEW = 6;

export function TeamSection({ professionals }: { professionals: import("@/services/publicAgenda").PublicAgendaProfessional[] }) {
  const [viewer, setViewer] = useState<{ url: string; alt: string } | null>(null);
  return (
<>{professionals.length > 0 && (
        <section id="equipe" className="py-16 lg:py-24 bg-white border-t border-slate-100">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-12 lg:mb-16">
              <Badge className="bg-rose-50 text-rose-500 mb-4">Nossa Equipe</Badge>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900 mb-4">{T.specialists}</h2>
              <p className="text-slate-500 text-lg max-w-xl mx-auto">{getActiveProfile().publicPage.teamDescription}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {professionals.map((pro) => {
                const works = (pro.works || []).slice(0, WORKS_PREVIEW);
                return (
                <Card key={pro.id} className="p-8 text-center flex flex-col items-center group border-slate-100">
                  <div className="w-32 h-32 rounded-full overflow-hidden mb-6 border-[6px] border-slate-50 group-hover:border-rose-100 transition-colors duration-500 shadow-sm relative">
                    {pro.photoUrl ? (
                      <img src={pro.photoUrl} alt={pro.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-slate-100 flex items-center justify-center text-3xl font-black text-slate-400">
                        {pro.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <h3 className="text-xl font-bold text-slate-800 mb-2">{pro.name}</h3>
                  {pro.specialty ? (
                    <Badge className="bg-slate-50 text-slate-500 mb-4 font-semibold px-4 py-1.5 border-none shadow-none text-xs">{pro.specialty}</Badge>
                  ) : null}
                  {works.length ? (
                    <div className="grid grid-cols-3 gap-2 w-full mt-2">
                      {works.map((url, i) => (
                        <button key={url} type="button" onClick={() => setViewer({ url, alt: `Trabalho ${i + 1} de ${pro.name}` })} className="aspect-square rounded-xl overflow-hidden bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-400">
                          <img src={url} alt={`Trabalho ${i + 1} de ${pro.name}`} loading="lazy" className="w-full h-full object-cover hover:scale-105 transition-transform duration-500" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </Card>
                );
              })}
            </div>
          </div>
        </section>
      )}
      {viewer ? (
        <div className="fixed inset-0 z-[160] bg-slate-900/80 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={viewer.alt} onClick={() => setViewer(null)}>
          <img src={viewer.url} alt={viewer.alt} className="max-h-[85vh] max-w-full rounded-2xl shadow-2xl" />
          <button type="button" aria-label="Fechar" onClick={() => setViewer(null)} className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/90 flex items-center justify-center text-slate-700"><X size={20} /></button>
        </div>
      ) : null}
    </>
  );
}
