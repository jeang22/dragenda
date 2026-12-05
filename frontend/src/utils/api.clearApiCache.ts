

export const cache = new Map<string, { data: unknown; timestamp: number }>();
export function clearApiCache() {
  cache.clear();
}
