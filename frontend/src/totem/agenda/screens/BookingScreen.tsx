import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar } from 'lucide-react';

import { buildTotemPath } from '@/totem/base/utils/totemPaths';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { CartorioLayout, normalizeMediaUrl } from '@/totem/ui/CartorioLayout';
import { createAgendaBooking, listPublicAgendaProfessionals, listPublicAgendaServices, lookupAgendaClient } from '@/totem/agenda/api';
import { normalizeAgendaModules } from '@/totem/agenda/utils/agendaModules';
import { Item, ServiceItem } from './BookingScreen.types';
import { isValidPhone, normalizePhone } from './BookingScreen.isValidPhone';
import { normalizeItems, normalizeServiceItems, toIsoFromDatetimeLocal, useBase } from './BookingScreen.shared';

export function AgendaBookingScreen() {
  const navigate = useNavigate();
  const base = useBase();
  const { totemConfig, totemSlug, companyId } = useTotemRuntime();

  const agendaSettings = (totemConfig as any)?.settings?.agenda || {};
  const modules = normalizeAgendaModules(agendaSettings?.modules);
  const menuSettings = (totemConfig as any)?.settings?.menuScreen || {};
  const pageDefaults = (totemConfig as any)?.settings?.pageDefaults || {};

  useEffect(() => {
    if (!modules.booking) navigate(buildTotemPath(base, 'agenda'), { replace: true });
  }, [base, modules.booking, navigate]);

  const title = String(agendaSettings.bookingTitle || 'Agendamento');
  const subtitle = String(agendaSettings.bookingSubtitle || 'Escolha o serviço, o barbeiro e o horário');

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

  const configServices = useMemo(() => normalizeServiceItems(agendaSettings.services), [agendaSettings.services]);

  const [publicServices, setPublicServices] = useState<ServiceItem[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!companyId) return;
        const resp = await listPublicAgendaServices(companyId);
        if (!alive) return;
        const items: ServiceItem[] = Array.isArray((resp as any)?.services)
          ? (resp as any).services
              .filter((s: any) => (s?.active ?? true) !== false)
              .filter((s: any) => ((s?.channels?.totem ?? true) as boolean) !== false)
              .map((s: any) => ({
                key: String(s?.id || '').trim(),
                label: String(s?.name || '').trim(),
                imageUrl: s?.imageUrl ?? null,
                enabledProfessionalIds: Array.isArray(s?.enabledProfessionalIds)
                  ? s.enabledProfessionalIds.map((p: any) => String(p || '').trim()).filter(Boolean)
                  : undefined,
              }))
              .filter((s: any) => !!s.key && !!s.label)
          : [];
        setPublicServices(items);
      } catch {
        // Silencioso (fallback: config)
      }
    })();
    return () => {
      alive = false;
    };
  }, [companyId]);

  const services = useMemo(() => {
    return publicServices.length > 0 ? publicServices : configServices;
  }, [configServices, publicServices]);

  const [publicProfessionals, setPublicProfessionals] = useState<Item[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!companyId) return;
        const resp = await listPublicAgendaProfessionals(companyId);
        if (!alive) return;
        const items: Item[] = Array.isArray(resp?.professionals)
          ? resp.professionals
              .map((p) => ({
                key: String((p as any)?.id || '').trim(),
                label: String((p as any)?.name || '').trim(),
                photoUrl: (p as any)?.photoUrl ?? null,
                services: Array.isArray((p as any)?.services)
                  ? (p as any).services.map((s: any) => String(s || '').trim()).filter(Boolean)
                  : undefined,
              }))
              .filter((p) => !!p.key && !!p.label)
          : [];
        setPublicProfessionals(items);
      } catch {
        // Silencioso (fallback: config)
      }
    })();
    return () => {
      alive = false;
    };
  }, [companyId]);

  const configProfessionals = useMemo(() => normalizeItems(agendaSettings.professionals), [agendaSettings.professionals]);
  const professionals = useMemo(() => {
    return publicProfessionals.length > 0 ? publicProfessionals : configProfessionals;
  }, [configProfessionals, publicProfessionals]);

  type Step = 'identify' | 'form' | 'success';
  const [step, setStep] = useState<Step>('identify');
  const [identifiedClient, setIdentifiedClient] = useState<
    | null
    | {
        phone: string;
        name: string | null;
        lastServiceKey: string | null;
        lastProfessionalKey: string | null;
      }
  >(null);

  const [phone, setPhone] = useState('');
  const [serviceKey, setServiceKey] = useState<string>('');
  const [professionalKey, setProfessionalKey] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [notes, setNotes] = useState('');

  const selectedService = useMemo(() => {
    if (!serviceKey) return null;
    return services.find((s) => s.key === serviceKey) || null;
  }, [serviceKey, services]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ bookingId: string } | null>(null);

  const filteredProfessionals = useMemo(() => {
    if (!serviceKey) return professionals;
    const svc = services.find((s) => s.key === serviceKey);
    if (svc?.enabledProfessionalIds && svc.enabledProfessionalIds.length > 0) {
      return professionals.filter((p) => svc.enabledProfessionalIds!.includes(p.key));
    }
    return professionals.filter((p) => !p.services || p.services.length === 0 || p.services.includes(serviceKey));
  }, [professionals, serviceKey, services]);

  useEffect(() => {
    if (!serviceKey) return;
    if (services.some((s) => s.key === serviceKey)) return;
    setServiceKey('');
    setProfessionalKey('');
  }, [serviceKey, services]);

  const selectedProfessional = useMemo(() => {
    if (!professionalKey) return null;
    return professionals.find((p) => p.key === professionalKey) || null;
  }, [professionalKey, professionals]);

  const onBack = () => navigate(buildTotemPath(base, 'agenda'));

  const identify = async () => {
    setError(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um telefone válido.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await lookupAgendaClient({ slug: totemSlug, phone: normalizedPhone });
      if (resp.success && resp.found) {
        setIdentifiedClient(resp.client);
        if (!customerName.trim() && resp.client.name) setCustomerName(resp.client.name);
        if (!serviceKey && resp.client.lastServiceKey) setServiceKey(resp.client.lastServiceKey);
        if (!professionalKey && resp.client.lastProfessionalKey) setProfessionalKey(resp.client.lastProfessionalKey);
      } else {
        setIdentifiedClient(null);
      }

      setPhone(normalizedPhone);
      setStep('form');
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao identificar'));
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = async () => {
    setError(null);

    if (!totemSlug) {
      setError('Totem inválido');
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    if (!isValidPhone(normalizedPhone)) {
      setError('Informe um telefone válido.');
      return;
    }

    // Cadastro nível 1: se não existe cliente no CRM, exige nome.
    if (!identifiedClient && !customerName.trim()) {
      setError('Informe seu nome.');
      return;
    }

    const startsAt = toIsoFromDatetimeLocal(startsAtLocal);
    if (!startsAt) {
      setError('Informe uma data e hora válidas.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createAgendaBooking({
        slug: totemSlug,
        phone: normalizedPhone,
        serviceKey: serviceKey || undefined,
        professionalKey: professionalKey || undefined,
        startsAt,
        customerName: customerName.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      setSuccess({ bookingId: res.bookingId });
      setStep('success');
    } catch (e: any) {
      setError(String(e?.message || 'Falha ao criar agendamento'));
    } finally {
      setSubmitting(false);
    }
  };

  if (homeLayout === 'estetica') {
    const bgImg = normalizeMediaUrl(backgroundImage);
    const hasBg = !!bgImg;

    const filteredProfessionals = useMemo(() => {
      if (!selectedService?.enabledProfessionalIds || selectedService.enabledProfessionalIds.length === 0) {
        return professionals;
      }
      return professionals.filter((p) => selectedService.enabledProfessionalIds!.includes(p.key));
    }, [selectedService, professionals]);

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
          {step === 'success' ? (
            <>
              <div className="mb-8 text-[#88b88c]">
                <Calendar className="h-20 w-20 mx-auto" strokeWidth={1} />
              </div>
              <h2 className="text-[#8B7355] text-2xl font-light mb-4">Agendamento solicitado!</h2>
              <p className="text-[#b5a09a] mb-8">Aguarde a confirmação.</p>
              <button
                type="button"
                onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                className="py-3 px-10 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                           text-white transition-all duration-300 shadow-lg hover:shadow-xl"
              >
                Voltar
              </button>
            </>
          ) : (
            <>
              <div className="mb-10 text-[#b5a09a]/60">
                <Calendar className="h-16 w-16 mx-auto" strokeWidth={1} />
              </div>

              <header className="mb-8">
                <h1 className="text-[#b5a09a] text-3xl md:text-4xl font-light mb-4">{title}</h1>
                <p className="text-[#b5a09a]/70 text-sm">{subtitle}</p>
              </header>

              <div className="w-full p-8 rounded-3xl bg-white/50 backdrop-blur-sm border border-white/70 shadow-xl">
                {step === 'identify' ? (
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
                      onClick={identify}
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
                  <div className="space-y-6 text-left">
                    {identifiedClient ? (
                      <div className="text-[#8B7355] text-sm">
                        <p>Cadastro encontrado: <span className="font-semibold">{identifiedClient.name}</span></p>
                        <p className="text-[#b5a09a] mt-1">{phone}</p>
                      </div>
                    ) : (
                      <div>
                        <label className="text-[#8B7355] text-sm font-medium block mb-2">Nome *</label>
                        <input
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Seu nome completo"
                          className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                     text-[#8B7355] placeholder:text-[#b5a09a]/50
                                     outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                        />
                      </div>
                    )}

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-2">Serviço *</label>
                      <select
                        value={serviceKey}
                        onChange={(e) => setServiceKey(e.target.value)}
                        className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                   text-[#8B7355] outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                      >
                        <option value="">Selecione...</option>
                        {services.map((s) => (
                          <option key={s.key} value={s.key}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-2">Barbeiro</label>
                      <select
                        value={professionalKey}
                        onChange={(e) => setProfessionalKey(e.target.value)}
                        className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                   text-[#8B7355] outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                      >
                        <option value="">Qualquer barbeiro</option>
                        {filteredProfessionals.map((p) => (
                          <option key={p.key} value={p.key}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-2">Data e Hora *</label>
                      <input
                        type="datetime-local"
                        value={startsAtLocal}
                        onChange={(e) => setStartsAtLocal(e.target.value)}
                        className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                   text-[#8B7355] outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                      />
                    </div>

                    <div>
                      <label className="text-[#8B7355] text-sm font-medium block mb-2">Observações</label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Alguma observação?"
                        rows={3}
                        className="w-full px-4 py-3 rounded-2xl bg-white/60 border border-[#d4b5ad]/30
                                   text-[#8B7355] placeholder:text-[#b5a09a]/50
                                   outline-none focus:border-[#b5a09a]/50 focus:ring-2 focus:ring-[#b5a09a]/20"
                      />
                    </div>

                    {error && <p className="text-[#c97064] text-sm">{error}</p>}

                    <button
                      type="button"
                      onClick={onSubmit}
                      disabled={submitting}
                      className="w-full py-4 px-8 rounded-full bg-[#d4b5ad]/80 hover:bg-[#d4b5ad]
                                 text-white font-light tracking-wide transition-all duration-300
                                 disabled:opacity-50 disabled:cursor-not-allowed
                                 shadow-lg hover:shadow-xl"
                    >
                      {submitting ? 'Enviando...' : 'Solicitar agendamento'}
                    </button>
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
          )}
        </div>
      </div>
    );
  }

  return (
    <CartorioLayout title={title} subtitle={subtitle} backgroundColor={backgroundColor} backgroundImage={backgroundImage} logoUrl={logoUrl} onBack={onBack}>
      <div className="h-full w-full flex items-center justify-center">
        <div className="w-full max-w-3xl rounded-3xl border border-white/20 bg-white/10 backdrop-blur-sm p-8 text-white">
          {step === 'success' && success ? (
            <div className="text-center">
              <div className="text-3xl font-bold">Agendamento solicitado</div>
              <div className="mt-3 text-white/85">Aguarde a confirmação.</div>
              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => navigate(buildTotemPath(base, 'agenda'))}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-10 py-4 text-lg font-semibold"
                >
                  Voltar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {step === 'identify' ? (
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
                    <div className="mt-3 text-white/80 text-sm">Informe seu WhatsApp para buscarmos seu cadastro.</div>
                  </div>

                  {error ? <div className="text-red-200 font-semibold">{error}</div> : null}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={identify}
                      disabled={submitting}
                      className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-10 py-4 text-lg font-semibold"
                    >
                      {submitting ? 'Buscando...' : 'Continuar'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/20 bg-white/10 px-5 py-4">
                    <div className="min-w-0">
                      <div className="text-sm text-white/75">WhatsApp</div>
                      <div className="truncate text-lg font-semibold">{phone}</div>
                      <div className="mt-1 text-sm text-white/75">
                        {identifiedClient?.name ? `Cadastro encontrado: ${identifiedClient.name}` : 'Cadastro não encontrado. Vamos fazer o cadastro nível 1.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('identify');
                        setError(null);
                        setIdentifiedClient(null);
                      }}
                      className="shrink-0 rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 px-5 py-3 text-sm font-semibold"
                    >
                      Trocar
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-white/90">Nome {identifiedClient ? '(opcional)' : '*'}</label>
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                      placeholder="Seu nome"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-white/90">Serviço</label>
                  <select
                    value={serviceKey}
                    onChange={(e) => {
                      setServiceKey(e.target.value);
                      setProfessionalKey('');
                    }}
                    className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white outline-none focus:ring-2 focus:ring-white/30"
                  >
                    <option value="">Selecione</option>
                    {services.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  {selectedService?.imageUrl ? (
                    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
                      <div className="h-12 w-12 overflow-hidden rounded-xl bg-white/15">
                        <img src={selectedService.imageUrl} alt={selectedService.label} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-white font-semibold">{selectedService.label}</div>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-white/90">Barbeiro</label>
                  <select
                    value={professionalKey}
                    onChange={(e) => setProfessionalKey(e.target.value)}
                    className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white outline-none focus:ring-2 focus:ring-white/30"
                  >
                    <option value="">Selecione</option>
                    {filteredProfessionals.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>

                  {selectedProfessional?.photoUrl ? (
                    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-4 py-3">
                      <div className="h-12 w-12 overflow-hidden rounded-full bg-white/15">
                        <img src={selectedProfessional.photoUrl} alt={selectedProfessional.label} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-white font-semibold">{selectedProfessional.label}</div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-white/90">Data e hora *</label>
                <input
                  type="datetime-local"
                  value={startsAtLocal}
                  onChange={(e) => setStartsAtLocal(e.target.value)}
                  className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white outline-none focus:ring-2 focus:ring-white/30"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-white/90">Observações (opcional)</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="mt-2 w-full rounded-2xl bg-white/15 border border-white/20 px-5 py-4 text-lg text-white placeholder:text-white/50 outline-none focus:ring-2 focus:ring-white/30"
                  placeholder="Preferências, detalhes..."
                />
              </div>

              {error ? <div className="text-red-200 font-semibold">{error}</div> : null}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={submitting}
                  className="rounded-2xl border border-white/25 bg-white/15 hover:bg-white/20 disabled:opacity-60 px-10 py-4 text-lg font-semibold"
                >
                  {submitting ? 'Enviando...' : 'Solicitar'}
                </button>
              </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </CartorioLayout>
  );
}
