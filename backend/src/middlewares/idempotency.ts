import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../infra/prisma';
import { appLogger } from '../infra/logger';

type IdempotencyCompanyResolver = (req: Request) => string | null | undefined;

function isMissingIdempotencyTable(err: unknown) {
  const code = String((err as any)?.code || '');
  const metaCode = String((err as any)?.meta?.code || '');
  const message = String((err as any)?.message || '');
  return code === 'P2021' || metaCode === '42P01' || /idempotency_keys/i.test(message);
}

function stableHash(input: unknown) {
  return crypto.createHash('sha256').update(JSON.stringify(input ?? null)).digest('hex');
}

export function idempotencyMiddleware(scope: string, resolveCompanyId?: IdempotencyCompanyResolver) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = String(req.header('Idempotency-Key') || req.header('X-Idempotency-Key') || '').trim();
    if (!key) return next();

    const companyId = String(resolveCompanyId?.(req) || (req as any)?.user?.companyId || (req as any)?.user?.company_id || (req.params as any)?.companyId || '').trim();
    if (!companyId) return res.status(400).json({ success: false, message: 'companyId obrigatório para idempotência.' });

    const requestHash = stableHash({ method: req.method, path: req.originalUrl.split('?')[0], body: req.body ?? null });

    try {
      const inserted = await prisma.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_keys (company_id, scope, key, request_hash, status, locked_until)
        VALUES (${companyId}, ${scope}, ${key}, ${requestHash}, 'processing', now() + interval '5 minutes')
        ON CONFLICT (company_id, scope, key) DO NOTHING
        RETURNING id
      `;

      if (!inserted.length) {
        const existing = await prisma.$queryRaw<Array<{ request_hash: string; status: string; response_status: number | null; response_body: any }>>`
          SELECT request_hash, status, response_status, response_body
            FROM idempotency_keys
           WHERE company_id = ${companyId}
             AND scope = ${scope}
             AND key = ${key}
           LIMIT 1
        `;
        const row = existing[0];
        if (!row) return res.status(409).json({ success: false, message: 'Idempotency-Key em estado inconsistente.' });
        if (row.request_hash !== requestHash) {
          return res.status(409).json({ success: false, message: 'Idempotency-Key reutilizada com payload diferente.' });
        }
        if (row.status === 'completed' && row.response_status && row.response_body != null) {
          return res.status(row.response_status).json(row.response_body);
        }
        return res.status(409).json({ success: false, message: 'Operação idempotente ainda em processamento.' });
      }

      const originalJson = res.json.bind(res);
      res.json = ((body: any) => {
        void prisma.$executeRaw`
          UPDATE idempotency_keys
             SET status = 'completed',
                 response_status = ${res.statusCode},
                 response_body = ${JSON.stringify(body ?? null)}::jsonb,
                 locked_until = NULL,
                 updated_at = now()
           WHERE company_id = ${companyId}
             AND scope = ${scope}
             AND key = ${key}
        `.catch((err) => appLogger.warn('[idempotency] failed to persist response', { companyId, scope, err: err instanceof Error ? err.message : String(err) }));
        return originalJson(body);
      }) as Response['json'];

      res.on('close', () => {
        if (!res.writableEnded) {
          void prisma.$executeRaw`
            UPDATE idempotency_keys
               SET status = 'failed',
                   locked_until = NULL,
                   updated_at = now()
             WHERE company_id = ${companyId}
               AND scope = ${scope}
               AND key = ${key}
          `.catch(() => undefined);
        }
      });

      return next();
    } catch (err) {
      if (isMissingIdempotencyTable(err)) return next();
      return next(err);
    }
  };
}
