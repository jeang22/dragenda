import { companySettingGet, companySettingUpsert } from '@/domains/company/companySettingsApi';

export type AgendaSitePaymentsConfig = {
  enabled: boolean;
  allowDeposit: boolean;
  allowFull: boolean;
  acceptPix: boolean;
  acceptLink: boolean;
  acceptCard: boolean;
  acceptCash: boolean;
};

export type AgendaSiteSubscriptionPlan = {
  id: string;
  enabled: boolean;
  imageUrl?: string | null;
  title?: string | null;
  description?: string | null;
  benefits?: string[];
  priceCents?: number | null;
};

export type AgendaSiteAboutHighlight = {
  enabled: boolean;
  title: string;
  description: string;
};

export type AgendaSiteAboutConfig = {
  enabled: boolean;
  title?: string | null;
  description?: string | null;
  highlights?: AgendaSiteAboutHighlight[];
};

export type AgendaSiteGalleryImage = {
  url: string;
  alt?: string | null;
  enabled?: boolean;
};

export type AgendaSiteGalleryConfig = {
  enabled: boolean;
  images: AgendaSiteGalleryImage[];
};

export type AgendaSiteLocationConfig = {
  enabled: boolean;
  title?: string | null;
  description?: string | null;
  addressText?: string | null;
  hoursText?: string | null;
  mapsUrl?: string | null;
  mapEmbedUrl?: string | null;
  mapImageUrl?: string | null;
};

export type AgendaSiteWhatsAppConfig = {
  enabled: boolean;
  phone?: string | null;
  message?: string | null;
};

export type AgendaSiteSocialLink = {
  enabled: boolean;
  url?: string | null;
};

export type AgendaSiteSocialsConfig = {
  enabled: boolean;
  instagram?: AgendaSiteSocialLink;
  facebook?: AgendaSiteSocialLink;
  youtube?: AgendaSiteSocialLink;
  tiktok?: AgendaSiteSocialLink;
};

export type AgendaSiteConfig = {
  variant: 'default' | 'estetica';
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
  bookingLink?: string | null;
  payments?: AgendaSitePaymentsConfig;
  workingHours?: Array<{ weekday: number; start: string; end: string }>;
  about?: AgendaSiteAboutConfig;
  gallery?: AgendaSiteGalleryConfig;
  location?: AgendaSiteLocationConfig;
  whatsapp?: AgendaSiteWhatsAppConfig;
  socials?: AgendaSiteSocialsConfig;
  subscriptionClub?: {
    enabled: boolean;
    title?: string | null;
    description?: string | null;
    benefits?: string[];
    priceCents?: number | null;
    plans?: AgendaSiteSubscriptionPlan[];
    subscribers?: Array<{
      customerId: string;
      planId?: string | null;
      active: boolean;
      subscribedAt?: string | null;
      cancelledAt?: string | null;
      name?: string | null;
      phone?: string | null;
      email?: string | null;
      mpPreapprovalId?: string | null;
      mpStatus?: string | null;
    }>;
  };
};

const SETTINGS_KEY = 'agenda_site';

function normalizeString(raw: any): string | null {
  const v = String(raw ?? '').trim();
  return v || null;
}

function normalizeEnabled(raw: any, fallback = true): boolean {
  return raw === undefined ? fallback : Boolean(raw);
}

function normalizeSocialLink(raw: any): AgendaSiteSocialLink {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: normalizeEnabled(base?.enabled, false),
    url: normalizeString(base?.url ?? base?.link),
  };
}

function normalizeSocials(raw: any): AgendaSiteSocialsConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: normalizeEnabled(base?.enabled, true),
    instagram: normalizeSocialLink(base?.instagram),
    facebook: normalizeSocialLink(base?.facebook),
    youtube: normalizeSocialLink(base?.youtube),
    tiktok: normalizeSocialLink(base?.tiktok),
  };
}

function normalizeWhatsApp(raw: any): AgendaSiteWhatsAppConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: normalizeEnabled(base?.enabled, false),
    phone: normalizeString(base?.phone ?? base?.numero ?? base?.whatsapp),
    message: normalizeString(base?.message ?? base?.mensagem),
  };
}

function normalizeGallery(raw: any): AgendaSiteGalleryConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  const imagesRaw = Array.isArray(base?.images) ? (base.images as any[]) : Array.isArray(base?.fotos) ? (base.fotos as any[]) : [];
  const images = imagesRaw
    .map((img) => {
      if (typeof img === 'string') {
        const url = normalizeString(img);
        return url ? ({ url, alt: null, enabled: true } as AgendaSiteGalleryImage) : null;
      }
      const obj = img && typeof img === 'object' ? img : {};
      const url = normalizeString((obj as any)?.url ?? (obj as any)?.imageUrl ?? (obj as any)?.src);
      if (!url) return null;
      return {
        url,
        alt: normalizeString((obj as any)?.alt ?? (obj as any)?.descricao),
        enabled: normalizeEnabled((obj as any)?.enabled, true),
      } as AgendaSiteGalleryImage;
    })
    .filter(Boolean) as AgendaSiteGalleryImage[];

  return {
    enabled: normalizeEnabled(base?.enabled, true),
    images,
  };
}

