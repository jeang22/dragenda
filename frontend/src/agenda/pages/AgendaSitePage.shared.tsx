import { type AgendaSitePaymentsConfig, type AgendaSiteAboutConfig, type AgendaSiteLocationConfig, type AgendaSiteWhatsAppConfig, type AgendaSiteSocialsConfig } from '@/agenda/services/agendaSite.service';
import { getActiveProfile } from '@/agenda/profile/terms';

// --- Helpers de Lógica (Mantidos 100%) ---

export function getCompanyIdFromUser(user: any) {
  return String(user?.companyId || user?.company_id || user?.company || '').trim();
}
export function buildDefaultPayments(): AgendaSitePaymentsConfig {
  return {
    enabled: false,
    allowDeposit: true,
    allowFull: true,
    acceptPix: true,
    acceptLink: true,
    acceptCard: false,
    acceptCash: false,
  };
}
export function buildDefaultAbout(): AgendaSiteAboutConfig {
  const site = getActiveProfile().site;
  return {
    enabled: true,
    title: site.aboutTitle,
    description: site.aboutDescription,
    highlights: site.highlights.map((h) => ({ enabled: true, title: h.title, description: h.description })),
  };
}
export function buildDefaultLocation(): AgendaSiteLocationConfig {
  return {
    enabled: true,
    title: 'Localização Privilegiada',
    description: 'Ambiente climatizado, estacionamento fácil e atendimento de primeira. Venha nos visitar.',
    addressText: 'Av. Principal, 1000 - Centro\nSua Cidade - Estado',
    hoursText: 'Segunda a Sábado: 09:00 às 20:00\nDomingo: Fechado',
    mapsUrl: null,
    mapEmbedUrl: null,
    mapImageUrl: 'https://images.unsplash.com/photo-1524661135-423995f22d0b?q=80&w=1000&auto=format&fit=crop',
  };
}
export function buildDefaultWhatsApp(): AgendaSiteWhatsAppConfig {
  return {
    enabled: false,
    phone: null,
    message: 'Olá! Vim pelo site e gostaria de tirar uma dúvida 😊',
  };
}
export function buildDefaultSocials(): AgendaSiteSocialsConfig {
  return {
    enabled: true,
    instagram: { enabled: true, url: null },
    facebook: { enabled: false, url: null },
    youtube: { enabled: false, url: null },
    tiktok: { enabled: false, url: null },
  };
}
export function buildWorkingHoursPayload(days: Record<number, { enabled: boolean; start: string; end: string }>) {
  return Object.entries(days)
    .filter(([_, v]) => v.enabled)
    .map(([weekday, v]) => ({ weekday: Number(weekday), start: v.start, end: v.end }))
    .filter((w) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end);
}
// --- Componentes de UI Clean ---

export const SectionCard = ({ title, icon: Icon, children, description }: any) => (
  <section className="bg-white sm:rounded-[16px] border-y sm:border border-slate-200/60 shadow-sm overflow-hidden transition-all sm:hover:shadow-md w-full">
    <div className="p-4 sm:p-6 border-b border-slate-100 bg-white">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600 flex-shrink-0">
          <Icon size={20} className="sm:w-5 sm:h-5 w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">{title}</h3>
          {description && <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">{description}</p>}
        </div>
      </div>
    </div>
    <div className="p-4 sm:p-6">{children}</div>
  </section>
);
export const FormLabel = ({ label, children, hint }: any) => (
  <label className="block space-y-1.5 sm:space-y-2 w-full">
    <span className="text-xs sm:text-sm font-semibold text-slate-700 ml-1">{label}</span>
    {children}
    {hint && <span className="block text-[10px] sm:text-[11px] text-slate-400 ml-1 italic leading-tight">{hint}</span>}
  </label>
);
export const Toggle = ({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className={`relative inline-flex items-center min-h-[44px] sm:min-h-0 ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
    <input
      type="checkbox"
      className="sr-only peer"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
  </label>
);
