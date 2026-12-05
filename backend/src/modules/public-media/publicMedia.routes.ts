import { Router, Request, Response } from 'express';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { destroyR2Body, getObject, headObject } from '../../utils/r2Client';
import { appLogger } from '../../infra/logger';

const publicMediaRouter = Router();

function logPublicMedia(type: string, payload: Record<string, unknown>) {
  try {
    appLogger.log(JSON.stringify({ type, scope: 'public_media', timestamp: new Date().toISOString(), ...payload }));
  } catch {
    // ignore logging failures
  }
}

function setCorsHeaders(res: Response) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range,Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Type,Content-Length,Content-Range,Accept-Ranges,Cache-Control');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

async function servePublicMedia(req: Request, res: Response, headOnly = false) {
  const companyIdRaw = String(req.params.companyId || '').trim();
  const companyId = companyIdRaw.toLowerCase();
  const tail = String((req.params as any)[0] || '').replace(/^\/+/, '');

  setCorsHeaders(res);

  if (!companyId || !tail) {
    return res.status(400).json({ message: 'Parametros invalidos.' });
  }

  const decodedTail = (() => {
    try {
      return decodeURIComponent(tail);
    } catch {
      return tail;
    }
  })();
  const key = decodedTail.toLowerCase().startsWith(`${companyId}/`) ? decodedTail : `${companyId}/${decodedTail}`;

  if (!key.toLowerCase().startsWith(`${companyId}/`)) {
    return res.status(403).json({ message: 'Acesso negado.' });
  }

  try {
    const r2Config = await getCompanyR2Account(companyId);
    const rangeHeader = req.headers.range ? String(req.headers.range) : undefined;
    logPublicMedia('MEDIA_LOAD_START', { companyId, key, method: req.method, range: rangeHeader || null });

    let obj: any;
    const tailWithoutCompany = decodedTail.toLowerCase().startsWith(`${companyId}/`)
      ? decodedTail.slice(companyId.length + 1)
      : decodedTail;
    const candidates = Array.from(new Set([
      key,
      `${companyId}/${tailWithoutCompany}`,
      decodedTail,
    ].map((candidate) => String(candidate || '').replace(/^\/+/, '').trim()).filter(Boolean)));

    for (const candidate of candidates) {
      try {
        obj = headOnly
          ? await headObject({ key: candidate, r2Config, range: rangeHeader })
          : await getObject({ key: candidate, r2Config, range: rangeHeader });
        if (candidate !== key) {
          logPublicMedia('MEDIA_KEY_FALLBACK_USED', { companyId, requestedKey: key, resolvedKey: candidate });
        }
        break;
      } catch (error: any) {
        const msg = String(error?.message || error || '');
        const missing = msg.toLowerCase().includes('nosuchkey') || msg.toLowerCase().includes('not found');
        if (!missing || candidate === candidates[candidates.length - 1]) throw error;
      }
    }
    const contentType = String((obj as any)?.ContentType || 'application/octet-stream');
    const cacheControl = String((obj as any)?.CacheControl || 'public, max-age=31536000, immutable');
    const contentLength = (obj as any)?.ContentLength;
    const contentRange = (obj as any)?.ContentRange;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', cacheControl);
    res.setHeader('Accept-Ranges', 'bytes');

    if (rangeHeader && contentRange) {
      res.status(206);
      res.setHeader('Content-Range', String(contentRange));
      if (contentLength !== undefined && contentLength !== null) {
        res.setHeader('Content-Length', String(contentLength));
      }
      logPublicMedia('MEDIA_PARTIAL_CONTENT', { companyId, key, contentType, contentRange: String(contentRange) });
    } else if (contentLength !== undefined && contentLength !== null) {
      res.setHeader('Content-Length', String(contentLength));
    }

    if (headOnly) return res.end();

    const body: any = (obj as any)?.Body;
    if (!body) {
      logPublicMedia('MEDIA_ERROR', { companyId, key, status: 404, reason: 'empty_body' });
      return res.status(404).end();
    }

    if (Buffer.isBuffer(body)) return res.send(body);
    if (typeof body === 'string') return res.send(body);
    if (typeof body.pipe === 'function') {
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        destroyR2Body(body);
      };

      body.once?.('end', cleanup);
      body.once?.('error', cleanup);
      res.once('close', cleanup);
      res.once('finish', cleanup);
      body.pipe(res);
      return;
    }

    return res.send(body);
  } catch (error: any) {
    const msg = String(error?.message || 'Erro ao buscar arquivo.');
    const status = msg.toLowerCase().includes('nosuchkey') || msg.toLowerCase().includes('not found') ? 404 : 500;
    logPublicMedia('MEDIA_ERROR', { companyId, key, status, error: msg });
    return res.status(status).json({ message: 'Arquivo nao encontrado', detail: msg });
  }
}

publicMediaRouter.options('/:companyId/*', (_req: Request, res: Response) => {
  setCorsHeaders(res);
  return res.status(204).end();
});

publicMediaRouter.head('/:companyId/*', (req: Request, res: Response) => servePublicMedia(req, res, true));

// GET /api/public/media/:companyId/*
// Serve arquivos do R2 via backend para manter headers estaveis para video HTML5.
publicMediaRouter.get('/:companyId/*', (req: Request, res: Response) => servePublicMedia(req, res, false));

export default publicMediaRouter;
