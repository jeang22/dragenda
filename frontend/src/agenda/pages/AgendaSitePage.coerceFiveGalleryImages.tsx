import { type AgendaSiteGalleryConfig } from '@/agenda/services/agendaSite.service';
import { getActiveProfile } from '@/agenda/profile/terms';

export function buildDefaultGallery(): AgendaSiteGalleryConfig {
  const site = getActiveProfile().site;
  return {
    enabled: true,
    images: site.galleryUrls.map((url, i) => ({ enabled: true, url, alt: `${site.galleryAltPrefix} ${i + 1}` })),
  };
}
export function coerceFiveGalleryImages(images: AgendaSiteGalleryConfig['images'] | undefined | null): AgendaSiteGalleryConfig['images'] {
  const defaults = buildDefaultGallery().images;
  const src = Array.isArray(images) ? images : [];
  const next = [] as AgendaSiteGalleryConfig['images'];
  for (let i = 0; i < 5; i += 1) {
    const cur = src[i];
    const def = defaults[i];
    next.push({
      enabled: Boolean(cur?.enabled ?? def?.enabled ?? true),
      url: String(cur?.url || def?.url || ''),
      alt: (cur?.alt ?? def?.alt ?? null) as any,
    });
  }
  return next;
}
