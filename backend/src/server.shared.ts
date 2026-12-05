import express, { Request } from 'express';
import { env } from './config/env';

// Required when running behind a reverse proxy (nginx/ingress), otherwise
// express-rate-limit will warn/error when X-Forwarded-For is present.
// Default: trust the first proxy hop in production.
export const trustProxyEnv = process.env.TRUST_PROXY;
export const jsonParser = express.json({ limit: '1mb' });
export const jsonParserWithRawBody = express.json({
  limit: '1mb',
  verify: (req, _res, buf) => {
    // NOTE: This runs before JSON parsing, so it preserves the original bytes.
    (req as any).rawBody = Buffer.from(buf);
  },
});
export const corsDeniedOrigins = new Set<string>();
export const corsAllowLocalhost = String(process.env.CORS_ALLOW_LOCALHOST || '').trim() === '1';
export function metricsAllowed(req: Request) {
  const token = String(process.env.METRICS_TOKEN || '').trim();
  if (!token) return env.nodeEnv !== 'production';
  const authorization = String(req.headers.authorization || '').trim();
  return authorization === `Bearer ${token}`;
}
