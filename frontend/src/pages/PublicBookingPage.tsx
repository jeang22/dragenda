import { useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LegalFooter } from '@/components/LegalFooter';
import { Briefcase, Phone, Flower2, PenTool, Scissors } from 'lucide-react';

import { type PublicAgendaBusyInterval, type PublicAgendaCustomerProfile, type PublicAgendaProfessional, type PublicAgendaService, type PublicAgendaUiConfig, type PublicAgendaWorkingHoursDay, peekPublicAgendaUi } from '@/services/publicAgenda';
import { getActiveProfile } from '@/agenda/profile/terms';
import { brandStyleFromHex } from '@/pages/public-booking/parts';
import type { BookingItem, SelectionState, CustomerSession } from '@/pages/public-booking/types';
import { Badge } from '@/pages/public-booking/ui';
import { RescheduleModal } from '@/pages/public-booking/RescheduleModal';
import { WaitlistModal } from '@/pages/public-booking/WaitlistModal';
import { ServiceDetailModal } from '@/pages/public-booking/ServiceDetailModal';
import { ClubPage } from '@/pages/public-booking/ClubPage';
import { SiteFooter } from '@/pages/public-booking/SiteFooter';
import { LocationSection } from '@/pages/public-booking/LocationSection';
import { HeroSection } from '@/pages/public-booking/HeroSection';
import { TopNavbar } from '@/pages/public-booking/TopNavbar';
import { StepConfirm } from '@/pages/public-booking/StepConfirm';
import { StickyBookCta } from '@/pages/public-booking/StickyBookCta';
import { QuoteRequestModal } from '@/pages/public-booking/QuoteRequestModal';
import { HeroSkeleton, TeamSkeleton } from '@/pages/public-booking/SiteSkeletons';
import type { SectionsReady } from '@/pages/public-booking/types';
import { StepSchedule } from '@/pages/public-booking/StepSchedule';
import { StepServices } from '@/pages/public-booking/StepServices';
import { CustomerPanelCard } from '@/pages/public-booking/CustomerPanelCard';
import { useClubSubscription } from '@/pages/public-booking/hooks/useClubSubscription';
import { useScheduleHelpers } from '@/pages/public-booking/hooks/useScheduleHelpers';
import { useWaitlistModal } from '@/pages/public-booking/hooks/useWaitlistModal';
import { useRescheduleFlow } from '@/pages/public-booking/hooks/useRescheduleFlow';
import { useBookingPayment } from '@/pages/public-booking/hooks/useBookingPayment';
import { useCustomerSession } from '@/pages/public-booking/hooks/useCustomerSession';
import { SuccessScreen } from '@/pages/public-booking/SuccessScreen';
import { PixPaymentScreen } from '@/pages/public-booking/PixPaymentScreen';
import { MissingCompanyScreen } from '@/pages/public-booking/MissingCompanyScreen';
import { usePageContent } from '@/pages/public-booking/hooks/usePageContent';
import { useBookingItems } from '@/pages/public-booking/hooks/useBookingItems';
import { useBookingSubmit } from '@/pages/public-booking/hooks/useBookingSubmit';
import { usePublicAgendaLoaders } from '@/pages/public-booking/hooks/usePublicAgendaLoaders';
import { CustomerDrawer } from '@/pages/public-booking/CustomerDrawer';
import { BookingSection } from '@/pages/public-booking/BookingSection';
import { TeamSection } from '@/pages/public-booking/TeamSection';

const DEFAULT_TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30'
];

// --- Main Page ---

