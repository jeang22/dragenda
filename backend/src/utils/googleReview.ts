export function normalizeGooglePlaceId(raw: unknown): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;

  // Place IDs are typically like "ChIJ..." but can vary.
  // Reject whitespace and overly long values to avoid storing junk.
  if (value.length < 10 || value.length > 200) return null;
  if (/\s/.test(value)) return null;

  // Allow common URL-safe characters.
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;

  return value;
}

export function buildGoogleWriteReviewUrl(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

function extractPlaceIdFromUrl(rawUrl: unknown): string | null {
  const urlString = String(rawUrl ?? '').trim();
  if (!urlString) return null;
  if (!/^https?:\/\//i.test(urlString)) return null;

  try {
    const url = new URL(urlString);
    const placeId = url.searchParams.get('placeid');
    return normalizeGooglePlaceId(placeId);
  } catch {
    return null;
  }
}

export function normalizeTotemSettingsGoogleReview(settings: any): any {
  if (!settings || typeof settings !== 'object') return settings;

  const agenda = settings.agenda;
  if (!agenda || typeof agenda !== 'object') return settings;

  const review = (agenda as any).review;
  if (!review || typeof review !== 'object') return settings;

  const googleReview = (review as any).googleReview;
  if (!googleReview || typeof googleReview !== 'object') return settings;

  const normalizedPlaceId = normalizeGooglePlaceId((googleReview as any).placeId) || extractPlaceIdFromUrl((googleReview as any).url);

  if (!normalizedPlaceId) {
    // If placeId is removed, do not force any url changes.
    // Keep the existing url if present (legacy compatibility).
    return settings;
  }

  const nextGoogleReview = {
    ...(googleReview as any),
    placeId: normalizedPlaceId,
    url: buildGoogleWriteReviewUrl(normalizedPlaceId),
  };

  return {
    ...settings,
    agenda: {
      ...(agenda as any),
      review: {
        ...(review as any),
        googleReview: nextGoogleReview,
      },
    },
  };
}
