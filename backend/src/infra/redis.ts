import { createClient, type RedisClientType } from 'redis';
import { incrementMetric, logJson } from './observability';

let clientPromise: Promise<RedisClientType | null> | null = null;

function getRedisUrl(): string {
  return String(process.env.REDIS_URL || '').trim();
}

async function connectClient(url: string): Promise<RedisClientType> {
  const client: RedisClientType = createClient({
    url,
    socket: {
      connectTimeout: Number(process.env.REDIS_CONNECT_TIMEOUT_MS || 800),
      reconnectStrategy: (retries: number) => Math.min(2000, 50 * retries),
    },
  });

  client.on('error', (err: unknown) => {
    // Nunca derruba o processo por Redis.
    incrementMetric('redis_pubsub_errors', { operation: 'client_error' });
    logJson('warn', 'redis_error', {
      metric: 'redis_pubsub_errors',
      operation: 'client_error',
      error: String((err as any)?.message || err),
    });
  });

  await client.connect();
  return client;
}

export async function getRedisClient(): Promise<RedisClientType | null> {
  const url = getRedisUrl();
  if (!url) return null;

  if (!clientPromise) {
    clientPromise = connectClient(url).catch((err) => {
      incrementMetric('redis_pubsub_errors', { operation: 'connect' });
      logJson('warn', 'redis_connect_failed', {
        metric: 'redis_pubsub_errors',
        operation: 'connect',
        error: String((err as any)?.message || err),
      });
      clientPromise = null;
      return null;
    });
  }

  return await clientPromise;
}
