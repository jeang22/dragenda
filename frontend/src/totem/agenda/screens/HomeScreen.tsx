import { useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarClock, ClipboardCheck, Star } from 'lucide-react';

import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';

import { CartorioCardsGrid, CartorioLayout, normalizeMediaUrl } from '@/totem/ui/CartorioLayout';
import { normalizeAgendaModules } from '@/totem/agenda/utils/agendaModules';

function useBase() {
  const { slug } = useParams();
  const { companyId, totemSlug } = useTotemRuntime();

  return useMemo(() => {
    return slug ? ({ kind: 'public', slug } as const) : ({ kind: 'totem', companyId, totemSlug } as const);
  }, [companyId, slug, totemSlug]);
}

export function AgendaHomeScreen() {
  const navigate = useNavigate();
  const base = useBase();
  const { totemConfig } = useTotemRuntime();

  const agendaSettings = (totemConfig as any)?.settings?.agenda || {};
  const menuSettings = (totemConfig as any)?.settings?.menuScreen || {};
  const pageDefaults = (totemConfig as any)?.settings?.pageDefaults || {};

  const modules = normalizeAgendaModules(agendaSettings?.modules);

  const title = String(agendaSettings.title || agendaSettings.headline || menuSettings.title || 'Agenda');
  const subtitle = String(agendaSettings.subtitle || 'Escolha uma opção');

  const homeLayout = String(
    agendaSettings.homeLayout || agendaSettings.layout || (pageDefaults as any)?.agendaHomeLayout || ''
  )
    .trim()
    .toLowerCase();

  const backgroundColor = String(
    agendaSettings.backgroundColor || menuSettings.backgroundColor || pageDefaults.backgroundColor || '#005da9'
  );
  const backgroundImage = normalizeMediaUrl(
    agendaSettings.backgroundImage || menuSettings.backgroundImage || pageDefaults.backgroundImage
  );
  const logoUrl = normalizeMediaUrl(agendaSettings.logoUrl || menuSettings.logoUrl || pageDefaults.logoUrl || (totemConfig as any)?.logo);

  const items = useMemo(() => {
    const checkinLabel = String(agendaSettings.checkinLabel || 'Check-in');
    const bookingLabel = String(agendaSettings.bookingLabel || (homeLayout === 'estetica' ? 'Agendar horário' : 'Agendar'));
    const reviewLabel = String(agendaSettings.reviewLabel || (homeLayout === 'estetica' ? 'Avaliar atendimento' : 'Avaliar'));

    const out: Array<{ key: string; label: string; path: string; icon: JSX.Element }> = [];
    if (modules.checkin) {
      out.push({
        key: 'checkin',
        label: checkinLabel,
        path: buildTotemPath(base, 'agenda/checkin'),
        icon: <ClipboardCheck className="h-[var(--cartorio-icon-size)] w-[var(--cartorio-icon-size)]" />,
      });
    }
    if (modules.booking) {
      out.push({
        key: 'agendar',
        label: bookingLabel,
        path: buildTotemPath(base, 'agenda/agendar'),
        icon: <CalendarClock className="h-[var(--cartorio-icon-size)] w-[var(--cartorio-icon-size)]" />,
      });
    }
    if (modules.review) {
      out.push({
        key: 'avaliar',
        label: reviewLabel,
        path: buildTotemPath(base, 'agenda/avaliar'),
        icon: <Star className="h-[var(--cartorio-icon-size)] w-[var(--cartorio-icon-size)]" />,
      });
    }
    return out;
  }, [agendaSettings.bookingLabel, agendaSettings.checkinLabel, agendaSettings.reviewLabel, base, homeLayout, modules.booking, modules.checkin, modules.review]);

  const autoPath = items.length === 1 ? items[0].path : '';
  useEffect(() => {
    if (autoPath) navigate(autoPath, { replace: true });
  }, [autoPath, navigate]);

  const effectiveSubtitle = items.length
    ? homeLayout === 'estetica'
      ? String(agendaSettings.subtitle || 'Escolha uma opção para continuar')
      : subtitle
    : 'Nenhum módulo habilitado';

  if (homeLayout === 'estetica') {
    const bgImg = normalizeMediaUrl(backgroundImage);
    const hasBg = !!bgImg;

    return (
      <div
        className="h-screen w-screen relative overflow-hidden flex items-center justify-center p-8"
        style={{
          backgroundColor: backgroundColor || '#f5efeb',
          ...(hasBg
            ? {
                backgroundImage: `url(${bgImg})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : null),
        }}
      >
        {/* Frame decorativo */}
        <div className="absolute inset-6 border border-[#d4b5ad]/30 pointer-events-none rounded-sm" />

        <div className="relative z-10 w-full max-w-sm flex flex-col items-center text-center">
          {/* Logo opcional acima do Bem-vinda */}
          {logoUrl && (
            <img src={logoUrl} alt="Logo" className="mb-8 h-20 w-auto max-w-[200px] object-contain opacity-90" />
          )}

          <header className="mb-10">
            <p className="text-[#b5a09a] text-base font-light tracking-wide mb-2">Bem-vinda à</p>
            <h1 className="text-[#b5a09a] text-3xl md:text-4xl font-light uppercase tracking-[0.3em] mb-6">
              {title}
            </h1>
            <p className="text-[#b5a09a]/70 text-xs tracking-wide">
              {effectiveSubtitle}
            </p>
          </header>

          {/* Três pontinhos decorativos */}
          <div className="flex gap-2 mb-8">
            <div className="w-1.5 h-1.5 rounded-full bg-[#d4b5ad]/60" />
            <div className="w-1.5 h-1.5 rounded-full bg-[#d4b5ad]/60" />
            <div className="w-1.5 h-1.5 rounded-full bg-[#d4b5ad]/60" />
          </div>

          <div className="w-full flex flex-col gap-5">
            {items.map((it) => (
              <button
                key={it.key}
                type="button"
                onClick={() => navigate(it.path)}
                className="group relative w-full py-7 px-6 rounded-2xl bg-white/50 backdrop-blur-sm 
                           border border-white/70 shadow-lg transition-all duration-300
                           hover:bg-white/70 hover:shadow-xl hover:scale-[1.02] active:scale-[0.99]"
              >
                <div className="flex flex-col items-center gap-3">
                  <span className="text-[#b5a09a] text-lg font-light tracking-wide">
                    {it.label}
                  </span>
                  
                  {/* Ícone discreto abaixo do texto */}
                  <div className="text-[#b5a09a]/50 group-hover:text-[#b5a09a]/70 transition-colors">
                    {it.key === 'checkin' && <ClipboardCheck className="h-6 w-6" strokeWidth={1.2} />}
                    {it.key === 'agendar' && <CalendarClock className="h-6 w-6" strokeWidth={1.2} />}
                    {it.key === 'avaliar' && <Star className="h-6 w-6" strokeWidth={1.2} />}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <CartorioLayout
      title={title}
      subtitle={effectiveSubtitle}
      backgroundColor={backgroundColor}
      backgroundImage={backgroundImage}
      logoUrl={logoUrl}
    >
      <CartorioCardsGrid
        maxCols={3}
        items={items.map((it) => ({
          key: it.key,
          label: it.label,
          icon: it.icon,
          onClick: () => navigate(it.path),
        }))}
      />
    </CartorioLayout>
  );
}
