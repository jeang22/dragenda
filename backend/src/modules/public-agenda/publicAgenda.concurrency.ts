

export const SERIALIZABLE_MAX_ATTEMPTS = 5;
export function isSerializableRetryable(err: unknown) {
  const code = String((err as any)?.code || '');
  const message = String((err as any)?.message || '');
  return code === 'P2034' || message.includes('40001') || /serialization|deadlock/i.test(message);
}
export async function withSerializableRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= SERIALIZABLE_MAX_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isSerializableRetryable(err) || attempt >= SERIALIZABLE_MAX_ATTEMPTS) throw err;
      await new Promise((resolve) => setTimeout(resolve, Math.min(250, 25 * attempt * attempt)));
    }
  }
  throw lastErr;
}
export function bookingLockKey(companyId: string, startsAt: Date, endsAt: Date) {
  return `agenda-booking:${companyId}:${startsAt.toISOString().slice(0, 10)}:${endsAt.toISOString().slice(0, 10)}`;
}
