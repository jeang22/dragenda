

export const PUBLIC_AGENDA_CACHE_PREFIX = 'publicAgenda:v1';
export function cacheKey(companyId: string, resource: string) {
  return `${PUBLIC_AGENDA_CACHE_PREFIX}:${companyId}:${resource}`;
}
