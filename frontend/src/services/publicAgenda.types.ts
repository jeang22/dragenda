

export type PublicAgendaCachedEnvelope<T> = {
  etag: string | null;
  storedAt: number;
  data: T;
};
export type PublicAgendaUiConfig = {
  variant?: 'default' | 'estetica';
  brandName?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  backgroundColor?: string | null;
  backgroundImage?: string | null;
  heroBadge?: string | null;
  heroTitle?: string | null;
  heroTitleHighlight?: string | null;
  heroSubtitle?: string | null;
  heroPrimaryCtaText?: string | null;
  heroTopCtaText?: string | null;
  about?: {
    enabled?: boolean;
    title?: string | null;
    description?: string | null;
    highlights?: Array<{ enabled?: boolean; title: string; description: string }>;
  };
  gallery?: {
    enabled?: boolean;
    images?: Array<{ enabled?: boolean; url: string; alt?: string | null }>;
  };
  location?: {
    enabled?: boolean;
    title?: string | null;
    description?: string | null;
    addressText?: string | null;
    hoursText?: string | null;
    mapsUrl?: string | null;
    mapEmbedUrl?: string | null;
    mapImageUrl?: string | null;
  };
  whatsapp?: {
    enabled?: boolean;
    phone?: string | null;
    message?: string | null;
  };
  socials?: {
    enabled?: boolean;
    instagram?: { enabled?: boolean; url?: string | null };
    facebook?: { enabled?: boolean; url?: string | null };
    youtube?: { enabled?: boolean; url?: string | null };
    tiktok?: { enabled?: boolean; url?: string | null };
  };
  payments?: {
    enabled?: boolean;
    allowDeposit?: boolean;
    allowFull?: boolean;
    acceptPix?: boolean;
    acceptLink?: boolean;
    acceptCard?: boolean;
    acceptCash?: boolean;
  };
  subscriptionClub?: {
    enabled?: boolean;
    title?: string | null;
    description?: string | null;
    benefits?: string[];
    priceCents?: number | null;
    plans?: Array<{
      id: string;
      enabled: boolean;
      imageUrl?: string | null;
      title: string | null;
      description: string | null;
      benefits: string[];
      priceCents: number | null;
    }>;
  };
};
export type PublicAgendaService = {
  id: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  category: string | null;
  durationMinutes: number;
  price: number;
  enabledProfessionalIds?: string[];
  deposit?: { enabled: boolean; type?: 'percent' | 'fixed'; value?: number };
  channels?: { site?: boolean; totem?: boolean; ai?: boolean };
  active?: boolean;
  /** Preço depende do desenho: o site pede orçamento em vez de agendar. */
  quoteOnly?: boolean;
};
export type PublicAgendaWorkingHoursDay = {
  weekday: number;
  start: string;
  end: string;
};
export type PublicAgendaProfessional = {
  id: string;
  name: string;
  photoUrl?: string | null;
  specialty?: string | null;
  /** Fotos de trabalhos do profissional. */
  works?: string[];
  services?: string[];
  workingHours?: PublicAgendaWorkingHoursDay[];
  active?: boolean;
};
export type PublicAgendaCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  birthDate?: string | null; // YYYY-MM-DD (preferencial)
};
export type PublicAgendaCustomerProfile = {
  id: string; // 'self' ou UUID
  name: string;
  birthDate?: string | null;
};
export type PublicAgendaBusyInterval = {
  bookingId: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  serviceKey: string | null;
  professionalKey: string | null;
  durationMinutes: number;
};
export type PublicAgendaWaitlistEntry = {
  id: string;
  status: string;
  day: string;
  serviceKey: string;
  professionalKey: string | null;
  windowStartMin: number;
  windowEndMin: number;
  createdAt: string;
};
export type PublicAgendaBooking = {
  id: string;
  startsAt: string; // ISO
  status: string;
  serviceKey: string | null;
  professionalKey: string | null;
  customerName: string | null;
  attendeeName?: string | null;
  createdAt: string;
};
export type PublicAgendaBookingPayment = {
  provider: string;
  paymentId: string;
  status: string;
  amount?: number;
  qrCode?: string;
  qrCodeBase64?: string;
  pixCopyPaste?: string;
  pixExpiresAt?: string;
  checkoutUrl?: string;
};
export type PublicAgendaSubscriptionClub = {
  enabled: boolean;
  title: string | null;
  description: string | null;
  benefits: string[];
  priceCents: number | null;
  plans?: Array<{
    id: string;
    enabled: boolean;
    imageUrl?: string | null;
    title: string | null;
    description: string | null;
    benefits: string[];
    priceCents: number | null;
  }>;
};
