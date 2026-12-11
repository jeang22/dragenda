import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import apiRoutes from './routes';
import publicRoutes from './routes/public.routes';
import { PUBLIC_SITE_PATHS, publicSiteHtmlHandler } from './modules/public-site/publicSite.routes';
import instagramPublicRoutes from './modules/instagram/instagram.routes';
import { env } from './config/env';
import { initDb } from './database';
import { initScheduledTasks } from './services/scheduler.service';
import { startWhatsAppAutoReconnect } from './modules/whatsapp/whatsappAutoReconnect.service';
import { renderPrometheusMetrics, withRequestObservability } from './infra/observability';
import { getEventLoopLag, startEventLoopWatch } from './infra/eventLoopWatch';
import { ZodError } from 'zod';
import { appLogger } from './infra/logger';
import { corsAllowlist, isOriginAllowed, isPrivateDevOrigin, normalizeOrigin } from './server.isOriginAllowed';
import { disableSchedulers } from './server.disableSchedulers';
import { defaultAllowlist, devAllowlist, isLocalBackend } from './server.isLocalBackend';
import { corsAllowLocalhost, corsDeniedOrigins, jsonParser, jsonParserWithRawBody, metricsAllowed, trustProxyEnv } from './server.shared';

const app = express();

app.disable('x-powered-by');

// HTML do site público com a cor do estúdio. Antes dos cabeçalhos de segurança da API:
// o CSP "default-src 'none'" de lá bloquearia JS e CSS da página.
app.get(PUBLIC_SITE_PATHS, publicSiteHtmlHandler);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'"
  );
  if (env.nodeEnv === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Postgres BIGINT (int8) may arrive as JS BigInt via drivers/raw queries.
// Express' res.json uses JSON.stringify which cannot serialize BigInt.
// This replacer prevents 500s by converting BigInt to string.
app.set('json replacer', (_key: string, value: any) => (typeof value === 'bigint' ? value.toString() : value));

// Prevent the whole backend from crashing on transient async errors (ex: Baileys timeouts).
// In production you may prefer exiting to let a supervisor restart the process.
process.on('unhandledRejection', (reason) => {
  appLogger.error('[process] unhandledRejection', reason);
});

process.on('uncaughtException', (err) => {
  appLogger.error('[process] uncaughtException', err);
  const shouldExit = String(process.env.EXIT_ON_UNCAUGHT_EXCEPTION || '').trim() === '1';
  if (shouldExit) {
    // Best practice: crash and let a supervisor restart.
    process.exit(1);
  }
});
if (typeof trustProxyEnv === 'string' && trustProxyEnv.trim().length > 0) {
  const raw = trustProxyEnv.trim();
  if (raw === 'true') app.set('trust proxy', true);
  else if (raw === 'false') app.set('trust proxy', false);
  else if (/^\d+$/.test(raw)) app.set('trust proxy', Number(raw));
  else app.set('trust proxy', raw);
} else if (env.nodeEnv === 'production') {
  app.set('trust proxy', 1);
}

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow non-browser / same-origin requests
      if (!origin) return cb(null, true);

      // Convenience for local dev: allow Vite dev/preview servers opened via LAN IP
      // (ex: http://192.168.x.x:4173) when explicitly enabled.
      if (isLocalBackend && corsAllowLocalhost && isPrivateDevOrigin(origin)) {
        return cb(null, true);
      }

      // When running the backend locally, always allow common dev frontends
      // even if CORS_ALLOW_ORIGINS is set (so local testing doesn't break).
      const allowlist =
        env.nodeEnv === 'production' && !isLocalBackend && !corsAllowLocalhost
          ? corsAllowlist.length
            ? corsAllowlist
            : defaultAllowlist
          : Array.from(new Set([...corsAllowlist, ...defaultAllowlist, ...devAllowlist]));

      const allowed = isOriginAllowed(allowlist, origin);
      if (!allowed) {
        const normalized = normalizeOrigin(origin);
        if (normalized && !corsDeniedOrigins.has(normalized)) {
          corsDeniedOrigins.add(normalized);
          appLogger.warn(
            `[cors] blocked origin=${normalized} (set CORS_ALLOW_ORIGINS or VITE_PUBLIC_BASE_URL on backend)`
          );
        }
      }

      return cb(null, allowed);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Auth-Transport',
      'X-Device-Id',
      'X-Company-Id',
      'Cache-Control',
      'X-Totem-Config-Version',
      'X-Totem-Media-Version',
      'X-Totem-Queue-Version',
      'X-Totem-Bootstrap-Version',
    ],
    credentials: true,
  })
);

