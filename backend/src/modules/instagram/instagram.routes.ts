import { Router } from 'express';
import { appLogger } from '../../infra/logger';
import { handleInstagramEvent, parseInstagramEvents, verifyInstagramSignature } from './instagram.webhook';
import { completeInstagramConnect, OAUTH_NONCE_COOKIE } from './instagram.connect';

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of String(header || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

/** Rotas públicas do Instagram (webhook da Meta e callback do OAuth). */
const router = Router();

router.get('/webhook', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const expected = String(process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN || '').trim();
  if (mode === 'subscribe' && expected && token === expected) return res.status(200).send(String(req.query['hub.challenge'] || ''));
  return res.sendStatus(403);
});

router.post('/webhook', (req, res) => {
  const secret = String(process.env.INSTAGRAM_APP_SECRET || '').trim();
  const raw: Buffer | undefined = (req as any).rawBody;
  if (!raw || !verifyInstagramSignature(raw, req.header('x-hub-signature-256'), secret)) return res.sendStatus(401);

  // A Meta reenvia se a resposta demorar: confirma já e processa em seguida, em ordem.
  res.sendStatus(200);
  const events = parseInstagramEvents(req.body);
  void (async () => {
    for (const ev of events) {
      try {
        await handleInstagramEvent(ev);
      } catch (err) {
        appLogger.error('[instagram] falha ao processar mensagem', { mid: ev.mid, err: err instanceof Error ? err.message : String(err) });
      }
    }
  })();
});

router.get('/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  let target = '/painel/configuracoes';
  let result = 'erro';
  if (code && state) {
    try {
      const r = await completeInstagramConnect(code, state, readCookie(req.header('cookie'), OAUTH_NONCE_COOKIE));
      if (r.returnTo) target = r.returnTo;
      result = 'ok';
    } catch (err) {
      appLogger.warn('[instagram] falha ao conectar conta', { err: err instanceof Error ? err.message : String(err) });
    }
  }
  res.clearCookie(OAUTH_NONCE_COOKIE, { path: '/api/instagram' });
  const sep = target.includes('?') ? '&' : '?';
  res.redirect(`${target}${sep}instagram=${result}`);
});

export default router;
