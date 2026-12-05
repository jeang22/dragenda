const KEY_PREFIX = 'viau:totem';
const LEGACY_KEY_PREFIXES = ['viau:totem', 'via:totem', 'totem'];

export type TotemDeviceSession = {
  slug: string;
  companyId: string;
  totemId: string;
  segment: string;
  deviceId: string;
  deviceToken: string;
  refreshToken: string;
};

function key(slug: string) {
  return `${KEY_PREFIX}:${slug}`;
}

function installKey(slug: string) {
  return `${key(slug)}:installUnlocked`;
}

function createCompatDeviceId() {
  try {
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    const bytes = new Uint8Array(16);
    if (c && typeof c.getRandomValues === 'function') {
      c.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } catch {
    return `device_${Date.now()}_${Math.floor(Math.random() * 1_000_000_000)}`;
  }
}

function normalizeSlug(slug: string) {
  return String(slug || '').trim();
}

function persistSession(session: TotemDeviceSession) {
  const slug = normalizeSlug(session.slug);
  if (!slug) return;
  const raw = JSON.stringify(session);
  localStorage.setItem(`${key(slug)}:session`, raw);
  localStorage.setItem(`${key(slug)}:deviceId`, session.deviceId);
  localStorage.setItem(`${KEY_PREFIX}:session:${slug}`, raw);
  localStorage.setItem(`${KEY_PREFIX}:deviceId:${slug}`, session.deviceId);
  localStorage.setItem(`via:totem:${slug}:session`, raw);
  localStorage.setItem(`via:totem:${slug}:deviceId`, session.deviceId);
}

function normalizeSession(raw: unknown, fallbackSlug: string): TotemDeviceSession | null {
  const parsed = raw && typeof raw === 'object' ? (raw as Partial<TotemDeviceSession> & { ok?: boolean }) : null;
  if (!parsed || parsed.ok === false) return null;
  if (!parsed.deviceId || !parsed.deviceToken || !parsed.refreshToken) return null;
  const slug = String(parsed.slug || fallbackSlug || '').trim();
  if (!slug) return null;
  return {
    slug,
    companyId: String(parsed.companyId || ''),
    totemId: String(parsed.totemId || ''),
    segment: String(parsed.segment || ''),
    deviceId: String(parsed.deviceId || ''),
    deviceToken: String(parsed.deviceToken || ''),
    refreshToken: String(parsed.refreshToken || ''),
  };
}

function parseSessionJson(raw: string | null, fallbackSlug: string): TotemDeviceSession | null {
  if (!raw) return null;
  try {
    return normalizeSession(JSON.parse(raw), fallbackSlug);
  } catch {
    return null;
  }
}

function readLocalStorageValue(storageKey: string) {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function readStoredSessionAnyKey(slug: string): TotemDeviceSession | null {
  const normalizedSlug = normalizeSlug(slug);
  if (!normalizedSlug || typeof window === 'undefined') return null;

  const directKeys = [
    `${key(normalizedSlug)}:session`,
    `${KEY_PREFIX}:session:${normalizedSlug}`,
    `via:totem:${normalizedSlug}:session`,
    `totem:${normalizedSlug}:session`,
  ];

  for (const storageKey of directKeys) {
    const found = parseSessionJson(readLocalStorageValue(storageKey), normalizedSlug);
    if (found) {
      persistSession(found);
      return found;
    }
  }

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const storageKey = localStorage.key(i) || '';
      const lowerKey = storageKey.toLowerCase();
      const lowerSlug = normalizedSlug.toLowerCase();
      if (!lowerKey.includes('totem') || !lowerKey.includes('session')) continue;
      if (!lowerKey.includes(lowerSlug)) continue;
      const found = parseSessionJson(localStorage.getItem(storageKey), normalizedSlug);
      if (found && found.slug.toLowerCase() === lowerSlug) {
        persistSession(found);
        return found;
      }
    }
  } catch {
    // best-effort local restore
  }

  return null;
}

function readStoredDeviceIdAnyKey(slug: string): string | null {
  const normalizedSlug = normalizeSlug(slug);
  if (!normalizedSlug || typeof window === 'undefined') return null;

  const fromSession = readStoredSessionAnyKey(normalizedSlug)?.deviceId;
  if (fromSession) return fromSession;

  const directKeys = LEGACY_KEY_PREFIXES.flatMap((prefix) => [
    `${prefix}:${normalizedSlug}:deviceId`,
    `${prefix}:deviceId:${normalizedSlug}`,
  ]);

  for (const storageKey of directKeys) {
    const value = String(readLocalStorageValue(storageKey) || '').trim();
    if (value) {
      localStorage.setItem(`${key(normalizedSlug)}:deviceId`, value);
      localStorage.setItem(`${KEY_PREFIX}:deviceId:${normalizedSlug}`, value);
      return value;
    }
  }

  try {
    const lowerSlug = normalizedSlug.toLowerCase();
    for (let i = 0; i < localStorage.length; i += 1) {
      const storageKey = localStorage.key(i) || '';
      const lowerKey = storageKey.toLowerCase();
      if (!lowerKey.includes('totem') || !lowerKey.includes('deviceid') || !lowerKey.includes(lowerSlug)) continue;
      const value = String(localStorage.getItem(storageKey) || '').trim();
      if (value) {
        localStorage.setItem(`${key(normalizedSlug)}:deviceId`, value);
        localStorage.setItem(`${KEY_PREFIX}:deviceId:${normalizedSlug}`, value);
        return value;
      }
    }
  } catch {
    // best-effort local restore
  }

  return null;
}