function normalizeAbout(raw: any): AgendaSiteAboutConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  const highlightsRaw = Array.isArray(base?.highlights) ? (base.highlights as any[]) : Array.isArray(base?.cards) ? (base.cards as any[]) : [];
  const highlights = highlightsRaw
    .map((h) => {
      const obj = h && typeof h === 'object' ? h : {};
      const title = normalizeString((obj as any)?.title ?? (obj as any)?.titulo);
      const description = normalizeString((obj as any)?.description ?? (obj as any)?.descricao);
      if (!title || !description) return null;
      return {
        enabled: normalizeEnabled((obj as any)?.enabled, true),
        title,
        description,
      } as AgendaSiteAboutHighlight;
    })
    .filter(Boolean) as AgendaSiteAboutHighlight[];

  return {
    enabled: normalizeEnabled(base?.enabled, true),
    title: normalizeString(base?.title ?? base?.titulo),
    description: normalizeString(base?.description ?? base?.descricao),
    highlights,
  };
}

function normalizeLocation(raw: any): AgendaSiteLocationConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: normalizeEnabled(base?.enabled, true),
    title: normalizeString(base?.title ?? base?.titulo),
    description: normalizeString(base?.description ?? base?.descricao),
    addressText: normalizeString(base?.addressText ?? base?.endereco ?? base?.address),
    hoursText: normalizeString(base?.hoursText ?? base?.horarios ?? base?.hours),
    mapsUrl: normalizeString(base?.mapsUrl ?? base?.mapsLink ?? base?.googleMapsUrl),
    mapEmbedUrl: normalizeString(base?.mapEmbedUrl ?? base?.embedUrl),
    mapImageUrl: normalizeString(base?.mapImageUrl ?? base?.mapImage),
  };
}

function normalizeVariant(raw: any): 'default' | 'estetica' {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'estetica' || v === 'estética') return 'estetica';
  return 'default';
}

function normalizePayments(raw: any): AgendaSitePaymentsConfig {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: Boolean(base?.enabled),
    allowDeposit: base?.allowDeposit === undefined ? true : Boolean(base?.allowDeposit),
    allowFull: base?.allowFull === undefined ? true : Boolean(base?.allowFull),
    acceptPix: base?.acceptPix === undefined ? true : Boolean(base?.acceptPix),
    acceptLink: base?.acceptLink === undefined ? true : Boolean(base?.acceptLink),
    acceptCard: base?.acceptCard === undefined ? false : Boolean(base?.acceptCard),
    acceptCash: base?.acceptCash === undefined ? false : Boolean(base?.acceptCash),
  };
}

function normalizeWorkingHours(raw: any) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((w: any) => ({
      weekday: Number(w?.weekday),
      start: String(w?.start || '').trim(),
      end: String(w?.end || '').trim(),
    }))
    .filter((w: any) => Number.isFinite(w.weekday) && w.weekday >= 0 && w.weekday <= 6 && w.start && w.end);
}

