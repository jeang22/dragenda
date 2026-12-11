import { useLayoutEffect, useMemo } from 'react';
import { getActiveProfile, T } from '@/agenda/profile/terms';
import { brandStyleFromHex } from '@/pages/public-booking/parts';
import { Sparkles, Coffee, Heart, Instagram, Facebook, Youtube, Music2 } from 'lucide-react';
import { buildWhatsAppUrl } from '@/pages/public-booking/text';

export function usePageContent({ ui, profileKey }: { ui: import("@/services/publicAgenda").PublicAgendaUiConfig; profileKey: import("@/agenda/profile/profiles").AgendaProfileKey }) {


  // Cor da marca: a do perfil, ou a configurada pela empresa. Vale para a página inteira (inclusive janelas).
  // Layout effect: aplica antes da primeira pintura.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const cls = `site-${getActiveProfile().themeClass.replace('-theme', '')}`;
    root.classList.add(cls);
    const custom = brandStyleFromHex(ui?.primaryColor) as Record<string, string> | undefined;
    const keys = custom ? Object.keys(custom) : [];
    for (const k of keys) root.style.setProperty(k, custom![k]);
    return () => {
      root.classList.remove(cls);
      for (const k of keys) root.style.removeProperty(k);
    };
  }, [profileKey, ui?.primaryColor]);


  const brandName = useMemo(() => {
    return String(ui?.brandName || '').trim() || T.fallbackBrand;
  }, [ui?.brandName, profileKey]);


  const heroBadgeText = useMemo(() => {
    return String(ui?.heroBadge || '').trim() || getActiveProfile().publicPage.heroBadge;
  }, [ui?.heroBadge, profileKey]);


  const heroTopCtaText = useMemo(() => {
    return String(ui?.heroTopCtaText || '').trim() || 'Agendar';
  }, [ui?.heroTopCtaText]);


  const heroPrimaryCtaText = useMemo(() => {
    return String(ui?.heroPrimaryCtaText || '').trim() || 'Agendar Agora';
  }, [ui?.heroPrimaryCtaText]);


  const heroTitleText = useMemo(() => String(ui?.heroTitle || '').trim(), [ui?.heroTitle]);

  const heroTitleHighlight = useMemo(() => String(ui?.heroTitleHighlight || '').trim(), [ui?.heroTitleHighlight]);

  const heroSubtitleText = useMemo(() => {
    return (
      String(ui?.heroSubtitle || '').trim() ||
      getActiveProfile().publicPage.heroSubtitle
    );
  }, [ui?.heroSubtitle, profileKey]);


  const aboutEnabled = ui?.about?.enabled ?? true;

  const galleryEnabled = ui?.gallery?.enabled ?? true;

  const locationEnabled = ui?.location?.enabled ?? true;

  const socialsEnabled = ui?.socials?.enabled ?? true;


  const aboutHighlights = useMemo(() => {
    const presetHighlights = getActiveProfile().publicPage.highlights;
    const defaults = [Sparkles, Coffee, Heart].map((Icon, i) => ({ Icon, ...presetHighlights[i] }));

    const cfg = ui?.about;
    const configured = (cfg?.highlights || []).filter((h) => h && (h.enabled ?? true));
    return defaults.map((d, idx) => {
      const h = configured[idx];
      return {
        Icon: d.Icon,
        title: String(h?.title || d.title),
        description: String(h?.description || d.description),
      };
    });
  }, [ui?.about, profileKey]);


  const galleryImages = useMemo(() => {
    const site = getActiveProfile().site;
    const defaults = site.galleryUrls.map((url, i) => ({ url, alt: `${site.galleryAltPrefix} ${i + 1}` }));

    const cfgImages = Array.isArray(ui?.gallery?.images) ? ui!.gallery!.images : [];

    return defaults.map((def, idx) => {
      const cur: any = cfgImages[idx];
      const url = String(cur?.url || '').trim();
      const enabled = cur?.enabled ?? true;
      if (enabled === false || !url) return def;
      return {
        url,
        alt: String(cur?.alt || def.alt || `Foto ${idx + 1}`),
      };
    });
  }, [ui?.gallery, profileKey]);


  const socialLinks = useMemo(() => {
    const s = ui?.socials;
    const links = [
      { key: 'instagram' as const, Icon: Instagram, url: String(s?.instagram?.url || ''), enabled: Boolean(s?.instagram?.enabled) },
      { key: 'facebook' as const, Icon: Facebook, url: String(s?.facebook?.url || ''), enabled: Boolean(s?.facebook?.enabled) },
      { key: 'youtube' as const, Icon: Youtube, url: String(s?.youtube?.url || ''), enabled: Boolean(s?.youtube?.enabled) },
      { key: 'tiktok' as const, Icon: Music2, url: String(s?.tiktok?.url || ''), enabled: Boolean(s?.tiktok?.enabled) },
    ];
    return links.filter((l) => l.enabled && l.url.trim().length > 0);
  }, [ui?.socials]);


  const whatsappUrl = useMemo(() => {
    if (!ui?.whatsapp?.enabled) return null;
    return buildWhatsAppUrl(ui?.whatsapp?.phone || null, ui?.whatsapp?.message || null);
  }, [ui?.whatsapp]);

  return { brandName, aboutEnabled, locationEnabled, heroTopCtaText, heroBadgeText, heroTitleText, heroTitleHighlight, heroSubtitleText, heroPrimaryCtaText, aboutHighlights, galleryEnabled, galleryImages, socialsEnabled, socialLinks, whatsappUrl };
}
