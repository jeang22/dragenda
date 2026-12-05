import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';

import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { CartorioLayout, normalizeMediaUrl } from '@/totem/ui/CartorioLayout';
import { createAgendaCheckIn, lookupAgendaBookingForToday } from '@/totem/agenda/api';
import { normalizeAgendaModules } from '@/totem/agenda/utils/agendaModules';
import { Lookup } from './CheckInScreen.types';
import { isValidPhone, normalizePhone } from './CheckInScreen.isValidPhone';
import { useBase } from './CheckInScreen.shared';

export function AgendaCheckInScreen() {
  const navigate = useNavigate();
  const base = useBase();
  const { totemConfig, totemSlug } = useTotemRuntime();

  const agendaSettings = (totemConfig as any)?.settings?.agenda || {};
  const modules = normalizeAgendaModules(agendaSettings?.modules);
  const menuSettings = (totemConfig as any)?.settings?.menuScreen || {};
  const pageDefaults = (totemConfig as any)?.settings?.pageDefaults || {};

  useEffect(() => {
    if (!modules.checkin) navigate(buildTotemPath(base, 'agenda'), { replace: true });
  }, [base, modules.checkin, navigate]);

  const title = String(agendaSettings.checkinTitle || 'Check-in');
  const subtitle = String(agendaSettings.checkinSubtitle || 'Informe seu WhatsApp para localizar seu agendamento de hoje');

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
  const logoUrl = normalizeMediaUrl(
    agendaSettings.logoUrl || menuSettings.logoUrl || pageDefaults.logoUrl || (totemConfig as any)?.logo
  );

  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'input' | 'confirm'>('input');
  const [lookup, setLookup] = useState<Lookup | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ checkInId: string; ticketDisplay?: string } | null>(null);

  const startsAtLabel = useMemo(() => {
    if (!lookup?.startsAt) return '';
    const d = new Date(lookup.startsAt);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }, [lookup?.startsAt]);

  const onBack = () => navigate(buildTotemPath(base, 'agenda'));

  const resetFlow = () => {
    setSuccess(null);
    setError(null);
    setSubmitting(false);
    setLookup(null);
    setStep('input');
    setPhone('');
  };

  const onLookup = async () => {
    setError(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um WhatsApp válido.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await lookupAgendaBookingForToday({ slug: totemSlug, phone: normalizedPhone });
      if (!res.found) {
        setLookup(null);
        setStep('input');
        setError('Não encontramos um agendamento para hoje com este número.');
        return;
      }

      setLookup({
        bookingId: res.booking.id,
        customerName: res.booking.customerName,
        startsAt: res.booking.startsAt,
        serviceKey: res.booking.serviceKey,
        serviceName: res.booking.serviceName,
        professionalKey: res.booking.professionalKey,
        professionalName: res.booking.professionalName,
        totalToday: res.booking.totalToday,
      });
      setStep('confirm');
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao localizar agendamento'));
    } finally {
      setSubmitting(false);
    }
  };

  const onConfirm = async () => {
    setError(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }
    if (!lookup) {
      setError('Agendamento não carregado');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um WhatsApp válido.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createAgendaCheckIn({
        slug: totemSlug,
        phone: normalizedPhone,
        serviceKey: lookup.serviceKey || undefined,
        professionalKey: lookup.professionalKey || undefined,
        customerName: (lookup.customerName || '').trim() || undefined,
        bookingId: lookup.bookingId,
      } as any);

      setSuccess({
        checkInId: res.checkInId,
        ticketDisplay: res.ticket?.display || undefined,
      });
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao registrar check-in'));
    } finally {
      setSubmitting(false);
    }
  };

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
        {logoUrl && (
          <img src={logoUrl} alt="Logo" className="absolute top-6 left-6 h-12 w-auto max-w-[120px] object-contain opacity-90" />
        )}

        <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
          {!success ? (
            <>
              <div className="mb-10 text-[#b5a09a]/60">
                <Shield className="h-16 w-16 mx-auto" strokeWidth={1} />
              </div>

              <header className="mb-8">
                <h1 className="text-[#b5a09a] text-3xl md:text-4xl font-light mb-4">{title}</h1>
                <p className="text-[#b5a09a]/70 text-sm">{subtitle}</p>
              </header>

              <div className="w-full p-8 rounded-3xl bg-white/50 backdrop-blur-sm border border-white/70 shadow-xl">
                {step === 'input' ? (
                  <div className="space-y-6">
                    <input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      inputMode="tel"
                      placeholder="(DDD) 9XXXX-XXXX"
                      className="w-full px-6 py-4 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                 text-[#8B7355] placeholder:text-[#b5a09a]/50 text-center
                                 outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                    />

                    {error && <p className="text-[#c97064] text-sm">{error}</p>}

                    <button
                      type="button"
                      onClick={onLookup}
                      disabled={submitting}
                      className="w-full py-4 px-8 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                                 text-white font-light tracking-wide transition-all duration-300
                                 disabled:opacity-50 disabled:cursor-not-allowed
                                 shadow-lg hover:shadow-xl"
                    >
                      {submitting ? 'Buscando...' : 'Continuar'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="text-[#8B7355] space-y-2">
                      <p className="text-lg">
                        <span className="font-semibold">{lookup?.customerName || 'Cliente'}</span>, agendamento
                        {lookup?.serviceName ? ` - ${lookup.serviceName}` : ''}
                        {startsAtLabel ? ` às ${startsAtLabel}` : ''}
                      </p>
                      {lookup?.professionalName && (
                        <p className="text-sm text-[#b5a09a]">{lookup.professionalName}</p>
                      )}
                      {lookup && lookup.totalToday > 1 && (
                        <p className="text-xs text-[#b5a09a]/70 mt-4">
                          Encontramos {lookup.totalToday} agendamentos hoje. Mostrando o mais próximo do horário atual.
                        </p>
                      )}
                    </div>

                    {error && <p className="text-[#c97064] text-sm">{error}</p>}

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={resetFlow}
                        className="flex-1 py-3 px-6 rounded-full border border-[#d4b5ad]/50
                                   text-[#8B7355] hover:bg-white/50 transition-all duration-300"
                      >
                        Voltar
                      </button>
                      <button
                        type="button"
                        onClick={onConfirm}
                        disabled={submitting}
                        className="flex-1 py-3 px-6 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                                   text-white transition-all duration-300
                                   disabled:opacity-50 disabled:cursor-not-allowed
                                   shadow-lg hover:shadow-xl"
                      >
                        {submitting ? 'Confirmando...' : 'Confirmar presença'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onBack}
                className="mt-8 text-[#b5a09a] hover:text-[#8B7355] text-sm transition-colors"
              >
                ← Voltar
              </button>
            </>
          ) : (
            <>
              <div className="mb-8 text-[#88b88c]">
                <Shield className="h-20 w-20 mx-auto" strokeWidth={1} />
              </div>
              <h2 className="text-[#8B7355] text-2xl font-light mb-4">Check-in realizado!</h2>
              {success.ticketDisplay && (
                <p className="text-[#b5a09a] mb-8">Sua senha: <span className="font-semibold">{success.ticketDisplay}</span></p>
              )}
              <button
                type="button"
                onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                className="py-3 px-10 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                           text-white transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                Voltar
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <CartorioLayout
      title={title}
      subtitle={subtitle}
      backgroundColor={backgroundColor}
      backgroundImage={backgroundImage}
      logoUrl={logoUrl}
      onBack={onBack}
    >
      <div className="h-full w-full flex items-center justify-center">
        <div className="w-full max-w-3xl rounded-3xl border border-white/20 bg-white/10 backdrop-blur-sm p-8 text-white">
          {success ? (
            <div className="text-center">
              <div className="text-3xl font-bold">Check-in realizado</div>
              {success.ticketDisplay ? (
                <div className="mt-4">
                  <div className="text-white/80">Sua senha</div>
                  <div className="mt-2 text-6xl font-extrabold tracking-wide">{success.ticketDisplay}</div>
                </div>
              ) : null}

              <div className="mt-8 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-8 py-4 text-lg font-semibold"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={resetFlow}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-8 py-4 text-lg font-semibold"
                >
                  Novo check-in
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-semibold text-white/90">WhatsApp *</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                  placeholder="(DDD) 99999-9999"
                />
              </div>

              {step === 'confirm' && lookup ? (
                <div className="rounded-3xl border border-white/20 bg-white/10 px-6 py-5">
                  <div className="text-xl font-bold">Confirmar presença?</div>
                  <div className="mt-2 text-white/85">
                    {lookup.customerName ? (
                      <div>
                        <span className="font-semibold">{lookup.customerName}</span>, agendamento
                        {lookup.serviceName ? (
                          <>
                            {' '}de <span className="font-semibold">{lookup.serviceName}</span>
                          </>
                        ) : null}
                        {lookup.professionalName ? (
                          <>
                            {' '}com <span className="font-semibold">{lookup.professionalName}</span>
                          </>
                        ) : null}
                        {startsAtLabel ? (
                          <>
                            {' '}às <span className="font-semibold">{startsAtLabel}</span>
                          </>
                        ) : null}
                        .
                      </div>
                    ) : (
                      <div>
                        Agendamento encontrado{startsAtLabel ? (
                          <>
                            {' '}às <span className="font-semibold">{startsAtLabel}</span>
                          </>
                        ) : null}
                        .
                      </div>
                    )}
                    {lookup.totalToday > 1 ? (
                      <div className="mt-2 text-sm text-white/70">
                        Encontramos {lookup.totalToday} agendamentos hoje. Mostrando o mais próximo do horário atual.
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {error ? <div className="text-red-200 font-semibold">{error}</div> : null}

              <div className="flex flex-wrap justify-end gap-4">
                {step === 'confirm' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStep('input');
                      setLookup(null);
                      setError(null);
                    }}
                    disabled={submitting}
                    className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-8 py-4 text-lg font-semibold"
                  >
                    Não sou eu
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={step === 'confirm' ? onConfirm : onLookup}
                  disabled={submitting}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-10 py-4 text-lg font-semibold"
                >
                  {submitting ? (step === 'confirm' ? 'Confirmando...' : 'Buscando...') : step === 'confirm' ? 'Confirmar presença' : 'Continuar'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </CartorioLayout>
  );
}