app.use(withRequestObservability);

app.use((req, res, next) => {
  if (req.originalUrl.startsWith('/api/mp/') || req.originalUrl.startsWith('/api/instagram/webhook')) {
    return jsonParserWithRawBody(req, res, next);
  }
  return jsonParser(req, res, next);
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), eventLoopLagMs: getEventLoopLag() });
});

// Alias for clients that only proxy /api -> backend (e.g. Vite proxy / Nginx)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), eventLoopLagMs: getEventLoopLag() });
});

app.get('/metrics', (req, res) => {
  if (!metricsAllowed(req)) return res.status(401).send('unauthorized\n');
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  return res.send(renderPrometheusMetrics());
});

app.get('/api/metrics', (req, res) => {
  if (!metricsAllowed(req)) return res.status(401).send('unauthorized\n');
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  return res.send(renderPrometheusMetrics());
});

// Rotas públicas (acessadas pelos totens físicos, sem autenticação)
app.use('/api/public', publicRoutes);

// Instagram: webhook da Meta e callback do OAuth (públicos, validados por assinatura/state).
app.use('/api/instagram', instagramPublicRoutes);

app.use('/api', apiRoutes);

app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  const isZod = err instanceof ZodError || String((err as any)?.name || '') === 'ZodError';
  const status = isZod ? 400 : Number((err as any)?.statusCode ?? (err as any)?.status ?? 500);
  const safeStatus = Number.isFinite(status) && status >= 400 && status <= 599 ? status : 500;

  const origin = String(req.headers.origin || '').trim();
  const companyHeader = String(req.headers['x-company-id'] || '').trim();
  const ua = String(req.headers['user-agent'] || '').trim();
  const reqInfo = `${req.method} ${req.originalUrl}`;
  const meta = [
    origin ? `origin=${origin}` : null,
    companyHeader ? `company=${companyHeader}` : null,
    ua ? `ua=${ua.slice(0, 90)}` : null,
  ]
    .filter(Boolean)
    .join(' ');

  if (safeStatus >= 500) {
    appLogger.error('[server] Unhandled error', err);
  } else {
    appLogger.warn(`[server] Request error (${safeStatus}) ${reqInfo}${meta ? ` ${meta}` : ''}`, err?.message);
  }

  // If the response has already started (e.g., streaming a PDF), do not attempt
  // to set headers/body again.
  if (res.headersSent) return next(err);

  if (safeStatus >= 500) {
    return res.status(safeStatus).json({
      message: 'Erro interno do servidor',
      ...(env.nodeEnv === 'production' ? {} : { detail: err.message }),
    });
  }

  if (isZod) {
    const issues = Array.isArray((err as any)?.issues) ? (err as any).issues : [];
    return res.status(400).json({
      message: 'Payload inválido',
      status: 400,
      issues,
    });
  }

  return res.status(safeStatus).json({ message: err.message || 'Erro', status: safeStatus });
});

async function bootstrap() {
  try {
    startEventLoopWatch();
    await initDb();
    if (disableSchedulers) {
      appLogger.warn('[server] DISABLE_SCHEDULERS=true: schedulers and WhatsApp auto-reconnect are disabled.');
    } else {
      initScheduledTasks(); // Inicia tarefas agendadas
    }

    app.listen(env.port, env.host, () => {
      appLogger.log(`🚀 Studio Time backend rodando em http://${env.host}:${env.port}`);
    });

    // WhatsApp: reconecta sessões de WhatsApp com auth state salvo quando já existe auth state salvo.
    if (!disableSchedulers) {
      startWhatsAppAutoReconnect().catch((e) => {
        appLogger.warn('[server] whatsapp auto-reconnect failed to start', e instanceof Error ? e.message : String(e));
      });
    }
  } catch (error) {
    appLogger.error('[server] Falha ao iniciar aplicação', error);
    process.exit(1);
  }
}

bootstrap();

export default app;
