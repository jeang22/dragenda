import { appLogger } from '@/utils/logger';
type OfflineLogLevel = 'info' | 'warn' | 'error';

export type OfflineLogEntry = {
  ts: string;
  level: OfflineLogLevel;
  event: string;
  data?: unknown;
};

const STORAGE_KEY = 'viauniversal:totem:offlineLog:v1';
const MAX_ENTRIES = 400;

function safeNowIso() {
  try {
    return new Date().toISOString();
  } catch {
    return String(Date.now());
  }
}

function safeSerialize(value: unknown) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

function readAll(): OfflineLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(entries: OfflineLogEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
  } catch {
    // ignore
  }
}

export function offlineLog(level: OfflineLogLevel, event: string, data?: unknown) {
  const entry: OfflineLogEntry = {
    ts: safeNowIso(),
    level,
    event: String(event || 'event'),
    data: data === undefined ? undefined : safeSerialize(data),
  };

  try {
    const entries = readAll();
    entries.push(entry);
    writeAll(entries);
  } catch {
    // ignore
  }

  // Keep console noise low in prod; dev can inspect localStorage anyway.
  if (import.meta.env.MODE === 'development') {
    const fn = level === 'error' ? appLogger.error : level === 'warn' ? appLogger.warn : appLogger.info;
    fn('[totem-offline]', entry.event, entry.data ?? '');
  }
}

export function getOfflineLogs(): OfflineLogEntry[] {
  return readAll();
}

export function clearOfflineLogs() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getOfflineLogsKey() {
  return STORAGE_KEY;
}
