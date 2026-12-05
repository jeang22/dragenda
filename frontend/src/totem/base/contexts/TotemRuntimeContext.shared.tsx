import { appLogger } from '@/utils/logger';

export function stablePayloadString(value: unknown) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return '';
  }
}
export function logTotemRuntime(type: string, payload: Record<string, unknown> = {}, level: 'info' | 'warn' = 'info') {
  try {
    const out = { type, scope: 'totem_runtime_sync', timestamp: new Date().toISOString(), ...payload };
    const fn = level === 'warn' ? appLogger.warn : appLogger.info;
    fn(JSON.stringify(out));
  } catch {
    // best-effort diagnostics
  }
}
