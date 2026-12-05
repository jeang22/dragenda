import { Prisma } from '@prisma/client';

import { incrementMetric, logJson, observeMetric } from './observability';
import { prisma } from './prisma';

export function isTransientDbError(error: unknown) {
  const code = String((error as any)?.code || '');
  const message = String((error as any)?.message || error || '').toLowerCase();
  if (code === 'P2028' || code === 'P2034') return true;
  return (
    message.includes('unable to start a transaction') ||
    message.includes('transaction already closed') ||
    message.includes('transaction not found') ||
    message.includes('transactionwriteconflict') ||
    message.includes('write conflict') ||
    message.includes('deadlock') ||
    message.includes('serialization') ||
    message.includes('could not serialize') ||
    message.includes('40001') ||
    message.includes('40p01') ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('maxwait')
  );
}

function isTimeoutLikeDbError(error: unknown) {
  const code = String((error as any)?.code || '');
  const message = String((error as any)?.message || error || '').toLowerCase();
  return code === 'P2028' || message.includes('timeout') || message.includes('timed out') || message.includes('unable to start a transaction');
}

export async function withDbRetry<T>(
  operation: string,
  fn: () => Promise<T>,
  options: { maxAttempts?: number; companyId?: string | null; onRetry?: (error: unknown, attempt: number) => void } = {},
) {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 4);
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const retryable = isTransientDbError(error);
      if (!retryable) throw error;

      if (attempt >= maxAttempts) {
        logJson('error', 'db_transient_error_exhausted', {
          operation,
          companyId: options.companyId || null,
          attempt,
          maxAttempts,
          backoffMs: 0,
          code: (error as any)?.code || null,
          error: String((error as any)?.message || error).slice(0, 500),
        });
        throw error;
      }

      const labels = { operation, companyId: options.companyId || undefined };
      incrementMetric('db_transaction_retries', labels);
      options.onRetry?.(error, attempt);
      if (isTimeoutLikeDbError(error)) incrementMetric('db_transaction_timeouts', labels);

      const backoffMs = Math.min(1500, 50 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 100);
      logJson('warn', 'db_transient_error_retry', {
        metric: 'db_transaction_retries',
        operation,
        companyId: options.companyId || null,
        attempt,
        maxAttempts,
        backoffMs,
        code: (error as any)?.code || null,
        error: String((error as any)?.message || error).slice(0, 500),
      });
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  throw lastError;
}

export function transactionOptions(isolationLevel?: Prisma.TransactionIsolationLevel) {
  return {
    maxWait: Math.max(1000, Number(process.env.PRISMA_TRANSACTION_MAX_WAIT_MS || 20_000) || 20_000),
    timeout: Math.max(1000, Number(process.env.PRISMA_TRANSACTION_TIMEOUT_MS || 20_000) || 20_000),
    ...(isolationLevel ? { isolationLevel } : {}),
  };
}

export async function runDbTransaction<T>(
  operation: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: {
    companyId?: string | null;
    isolationLevel?: Prisma.TransactionIsolationLevel;
    maxAttempts?: number;
    onRetry?: (error: unknown, attempt: number) => void;
  } = {},
) {
  return withDbRetry(
    operation,
    async () => {
      const startedAt = Date.now();
      try {
        return await prisma.$transaction(fn, transactionOptions(options.isolationLevel));
      } finally {
        observeMetric('db_transaction_latency_ms', Date.now() - startedAt, {
          operation,
          companyId: options.companyId || undefined,
        });
      }
    },
    { maxAttempts: options.maxAttempts, companyId: options.companyId, onRetry: options.onRetry },
  );
}
