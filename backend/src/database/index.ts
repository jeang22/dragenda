import { Pool } from 'pg';
import { env } from '../config/env';

let pool: Pool | null = null;

export function getDbPool() {
  if (!pool) {
    throw new Error('Database not initialized');
  }
  return pool;
}

/**
 * Abre o pool de conexões (SQL cru) e valida o acesso ao banco.
 * O schema é gerenciado exclusivamente pelo Prisma (`npm run db:deploy`).
 */
export async function initDb() {
  if (pool) return pool;

  pool = new Pool({
    connectionString: env.databaseUrl,
    options: '-c timezone=UTC', // mesmo fuso da conexão do Prisma (infra/prisma.ts)
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const client = await pool.connect();
  client.release();
  return pool;
}
