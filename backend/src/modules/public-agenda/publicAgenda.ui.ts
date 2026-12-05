

export function normalizeUi(raw: unknown, companyName?: string | null) {
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as any) : {};
  const v = String(base?.variant ?? raw ?? '').trim().toLowerCase();
  const variant = v === 'estetica' || v === 'estética' ? 'estetica' : 'default';

  const normalizeString = (value: any) => {
    const s = String(value ?? '').trim();
    return s || null;
  };

  const normalizeEnabled = (value: any, fallback = true) => {
    return value === undefined ? fallback : Boolean(value);
  };

  const paymentsBase = base?.payments && typeof base.payments === 'object' && !Array.isArray(base.payments)
    ? (base.payments as any)
    : {};
  const payments = {
    enabled: Boolean(paymentsBase?.enabled),
    allowDeposit: paymentsBase?.allowDeposit === undefined ? true : Boolean(paymentsBase?.allowDeposit),
    allowFull: paymentsBase?.allowFull === undefined ? true : Boolean(paymentsBase?.allowFull),
    acceptPix: paymentsBase?.acceptPix === undefined ? true : Boolean(paymentsBase?.acceptPix),
    acceptLink: paymentsBase?.acceptLink === undefined ? true : Boolean(paymentsBase?.acceptLink),
    acceptCard: paymentsBase?.acceptCard === undefined ? false : Boolean(paymentsBase?.acceptCard),
    acceptCash: paymentsBase?.acceptCash === undefined ? false : Boolean(paymentsBase?.acceptCash),
  };

  const clubBase = base?.subscriptionClub && typeof base.subscriptionClub === 'object' && !Array.isArray(base.subscriptionClub)
    ? (base.subscriptionClub as any)
    : {};
  const clubEnabled = Boolean(clubBase?.enabled);

  const normalizeBenefits = (benefitsRaw: any) => {
    if (Array.isArray(benefitsRaw)) {
      return benefitsRaw.map((x: any) => String(x || '').trim()).filter(Boolean);
    }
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

  const legacyBenefits = normalizeBenefits(clubBase?.benefits);
  const legacyPriceCents = normalizePriceCents(clubBase?.priceCents ?? clubBase?.price_centavos ?? clubBase?.price);

  const plansRaw = Array.isArray(clubBase?.plans) ? (clubBase.plans as any[]) : [];
  const plans = plansRaw
    .map((p) => {
      const id = String(p?.id || '').trim();
      if (!id) return null;
      const benefits = normalizeBenefits(p?.benefits);
      const priceCents = normalizePriceCents(p?.priceCents ?? p?.price_centavos ?? p?.price);
      const imageUrl = String(p?.imageUrl || p?.image || p?.fotoUrl || p?.bannerUrl || '').trim();
      return {
        id,
        enabled: p?.enabled === undefined ? true : Boolean(p?.enabled),
        imageUrl: imageUrl || null,
        title: String(p?.title || p?.nome || '').trim() || null,
        description: String(p?.description || p?.descricao || '').trim() || null,
        benefits,
        priceCents,
      };
    })
    .filter(Boolean) as Array<{
    id: string;
    enabled: boolean;
    title: string | null;
    description: string | null;
    benefits: string[];
    priceCents: number | null;
  }>;

  const normalizedPlans = plans.length
    ? plans
    : [
        {
          id: 'default',
          enabled: true,
          title: String(clubBase?.title || clubBase?.nome || '').trim() || null,
          description: String(clubBase?.description || clubBase?.descricao || '').trim() || null,
          benefits: legacyBenefits,
          priceCents: legacyPriceCents,
        },
      ];

  const aboutBase = base?.about && typeof base.about === 'object' && !Array.isArray(base.about)
    ? (base.about as any)
    : base?.sobre && typeof base.sobre === 'object' && !Array.isArray(base.sobre)
      ? (base.sobre as any)
      : {};
  const aboutHighlightsRaw = Array.isArray(aboutBase?.highlights)
    ? (aboutBase.highlights as any[])
    : Array.isArray(aboutBase?.cards)
      ? (aboutBase.cards as any[])
      : [];
  const aboutHighlights = aboutHighlightsRaw
    .map((h) => {
      const obj = h && typeof h === 'object' && !Array.isArray(h) ? (h as any) : {};
      const title = normalizeString(obj?.title ?? obj?.titulo);
      const description = normalizeString(obj?.description ?? obj?.descricao);
      if (!title || !description) return null;
      return {
        enabled: normalizeEnabled(obj?.enabled, true),
        title,
        description,
      };
    })
    .filter(Boolean) as any[];

  const galleryBase = base?.gallery && typeof base.gallery === 'object' && !Array.isArray(base.gallery)
    ? (base.gallery as any)
    : base?.galeria && typeof base.galeria === 'object' && !Array.isArray(base.galeria)
      ? (base.galeria as any)
      : {};
  const galleryImagesRaw = Array.isArray(galleryBase?.images)
    ? (galleryBase.images as any[])
    : Array.isArray(galleryBase?.fotos)
      ? (galleryBase.fotos as any[])
      : [];
  const galleryImages = galleryImagesRaw
    .map((img) => {
      if (typeof img === 'string') {
        const url = normalizeString(img);
        return url ? ({ enabled: true, url, alt: null } as any) : null;
      }
      const obj = img && typeof img === 'object' && !Array.isArray(img) ? (img as any) : {};
      const url = normalizeString(obj?.url ?? obj?.imageUrl ?? obj?.src);
      if (!url) return null;
      return {
        enabled: normalizeEnabled(obj?.enabled, true),
        url,
        alt: normalizeString(obj?.alt ?? obj?.descricao),
      };
    })
    .filter(Boolean) as any[];

  const locationBase = base?.location && typeof base.location === 'object' && !Array.isArray(base.location)
    ? (base.location as any)
    : base?.localizacao && typeof base.localizacao === 'object' && !Array.isArray(base.localizacao)
      ? (base.localizacao as any)
      : {};

  const whatsappBase = base?.whatsapp && typeof base.whatsapp === 'object' && !Array.isArray(base.whatsapp)
    ? (base.whatsapp as any)
    : {};

  const socialsBase = base?.socials && typeof base.socials === 'object' && !Array.isArray(base.socials)
    ? (base.socials as any)
    : base?.redesSociais && typeof base.redesSociais === 'object' && !Array.isArray(base.redesSociais)
      ? (base.redesSociais as any)
      : {};
  const normalizeSocialLink = (socialRaw: any) => {
    const sBase = socialRaw && typeof socialRaw === 'object' && !Array.isArray(socialRaw) ? (socialRaw as any) : {};
    return {
      enabled: normalizeEnabled(sBase?.enabled, false),
      url: normalizeString(sBase?.url ?? sBase?.link),
    };
  };

  const resolvedBrandName = String(base?.brandName || base?.empresa || '').trim() || String(companyName || '').trim() || null;

  return {
    variant,
    brandName: resolvedBrandName,
    logoUrl: String(base?.logoUrl || base?.logo || '').trim() || null,
    primaryColor: String(base?.primaryColor || base?.corPrimaria || '').trim() || null,
    backgroundColor: String(base?.backgroundColor || base?.corFundo || '').trim() || null,
    backgroundImage: String(base?.backgroundImage || base?.heroImage || '').trim() || null,
    heroBadge: normalizeString(base?.heroBadge ?? base?.heroPill ?? base?.badgeText),
    heroTitle: String(base?.heroTitle || base?.titulo || '').trim() || null,
    heroTitleHighlight: normalizeString(base?.heroTitleHighlight ?? base?.heroHighlight ?? base?.heroEmphasis),
    heroSubtitle: String(base?.heroSubtitle || base?.subtitulo || '').trim() || null,
    heroPrimaryCtaText: normalizeString(base?.heroPrimaryCtaText ?? base?.heroCtaText ?? base?.primaryCtaText),
    heroTopCtaText: normalizeString(base?.heroTopCtaText ?? base?.topCtaText),

    payments,

    about: {
      enabled: normalizeEnabled(aboutBase?.enabled, true),
      title: normalizeString(aboutBase?.title ?? aboutBase?.titulo),
      description: normalizeString(aboutBase?.description ?? aboutBase?.descricao),
      highlights: aboutHighlights,
    },

    gallery: {
      enabled: normalizeEnabled(galleryBase?.enabled, true),
      images: galleryImages,
    },

    location: {
      enabled: normalizeEnabled(locationBase?.enabled, true),
      title: normalizeString(locationBase?.title ?? locationBase?.titulo),
      description: normalizeString(locationBase?.description ?? locationBase?.descricao),
      addressText: normalizeString(locationBase?.addressText ?? locationBase?.endereco ?? locationBase?.address),
      hoursText: normalizeString(locationBase?.hoursText ?? locationBase?.horarios ?? locationBase?.hours),
      mapsUrl: normalizeString(locationBase?.mapsUrl ?? locationBase?.mapsLink ?? locationBase?.googleMapsUrl),
      mapEmbedUrl: normalizeString(locationBase?.mapEmbedUrl ?? locationBase?.embedUrl),
      mapImageUrl: normalizeString(locationBase?.mapImageUrl ?? locationBase?.mapImage),
    },

    whatsapp: {
      enabled: normalizeEnabled(whatsappBase?.enabled, false),
      phone: normalizeString(whatsappBase?.phone ?? whatsappBase?.numero ?? whatsappBase?.whatsapp),
      message: normalizeString(whatsappBase?.message ?? whatsappBase?.mensagem),
    },

    socials: {
      enabled: normalizeEnabled(socialsBase?.enabled, true),
      instagram: normalizeSocialLink(socialsBase?.instagram),
      facebook: normalizeSocialLink(socialsBase?.facebook),
      youtube: normalizeSocialLink(socialsBase?.youtube),
      tiktok: normalizeSocialLink(socialsBase?.tiktok),
    },

    subscriptionClub: {
      enabled: clubEnabled,
      title: String(clubBase?.title || clubBase?.nome || '').trim() || null,
      description: String(clubBase?.description || clubBase?.descricao || '').trim() || null,
      benefits: legacyBenefits,
      priceCents: legacyPriceCents,
      plans: normalizedPlans,
    },
  };
}
