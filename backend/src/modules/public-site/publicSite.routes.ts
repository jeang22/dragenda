import { promises as fs } from 'fs';
import type { Request, Response } from 'express';
import { loadPublicUiPayload } from '../public-agenda/publicAgenda.uiPayload';
import { injectPublicSite } from './publicSite.html';

/** Mesmas rotas do site público em frontend/src/router.tsx. */
export const PUBLIC_SITE_PATHS = ['/agenda/:companyId', '/agendar/:companyId', '/barber/:companyId', '/barbearia/:companyId', '/studio/:companyId'];

const indexPath = () => process.env.PUBLIC_SITE_INDEX_HTML || '/var/www/dragenda/index.html';

let cached: { path: string; mtimeMs: number; html: string } | null = null;

async function readTemplate(): Promise<string> {
  const path = indexPath();
  const { mtimeMs } = await fs.stat(path);
  if (cached && cached.path === path && cached.mtimeMs === mtimeMs) return cached.html;
  const html = await fs.readFile(path, 'utf8');
  cached = { path, mtimeMs, html };
  return html;
}

export async function publicSiteHtmlHandler(req: Request, res: Response) {
  let template: string;
  try {
    template = await readTemplate();
  } catch {
    // Sem o index.html do build: o nginx cai no arquivo estático (error_page).
    return res.status(503).end();
  }

  let payload = null;
  try {
    payload = (await loadPublicUiPayload(String(req.params.companyId || '').trim())).body;
  } catch {
    // Estúdio inválido ou banco fora: entrega o HTML puro e o app mostra o erro como antes.
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.send(injectPublicSite(template, payload));
}