function normalizeSubscriptionClub(raw: any) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const normalizeBenefits = (benefitsRaw: any) => {
    if (Array.isArray(benefitsRaw)) return benefitsRaw.map((x: any) => String(x || '').trim()).filter(Boolean);
    if (typeof benefitsRaw === 'string') {
      return String(benefitsRaw)
        .split(/\r?\n/)
        .map((x) => String(x || '').trim())
        .filter(Boolean);
    }
    return [] as string[];
  };

  const normalizePriceCents = (rawValue: any) => {
    const num = Number(rawValue);
    return Number.isFinite(num) ? Math.max(0, Math.round(num)) : null;
  };

  const legacyBenefits = normalizeBenefits(base?.benefits);
  const legacyPriceCents = normalizePriceCents(base?.priceCents ?? base?.price_centavos ?? base?.price);

  const plansRaw = Array.isArray(base?.plans) ? (base.plans as any[]) : [];
  const plans = plansRaw
    .map((p) => {
      const id = String(p?.id || '').trim();
      if (!id) return null;
      const imageUrl = String(p?.imageUrl || p?.image || p?.fotoUrl || p?.bannerUrl || '').trim();
      return {
        id,
        enabled: p?.enabled === undefined ? true : Boolean(p?.enabled),
        imageUrl: imageUrl || null,
        title: String(p?.title || p?.nome || '').trim() || null,
        description: String(p?.description || p?.descricao || '').trim() || null,
        benefits: normalizeBenefits(p?.benefits),
        priceCents: normalizePriceCents(p?.priceCents ?? p?.price_centavos ?? p?.price),
      };
    })
    .filter(Boolean) as AgendaSiteSubscriptionPlan[];

  const normalizedPlans: AgendaSiteSubscriptionPlan[] = plans.length
    ? plans
    : [
        {
          id: 'default',
          enabled: true,
          title: String(base?.title || base?.nome || '').trim() || null,
          description: String(base?.description || base?.descricao || '').trim() || null,
          benefits: legacyBenefits,
          priceCents: legacyPriceCents,
        },
      ];

  const fallbackPlan = normalizedPlans.find((p) => p.enabled) || normalizedPlans[0] || null;
  const benefits = fallbackPlan ? (fallbackPlan.benefits || []) : legacyBenefits;
  const priceCents = fallbackPlan ? (fallbackPlan.priceCents ?? null) : legacyPriceCents;

  const subscribersRaw = Array.isArray(base?.subscribers) ? (base.subscribers as any[]) : [];
  const subscribers = subscribersRaw
    .map((s) => {
      const customerId = String(s?.customerId || s?.customer_id || '').trim();
      if (!customerId) return null;
      return {
        customerId,
        planId: String(s?.planId || s?.plan_id || '').trim() || null,
        active: s?.active === undefined ? true : Boolean(s?.active),
        subscribedAt: String(s?.subscribedAt || s?.subscribed_at || '').trim() || null,
        cancelledAt: String(s?.cancelledAt || s?.canceledAt || '').trim() || null,
        name: String(s?.name || '').trim() || null,
        phone: String(s?.phone || '').trim() || null,
        email: String(s?.email || '').trim() || null,
        mpPreapprovalId: String(s?.mpPreapprovalId || s?.mp_preapproval_id || '').trim() || null,
        mpStatus: String(s?.mpStatus || s?.mp_status || '').trim() || null,
      };
    })
    .filter(Boolean) as any[];

  return {
    enabled: Boolean(base?.enabled),
    title: String(base?.title || base?.nome || '').trim() || null,
    description: String(base?.description || base?.descricao || '').trim() || null,
    benefits,
    priceCents,
    plans: normalizedPlans,
    subscribers,
  };
}

export function normalizeAgendaSiteConfig(raw: any): AgendaSiteConfig {
  const base = raw && typeof raw === 'object' ? raw : {};

  return {
    variant: normalizeVariant(base?.variant ?? base),
    brandName: normalizeString(base?.brandName),
    logoUrl: normalizeString(base?.logoUrl),
    primaryColor: normalizeString(base?.primaryColor),
    backgroundColor: normalizeString(base?.backgroundColor),
    backgroundImage: normalizeString(base?.backgroundImage),
    heroBadge: normalizeString(base?.heroBadge ?? base?.heroPill ?? base?.badgeText),
    heroTitle: normalizeString(base?.heroTitle),
    heroTitleHighlight: normalizeString(base?.heroTitleHighlight ?? base?.heroHighlight ?? base?.heroEmphasis),
    heroSubtitle: normalizeString(base?.heroSubtitle),
    heroPrimaryCtaText: normalizeString(base?.heroPrimaryCtaText ?? base?.heroCtaText ?? base?.primaryCtaText),
    heroTopCtaText: normalizeString(base?.heroTopCtaText ?? base?.topCtaText),
    bookingLink: normalizeString(base?.bookingLink ?? base?.link),
    payments: normalizePayments(base?.payments),
    workingHours: normalizeWorkingHours(base?.workingHours),
    about: normalizeAbout(base?.about ?? base?.sobre),
    gallery: normalizeGallery(base?.gallery ?? base?.galeria),
    location: normalizeLocation(base?.location ?? base?.localizacao),
    whatsapp: normalizeWhatsApp(base?.whatsapp),
    socials: normalizeSocials(base?.socials ?? base?.redesSociais),
    subscriptionClub: normalizeSubscriptionClub(base?.subscriptionClub),
  };
}

export async function getAgendaSiteConfig(): Promise<AgendaSiteConfig> {
  const resp = await companySettingGet<unknown>(SETTINGS_KEY);
  return normalizeAgendaSiteConfig((resp as any)?.value);
}

export async function saveAgendaSiteConfig(config: AgendaSiteConfig) {
  const payload = normalizeAgendaSiteConfig(config);
  return companySettingUpsert(SETTINGS_KEY, payload as any);
}