function readNativeTotemSession(slug: string): TotemDeviceSession | null {
  const normalizedSlug = normalizeSlug(slug);
  if (!normalizedSlug || typeof window === 'undefined') return null;

  const w = window as any;
  const readers = [
    w.Android?.getTotemSession,
    w.ViaTvAndroid?.getTotemSession,
  ].filter((fn): fn is (slug?: string) => string | void => typeof fn === 'function');

  for (const reader of readers) {
    try {
      const raw = reader(normalizedSlug);
      if (!raw || typeof raw !== 'string') continue;
      const session = normalizeSession(JSON.parse(raw), normalizedSlug);
      if (!session) continue;
      if (!session.companyId || !session.totemId) continue;
      persistSession(session);
      return session;
    } catch {
      // best-effort native restore
    }
  }

  return null;
}

function readNativeTotemDeviceId(slug: string): string | null {
  const normalizedSlug = normalizeSlug(slug);
  if (!normalizedSlug || typeof window === 'undefined') return null;

  const w = window as any;
  const readers = [
    w.Android?.getTotemDeviceId,
    w.ViaTvAndroid?.getTotemDeviceId,
  ].filter((fn): fn is (slug?: string) => string | void => typeof fn === 'function');

  for (const reader of readers) {
    try {
      const value = String(reader(normalizedSlug) || '').trim();
      if (value) {
        localStorage.setItem(`${key(normalizedSlug)}:deviceId`, value);
        localStorage.setItem(`${KEY_PREFIX}:deviceId:${normalizedSlug}`, value);
        return value;
      }
    } catch {
      // best-effort native restore
    }
  }

  return null;
}

export function getOrCreateDeviceId(slug: string): string {
  const normalizedSlug = normalizeSlug(slug);
  const existing = localStorage.getItem(`${key(normalizedSlug)}:deviceId`);
  if (existing) return existing;

  const fromStoredSession = readStoredSessionAnyKey(normalizedSlug)?.deviceId;
  if (fromStoredSession) return fromStoredSession;

  const fromStoredDevice = readStoredDeviceIdAnyKey(normalizedSlug);
  if (fromStoredDevice) return fromStoredDevice;

  const fromNativeSession = readNativeTotemSession(normalizedSlug)?.deviceId;
  if (fromNativeSession) return fromNativeSession;

  const fromNativeDevice = readNativeTotemDeviceId(normalizedSlug);
  if (fromNativeDevice) return fromNativeDevice;

  const id = createCompatDeviceId();
  localStorage.setItem(`${key(normalizedSlug)}:deviceId`, id);
  localStorage.setItem(`${KEY_PREFIX}:deviceId:${normalizedSlug}`, id);
  return id;
}

export function getDeviceId(slug: string): string | null {
  const normalizedSlug = normalizeSlug(slug);
  return (
    localStorage.getItem(`${key(normalizedSlug)}:deviceId`) ||
    readStoredDeviceIdAnyKey(normalizedSlug) ||
    readNativeTotemSession(normalizedSlug)?.deviceId ||
    readNativeTotemDeviceId(normalizedSlug)
  );
}

export function getSession(slug: string): TotemDeviceSession | null {
  const normalizedSlug = normalizeSlug(slug);
  const raw = localStorage.getItem(`${key(normalizedSlug)}:session`);
  const direct = parseSessionJson(raw, normalizedSlug);
  if (direct) return direct;
  return readStoredSessionAnyKey(normalizedSlug) || readNativeTotemSession(normalizedSlug);
}

export function setSession(session: TotemDeviceSession) {
  persistSession(session);
}

export function clearSession(slug: string) {
  localStorage.removeItem(`${key(slug)}:session`);
  // mantém deviceId persistido
}

export function getInstallUnlocked(slug: string): boolean {
  return localStorage.getItem(installKey(slug)) === '1';
}

export function setInstallUnlocked(slug: string, unlocked: boolean) {
  localStorage.setItem(installKey(slug), unlocked ? '1' : '0');
}

export function authHeadersFor(slug: string): HeadersInit {
  const session = getSession(slug);
  const deviceId = getDeviceId(slug);

  if (!session?.deviceToken || !deviceId) return {};
  return {
    Authorization: `Bearer ${session.deviceToken}`,
    'X-Device-Id': deviceId,
  };
}
