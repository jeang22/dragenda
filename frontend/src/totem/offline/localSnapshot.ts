const SNAPSHOT_PREFIX = 'viauniversal:bootstrap:snapshot:';

export type BootstrapSnapshot = {
  configVersion: string;
  mediaVersion: string;
  queueVersion?: string;
  bootstrapVersion?: string;
  payload: any;
  savedAt: string;
};

function key(cacheKey: string) {
  return `${SNAPSHOT_PREFIX}${cacheKey}`;
}

export function readBootstrapSnapshot(cacheKey: string): BootstrapSnapshot | null {
  try {
    const raw = localStorage.getItem(key(cacheKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.payload) return null;
    if (!parsed?.configVersion || !parsed?.mediaVersion) return null;
    return parsed as BootstrapSnapshot;
  } catch {
    return null;
  }
}

export function writeBootstrapSnapshot(cacheKey: string, snapshot: BootstrapSnapshot) {
  try {
    localStorage.setItem(key(cacheKey), JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}
