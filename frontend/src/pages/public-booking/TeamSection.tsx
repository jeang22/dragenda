import { Badge, Card } from '@/pages/public-booking/ui';
import { T, getActiveProfile } from '@/agenda/profile/terms';
import { Star } from 'lucide-react';

export function TeamSection({ professionals }: { professionals: import("@/services/publicAgenda").PublicAgendaProfessional[] }) {
  return (
<>{professionals.length > 0 && (
        <section id="equipe" className="py-24 bg-white border-t border-slate-100">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-16">
              <Badge className="bg-rose-50 text-rose-500 mb-4">Nossa Equipe</Badge>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900 mb-4">{T.specialists}</h2>
              <p className="text-slate-500 text-lg max-w-xl mx-auto">{getActiveProfile().publicPage.teamDescription}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {professionals.map((pro) => (
                <Card key={pro.id} className="p-8 text-center flex flex-col items-center group hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(0,0,0,0.06)] border-slate-100">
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
                  <div className="flex items-center gap-1 text-amber-400 mb-4">
                    {[1,2,3,4,5].map(i => <Star key={i} size={14} fill="currentColor" />)}
                  </div>
                  <Badge className="bg-slate-50 text-slate-500 mb-6 font-semibold px-4 py-1.5 border-none shadow-none text-xs">Premium</Badge>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}</>
  );
}
