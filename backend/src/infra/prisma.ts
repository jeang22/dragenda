import '../config/env'; // garante o carregamento do .env antes de abrir o pool
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { incrementMetric, logJson } from './observability';

declare global {
  // eslint-disable-next-line no-var
  var __studiotimePrisma: PrismaClient | undefined;
  // eslint-disable-next-line no-var
  var __studiotimePgPool: Pool | undefined;
}

const pgPool: Pool = global.__studiotimePgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    // O adapter do Prisma envia datas sem fuso (horário UTC). Com a sessão em outro fuso o Postgres
    // gravava o instante errado (ex.: +3h em São Paulo). UTC na sessão mantém tudo coerente.
    options: '-c timezone=UTC',
    max: Math.max(1, Number(process.env.DB_POOL_MAX || process.env.PGPOOL_MAX || 20) || 20),
    connectionTimeoutMillis: Math.max(1000, Number(process.env.DB_POOL_CONNECTION_TIMEOUT_MS || 10_000) || 10_000),
    idleTimeoutMillis: Math.max(1000, Number(process.env.DB_POOL_IDLE_TIMEOUT_MS || 30_000) || 30_000),
  });

export function getPgPoolStats() {
  return {
    totalCount: pgPool.totalCount,
    idleCount: pgPool.idleCount,
    waitingCount: pgPool.waitingCount,
  };
}

const adapter = new PrismaPg(pgPool);
const transactionMaxWaitMs = Math.max(1000, Number(process.env.PRISMA_TRANSACTION_MAX_WAIT_MS || 20_000) || 20_000);
const transactionTimeoutMs = Math.max(1000, Number(process.env.PRISMA_TRANSACTION_TIMEOUT_MS || 20_000) || 20_000);

export const prisma: PrismaClient = global.__studiotimePrisma ??
  new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: transactionMaxWaitMs,
      timeout: transactionTimeoutMs,
    },
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'event', level: 'error' },
    ],
  });

const slowQueryThresholdMs = Math.max(1, Number(process.env.DB_SLOW_QUERY_THRESHOLD_MS || 500) || 500);
function isRetryablePrismaLogEvent(event: Prisma.LogEvent) {
  const message = String(event.message || '').toLowerCase();
  return (
    message.includes('transaction failed due to a write conflict') ||
    message.includes('transactionwriteconflict') ||
    message.includes('write conflict') ||
    message.includes('deadlock') ||
    message.includes('serialization') ||
    message.includes('could not serialize') ||
    message.includes('40001') ||
    message.includes('40p01') ||
    message.includes('p2034') ||
    message.includes('p2028') ||
    message.includes('transaction already closed') ||
    message.includes('transaction not found') ||
    message.includes('unable to start a transaction')
  );
}
const prismaAny = prisma as PrismaClient & {
  __viaObservabilityInstalled?: boolean;
  $on(event: 'query', cb: (event: Prisma.QueryEvent) => void): void;
  $on(event: 'error', cb: (event: Prisma.LogEvent) => void): void;
};

if (!prismaAny.__viaObservabilityInstalled) {
  prismaAny.__viaObservabilityInstalled = true;
  prismaAny.$on('query', (event) => {
    const durationMs = Number(event.duration || 0);
    if (durationMs < slowQueryThresholdMs) return;
    incrementMetric('db_query_slow_count', { target: event.target || 'unknown' });
    logJson('warn', 'db_slow_query', {
      metric: 'db_query_slow_count',
      durationMs,
      target: event.target,
      query: String(event.query || '').replace(/\s+/g, ' ').slice(0, 500),
    });
  });
  prismaAny.$on('error', (event) => {
    if (isRetryablePrismaLogEvent(event)) {
      // Retryable transaction conflicts are logged by runDbTransaction as
      // db_transient_error_retry, with operation/company/attempt context. Avoid
      // duplicating them here as raw Prisma error events and causing false alarms.
      return;
    }

    logJson('error', 'prisma_error', {
      target: event.target,
      message: event.message,
    });
  });
}

if (process.env.NODE_ENV !== 'production') {
  global.__studiotimePrisma = prisma;
  global.__studiotimePgPool = pgPool;
}