function PublicAgendaStudioPage() {
  const { companyId } = useParams();
  const resolvedCompanyId = String(companyId || '').trim();
  const customerStorageKey = resolvedCompanyId ? `agenda_customer_session:${resolvedCompanyId}` : 'agenda_customer_session';

  // Nasce com o /ui embutido no HTML (ou da visita anterior): sem cor padrão antes da do estúdio.
  const [ui, setUi] = useState<PublicAgendaUiConfig>(() => peekPublicAgendaUi(resolvedCompanyId)?.ui || {});

  const profileKey = getActiveProfile().key;
  const pp = getActiveProfile().publicPage;
  const ServiceIcon = profileKey === 'barbearia' ? Scissors : profileKey === 'agenda' ? Briefcase : profileKey === 'tatuagem' ? PenTool : Flower2;
  const { brandName, aboutEnabled, locationEnabled, heroTopCtaText, heroBadgeText, heroTitleText, heroTitleHighlight, heroSubtitleText, heroPrimaryCtaText, aboutHighlights, galleryEnabled, galleryImages, socialsEnabled, socialLinks, whatsappUrl } = usePageContent({ ui, profileKey });

  const [services, setServices] = useState<PublicAgendaService[]>([]);
  const [professionals, setProfessionals] = useState<PublicAgendaProfessional[]>([]);
  const [companyWorkingHours, setCompanyWorkingHours] = useState<PublicAgendaWorkingHoursDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState<SectionsReady>(() => ({ ui: !!peekPublicAgendaUi(resolvedCompanyId), services: false, professionals: false }));
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState(1);

  // Mobile-first UX:
  // - Usamos uma âncora dedicada no STEP 3 para garantir scroll suave para o topo da confirmação.
  // - Evita o bug de "pular para o fim" ao trocar de etapa, e elimina a necessidade do usuário rolar manualmente.
  const confirmationTopRef = useRef<HTMLDivElement | null>(null);

  // Mobile-first UI tokens (CTA / botões principais):
  // Requisitos: w-full, min-height 48px, padding confortável, borda consistente e espaçamento vertical previsível.
  const mobilePrimaryButtonBase =
    'w-full min-h-[48px] px-6 py-3 rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed box-border';
  const mobileSecondaryButtonBase =
    'w-full min-h-[48px] px-6 py-3 rounded-2xl font-bold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed box-border';

  const [step1Tab, setStep1Tab] = useState<'servicos' | 'assinaturas'>('servicos');
  const [items, setItems] = useState<BookingItem[]>([]);
  const [selections, setSelections] = useState<SelectionState>({});
  const [samePerson, setSamePerson] = useState<boolean | null>(null);
  const [lgpdAccepted, setLgpdAccepted] = useState(false);

  const [profiles, setProfiles] = useState<PublicAgendaCustomerProfile[]>([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [profilesError, setProfilesError] = useState<string | null>(null);
  const [newProfileForm, setNewProfileForm] = useState({ name: '', birthDate: '' });
  const [singleAttendeeProfileId, setSingleAttendeeProfileId] = useState<string>('self');
  const [newProfileTargetItemId, setNewProfileTargetItemId] = useState<string | null>(null);

  const { getWeekday, getRangesForDay, intersectRanges, isPastDate, todayString, timeToMinutes, minutesToTime } = useScheduleHelpers();
  const [authError, setAuthError] = useState<string | null>(null);
  const { openWaitlistModal, waitlistJoinedByItemId, waitlistModalOpen, waitlistModalItemId, waitlistModalAnyProfessional, closeWaitlistModal, waitlistModalError, setWaitlistModalAnyProfessional, setWaitlistModalWindow, getDefaultWaitlistWindow, waitlistModalWindow, waitlistModalNotes, setWaitlistModalNotes, waitlistModalSubmitting, setWaitlistModalError, setWaitlistModalSubmitting, setWaitlistJoinedByItemId } = useWaitlistModal({ getWeekday, getRangesForDay, companyWorkingHours, professionals, intersectRanges, selections, setAuthError });

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [busyCache, setBusyCache] = useState<Record<string, PublicAgendaBusyInterval[]>>({});
  const busyKey = (date: string, proId: string) => `${date}::${proId || 'any'}`;

  const scrollToBooking = () => {
    document.getElementById('agendamento')?.scrollIntoView({ behavior: 'smooth' });
  };

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{
    bookingIds: string[];
    summary?: Array<{ serviceName: string; date: string; time: string; professionalName?: string | null; attendeeName?: string | null }>;
    /** O que o servidor realmente enviou ao cliente */
    sent?: { whatsapp: boolean; email: boolean };
  } | null>(null);
  const [modalServiceId, setModalServiceId] = useState<string | null>(null);
  const [modalAddQty, setModalAddQty] = useState<number>(1);

  const modalService = useMemo(() => {
    const id = String(modalServiceId || '').trim();
    if (!id) return null;
    return services.find((s) => String(s.id) === id) || null;
  }, [modalServiceId, services]);

  const [customerSession, setCustomerSession] = useState<CustomerSession | null>(null);
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const { reloadClubMe, setClubMeSubscribed, setClubMeError, setClubMePlanId, setClubMeMpStatus, ensureClubPublicKey, loadMercadoPagoSdk, setClubPageOpen, clubMeSubscribed, clubMeMpStatus, clubMeError, clubPageOpen, selectedClubPlanImageUrl, clubMePlanId, clubPlans, clubSelectedPlanId, selectedClubPlan, setClubSelectedPlanId, clubNeedsCard, clubPayerEmail, setClubPayerEmail, clubCardNumber, setClubCardNumber, clubCardName, setClubCardName, clubCardExpMonth, setClubCardExpMonth, clubCardExpYear, setClubCardExpYear, clubCardCvv, setClubCardCvv, clubCardDoc, setClubCardDoc, clubMeLoading, clubActionLoading, handleSubscribeOrChangeClub, handleCancelClub } = useClubSubscription({ ui, customerSession, resolvedCompanyId });
  const {  } = usePublicAgendaLoaders({ setReady, resolvedCompanyId, items, selections, busyKey, busyCache, setBusyCache, setLoading, setError, setUi, setServices, setProfessionals, setCompanyWorkingHours, setModalAddQty, modalServiceId, step, customerSession, setProfilesError, setProfilesLoading, setProfiles });
  const { getAvailableSlots, singleSelectedService, singleSelectedDepositEnabled, singleSelectedDeposit, isAttendeeAssignmentValid, selectedItemsDetailed, categories, selectedServiceCounts, totalPrice, getConflictsFor, removeItem, updateSelection, isConfigurationValid, addServiceItems } = useBookingItems({ isPastDate, services, getWeekday, professionals, getRangesForDay, companyWorkingHours, intersectRanges, todayString, busyCache, busyKey, timeToMinutes, minutesToTime, selections, items, samePerson, setItems, setSelections, setModalServiceId });

  const { handleAuthSubmit, authForm, setAuthLoading, reloadCustomerBookings, handleCustomerLogout, setCustomerTab, customerTab, bookingsError, bookingsLoading, bookingsUpcoming, setBookingsError, bookingsPast, authMode, setAuthMode, setAuthForm, isAuthPasswordValid, authLoading } = useCustomerSession({ resolvedCompanyId, customerStorageKey, setCustomerSession, customerSession, reloadClubMe, ui, setCustomerDrawerOpen, setClubMeSubscribed, setClubMeError, setClubMePlanId, setClubMeMpStatus, setAuthError, setError });
  const { setRescheduleBooking, setRescheduleError, setRescheduleForm, setRescheduleModalOpen, rescheduleModalOpen, rescheduleBooking, rescheduleSubmitting, rescheduleError, rescheduleForm, rescheduleProKeyForSlots, rescheduleBusyKey, rescheduleBusyCache, setRescheduleSubmitting } = useRescheduleFlow({ resolvedCompanyId, getAvailableSlots });

  const { setBookingPaymentError, bookingPayEnabled, bookingPayHasAnyMethod, bookingPayAmount, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, tokenizeBookingCard, bookingPayMode, bookingPayCanPix, setBookingPayment, setBookingPaymentBookingId, bookingPaymentBookingId, bookingPayment, bookingPaymentError, checkBookingPaymentStatus, bookingPaymentChecking, bookingPayAllowDeposit, singleDepositAmount, setBookingPayMode, bookingPayAllowFull, setBookingPayMethod, setBookingPayPayerEmail, bookingPayCardNumber, setBookingPayCardNumber, bookingPayCardName, setBookingPayCardName, bookingPayCardExpMonth, setBookingPayCardExpMonth, bookingPayCardExpYear, setBookingPayCardExpYear, bookingPayCardCvv, setBookingPayCardCvv, bookingPayCardDoc, setBookingPayCardDoc } = useBookingPayment({ ui, singleSelectedService, singleSelectedDepositEnabled, singleSelectedDeposit, ensureClubPublicKey, loadMercadoPagoSdk, resolvedCompanyId, customerSession, setSuccess });
  const { resetFlow, scrollToNewProfile, handleFinalSubmit } = useBookingSubmit({ resolvedCompanyId, setError, setSubmitting, setAuthError, setBookingPaymentError, samePerson, customerSession, handleAuthSubmit, isAttendeeAssignmentValid, authForm, bookingPayEnabled, bookingPayHasAnyMethod, singleSelectedDepositEnabled, bookingPayAmount, selectedItemsDetailed, profiles, selections, singleAttendeeProfileId, professionals, setSuccess, bookingPayMethod, bookingPayCanCard, bookingPayPayerEmail, tokenizeBookingCard, bookingPayMode, bookingPayCanPix, setBookingPayment, setBookingPaymentBookingId, setAuthLoading, setStep, setItems, setSelections, setSamePerson, setSingleAttendeeProfileId, setNewProfileForm, setNewProfileTargetItemId, setProfilesError, setModalServiceId, setModalAddQty, success, reloadCustomerBookings });

  // --- Render UI ---

  if (!resolvedCompanyId) return (
    <MissingCompanyScreen />
  );

  if (bookingPaymentBookingId && bookingPayment) {
    const qrBase64 = String((bookingPayment as any)?.qrCodeBase64 || '').trim();
    const pixCopyPaste = String((bookingPayment as any)?.pixCopyPaste || '').trim();
    const status = String((bookingPayment as any)?.status || '').trim();
    
    return (
      <PixPaymentScreen status={status} qrBase64={qrBase64} pixCopyPaste={pixCopyPaste} bookingPaymentError={bookingPaymentError} checkBookingPaymentStatus={checkBookingPaymentStatus} bookingPaymentChecking={bookingPaymentChecking} setBookingPayment={setBookingPayment} setBookingPaymentBookingId={setBookingPaymentBookingId} />
    );
  }

  if (success) {
    return (
      <SuccessScreen brandName={brandName} resetFlow={resetFlow} success={success} />
    );
  }

  const renderCustomerPanelCard = (variant: 'drawer' | 'navbar') => {
    const hint = customerSession
      ? pp.welcomeSpace
      : 'Acesse para gerenciar seus horários.';

    return (
      <CustomerPanelCard pp={pp} hint={hint} customerSession={customerSession} handleCustomerLogout={handleCustomerLogout} ui={ui} setCustomerTab={setCustomerTab} setClubPageOpen={setClubPageOpen} variant={variant} setCustomerDrawerOpen={setCustomerDrawerOpen} customerTab={customerTab} bookingsError={bookingsError} bookingsLoading={bookingsLoading} bookingsUpcoming={bookingsUpcoming} services={services} professionals={professionals} setRescheduleBooking={setRescheduleBooking} setRescheduleError={setRescheduleError} setRescheduleForm={setRescheduleForm} setRescheduleModalOpen={setRescheduleModalOpen} resolvedCompanyId={resolvedCompanyId} reloadCustomerBookings={reloadCustomerBookings} setBookingsError={setBookingsError} bookingsPast={bookingsPast} clubMeSubscribed={clubMeSubscribed} clubMeMpStatus={clubMeMpStatus} clubMeError={clubMeError} authMode={authMode} setAuthMode={setAuthMode} setAuthError={setAuthError} authForm={authForm} setAuthForm={setAuthForm} isAuthPasswordValid={isAuthPasswordValid} authError={authError} authLoading={authLoading} handleAuthSubmit={handleAuthSubmit} />
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans overflow-x-hidden selection:bg-rose-200 selection:text-rose-900">
      
      {!ready.ui ? <HeroSkeleton /> : <>
      {/* Top Navbar */}
      <TopNavbar ui={ui} brandName={brandName} aboutEnabled={aboutEnabled} pp={pp} locationEnabled={locationEnabled} setCustomerDrawerOpen={setCustomerDrawerOpen} customerSession={customerSession} scrollToBooking={scrollToBooking} heroTopCtaText={heroTopCtaText} />

      {/* Hero Section */}
      <HeroSection ui={ui} pp={pp} heroBadgeText={heroBadgeText} heroTitleText={heroTitleText} heroTitleHighlight={heroTitleHighlight} heroSubtitleText={heroSubtitleText} scrollToBooking={scrollToBooking} heroPrimaryCtaText={heroPrimaryCtaText} setStep1Tab={setStep1Tab} />
      </>}

      {/* Celular: serviços logo depois da capa; sobre, galeria e equipe vêm depois. */}
      <div className="flex flex-col">
      <div className="order-2 lg:order-1 flex flex-col">
      {/* About Highlights */}
      {ready.ui && aboutEnabled ? (
        <section id="sobre" className="py-24 bg-white relative">
          <div className="max-w-6xl mx-auto px-6 relative z-10">
            <div className="text-center mb-16">
              <Badge className="bg-rose-50 text-rose-500 mb-4">A Experiência</Badge>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900">
                {String(ui?.about?.title || getActiveProfile().publicPage.aboutTitle)}
              </h2>
              {ui?.about?.description ? (
                <p className="text-slate-500 mt-5 max-w-2xl mx-auto text-lg leading-relaxed">{String(ui.about.description)}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
              {aboutHighlights.map((h, idx) => (
                <div key={`${idx}-${h.title}`} className="flex flex-col items-center text-center group">
                  <div className="w-20 h-20 rounded-3xl bg-slate-50 flex items-center justify-center mb-6 text-rose-400 group-hover:bg-rose-50 group-hover:scale-110 transition-all duration-500 shadow-sm border border-slate-100">
                    <h.Icon size={32} strokeWidth={1.5} />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-3">{h.title}</h3>
                  <p className="text-base text-slate-500 leading-relaxed">{h.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Gallery Section */}
      {ready.ui && galleryEnabled && galleryImages.length > 0 ? (
        <section className="py-24 bg-slate-50">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-center mb-16">
              <Badge className="bg-rose-50 text-rose-500 mb-4">Galeria</Badge>
              <h2 className="text-3xl md:text-5xl font-black text-slate-900">Nosso Espaço</h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
              {galleryImages.map((img, idx) => {
                const isBig = idx === 0;
                return (
                  <div
                    key={`${idx}-${img.url}`}
                    className={`${isBig ? 'col-span-2 md:col-span-2 row-span-2' : ''} rounded-[2rem] overflow-hidden ${isBig ? 'shadow-lg shadow-slate-200/50' : 'shadow-sm'} h-48 sm:h-auto relative group`}
                  >
                    <img
                      src={img.url}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      alt={String((img as any)?.alt || `Foto ${idx + 1}`)}
                    />
                    <div className="absolute inset-0 bg-slate-900/10 group-hover:bg-transparent transition-colors duration-500"></div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {/* Professionals Section */}
      {ready.professionals ? <TeamSection professionals={professionals} /> : <TeamSkeleton />}
      </div>

      {/* Main Booking Application Section */}
      <div className="order-1 lg:order-2">
      <BookingSection servicesReady={ready.services} step={step} ServiceIcon={ServiceIcon} setStep={setStep} error={error} confirmationTopRef={confirmationTopRef} ui={ui} setStep1Tab={setStep1Tab} step1Tab={step1Tab} pp={pp} searchTerm={searchTerm} setSearchTerm={setSearchTerm} categories={categories} setCategoryFilter={setCategoryFilter} categoryFilter={categoryFilter} services={services} selectedServiceCounts={selectedServiceCounts} setModalServiceId={setModalServiceId} items={items} totalPrice={totalPrice} mobilePrimaryButtonBase={mobilePrimaryButtonBase} samePerson={samePerson} setSamePerson={setSamePerson} selectedItemsDetailed={selectedItemsDetailed} getConflictsFor={getConflictsFor} selections={selections} getAvailableSlots={getAvailableSlots} removeItem={removeItem} professionals={professionals} updateSelection={updateSelection} todayString={todayString} openWaitlistModal={openWaitlistModal} waitlistJoinedByItemId={waitlistJoinedByItemId} isConfigurationValid={isConfigurationValid} customerSession={customerSession} authMode={authMode} setAuthMode={setAuthMode} setAuthError={setAuthError} authError={authError} handleCustomerLogout={handleCustomerLogout} authForm={authForm} setAuthForm={setAuthForm} isAuthPasswordValid={isAuthPasswordValid} handleAuthSubmit={handleAuthSubmit} authLoading={authLoading} profilesError={profilesError} profilesLoading={profilesLoading} singleAttendeeProfileId={singleAttendeeProfileId} setSingleAttendeeProfileId={setSingleAttendeeProfileId} setNewProfileTargetItemId={setNewProfileTargetItemId} scrollToNewProfile={scrollToNewProfile} profiles={profiles} isAttendeeAssignmentValid={isAttendeeAssignmentValid} newProfileForm={newProfileForm} setNewProfileForm={setNewProfileForm} resolvedCompanyId={resolvedCompanyId} setProfilesError={setProfilesError} setProfilesLoading={setProfilesLoading} setProfiles={setProfiles} newProfileTargetItemId={newProfileTargetItemId} mobileSecondaryButtonBase={mobileSecondaryButtonBase} bookingPayEnabled={bookingPayEnabled} bookingPayHasAnyMethod={bookingPayHasAnyMethod} singleSelectedDepositEnabled={singleSelectedDepositEnabled} singleSelectedService={singleSelectedService} bookingPayAllowDeposit={bookingPayAllowDeposit} singleDepositAmount={singleDepositAmount} setBookingPayMode={setBookingPayMode} bookingPayMode={bookingPayMode} bookingPayAllowFull={bookingPayAllowFull} bookingPayCanPix={bookingPayCanPix} setBookingPayMethod={setBookingPayMethod} bookingPayMethod={bookingPayMethod} bookingPayCanCard={bookingPayCanCard} bookingPayPayerEmail={bookingPayPayerEmail} setBookingPayPayerEmail={setBookingPayPayerEmail} bookingPayCardNumber={bookingPayCardNumber} setBookingPayCardNumber={setBookingPayCardNumber} bookingPayCardName={bookingPayCardName} setBookingPayCardName={setBookingPayCardName} bookingPayCardExpMonth={bookingPayCardExpMonth} setBookingPayCardExpMonth={setBookingPayCardExpMonth} bookingPayCardExpYear={bookingPayCardExpYear} setBookingPayCardExpYear={setBookingPayCardExpYear} bookingPayCardCvv={bookingPayCardCvv} setBookingPayCardCvv={setBookingPayCardCvv} bookingPayCardDoc={bookingPayCardDoc} setBookingPayCardDoc={setBookingPayCardDoc} lgpdAccepted={lgpdAccepted} setLgpdAccepted={setLgpdAccepted} handleFinalSubmit={handleFinalSubmit} submitting={submitting} />
      </div>
      </div>

      {/* Location Section */}
      {ready.ui ? <LocationSection locationEnabled={locationEnabled} ui={ui} /> : null}

      <StickyBookCta enabled={step === 1 && items.length === 0} label={heroPrimaryCtaText || 'Agendar'} onClick={scrollToBooking} />

      {/* Footer */}
      {ready.ui ? <SiteFooter brandName={brandName} pp={pp} aboutEnabled={aboutEnabled} ui={ui} socialsEnabled={socialsEnabled} socialLinks={socialLinks} /> : null}

      {/* Floating WhatsApp CTA */}
      {whatsappUrl ? (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="fixed bottom-8 right-8 w-16 h-16 bg-emerald-500 hover:bg-emerald-400 rounded-full flex items-center justify-center shadow-[0_8px_30px_rgb(16,185,129,0.3)] transition-transform transform hover:scale-110 z-50 text-white"
          aria-label="Fale conosco no WhatsApp"
        >
          <Phone size={28} />
        </a>
      ) : null}

      {/* Club Page Overlay (Light Theme Adaptado) */}
      {<ClubPage clubPageOpen={clubPageOpen} setClubPageOpen={setClubPageOpen} ui={ui} selectedClubPlanImageUrl={selectedClubPlanImageUrl} clubMeSubscribed={clubMeSubscribed} clubMeMpStatus={clubMeMpStatus} clubMePlanId={clubMePlanId} clubMeError={clubMeError} clubPlans={clubPlans} clubSelectedPlanId={clubSelectedPlanId} selectedClubPlan={selectedClubPlan} setClubSelectedPlanId={setClubSelectedPlanId} clubNeedsCard={clubNeedsCard} clubPayerEmail={clubPayerEmail} setClubPayerEmail={setClubPayerEmail} clubCardNumber={clubCardNumber} setClubCardNumber={setClubCardNumber} clubCardName={clubCardName} setClubCardName={setClubCardName} clubCardExpMonth={clubCardExpMonth} setClubCardExpMonth={setClubCardExpMonth} clubCardExpYear={clubCardExpYear} setClubCardExpYear={setClubCardExpYear} clubCardCvv={clubCardCvv} setClubCardCvv={setClubCardCvv} clubCardDoc={clubCardDoc} setClubCardDoc={setClubCardDoc} clubMeLoading={clubMeLoading} clubActionLoading={clubActionLoading} handleSubscribeOrChangeClub={handleSubscribeOrChangeClub} handleCancelClub={handleCancelClub} />}

      {/* Mobile Customer Drawer */}
      {<CustomerDrawer customerDrawerOpen={customerDrawerOpen} setCustomerDrawerOpen={setCustomerDrawerOpen} pp={pp} renderCustomerPanelCard={renderCustomerPanelCard} />}

      {/* Service Detail Modal */}
      {modalService?.quoteOnly ? (
        <QuoteRequestModal key={modalService.id} companyId={resolvedCompanyId} service={modalService} onClose={() => setModalServiceId(null)} defaultName={customerSession?.customer?.name || ''} defaultPhone={customerSession?.customer?.phone || ''} />
      ) : null}
      {<ServiceDetailModal modalService={modalService?.quoteOnly ? null : modalService} setModalServiceId={setModalServiceId} ServiceIcon={ServiceIcon} setModalAddQty={setModalAddQty} modalAddQty={modalAddQty} addServiceItems={addServiceItems} />}

      {/* Waitlist Modal */}
      {<WaitlistModal waitlistModalOpen={waitlistModalOpen} waitlistModalItemId={waitlistModalItemId} items={items} selections={selections} services={services} professionals={professionals} waitlistModalAnyProfessional={waitlistModalAnyProfessional} closeWaitlistModal={closeWaitlistModal} waitlistModalError={waitlistModalError} customerSession={customerSession} authError={authError} authMode={authMode} authForm={authForm} setAuthForm={setAuthForm} handleAuthSubmit={handleAuthSubmit} authLoading={authLoading} mobilePrimaryButtonBase={mobilePrimaryButtonBase} setAuthMode={setAuthMode} setAuthError={setAuthError} mobileSecondaryButtonBase={mobileSecondaryButtonBase} setWaitlistModalAnyProfessional={setWaitlistModalAnyProfessional} setWaitlistModalWindow={setWaitlistModalWindow} getDefaultWaitlistWindow={getDefaultWaitlistWindow} waitlistModalWindow={waitlistModalWindow} waitlistModalNotes={waitlistModalNotes} setWaitlistModalNotes={setWaitlistModalNotes} waitlistModalSubmitting={waitlistModalSubmitting} resolvedCompanyId={resolvedCompanyId} setWaitlistModalError={setWaitlistModalError} setWaitlistModalSubmitting={setWaitlistModalSubmitting} setWaitlistJoinedByItemId={setWaitlistJoinedByItemId} />}

      {/* Reschedule Modal */}
      {<RescheduleModal rescheduleModalOpen={rescheduleModalOpen} rescheduleBooking={rescheduleBooking} rescheduleSubmitting={rescheduleSubmitting} setRescheduleModalOpen={setRescheduleModalOpen} setRescheduleBooking={setRescheduleBooking} rescheduleError={rescheduleError} services={services} professionals={professionals} todayString={todayString} rescheduleForm={rescheduleForm} setRescheduleForm={setRescheduleForm} rescheduleProKeyForSlots={rescheduleProKeyForSlots} rescheduleBusyKey={rescheduleBusyKey} rescheduleBusyCache={rescheduleBusyCache} getAvailableSlots={getAvailableSlots} pp={pp} resolvedCompanyId={resolvedCompanyId} customerSession={customerSession} setRescheduleError={setRescheduleError} setRescheduleSubmitting={setRescheduleSubmitting} reloadCustomerBookings={reloadCustomerBookings} />}

      <LegalFooter companyId={resolvedCompanyId || undefined} />

      <style>{`
        html { scroll-behavior: smooth; }
        .pb-safe { padding-bottom: calc(1.5rem + env(safe-area-inset-bottom)); }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        * { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
        input[type="date"]::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.6; transition: 0.3s; }
        input[type="time"]::-webkit-calendar-picker-indicator { cursor: pointer; opacity: 0.6; transition: 0.3s; }
        input[type="date"]:hover::-webkit-calendar-picker-indicator, input[type="time"]:hover::-webkit-calendar-picker-indicator { opacity: 1; }
      `}</style>
    </div>
  );
}

export default PublicAgendaStudioPage;