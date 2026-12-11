import type { Router } from 'express';
import multer from 'multer';
import { publicAgendaWriteLimiter } from './publicAgenda.http';
import { ensureAgendaCompany } from './publicAgenda.catalog';
import { createSiteQuoteRequest, MAX_SITE_QUOTE_IMAGES, parseSiteQuoteInput, SiteQuoteError } from '../agenda-quotes/agendaQuotes.site';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: MAX_SITE_QUOTE_IMAGES, fileSize: 8 * 1024 * 1024, fields: 20 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

export function registerQuoteRoutes(router: Router) {
// POST /api/public/agenda/:companyId/quote-requests (multipart: campos + images[])
router.post('/agenda/:companyId/quote-requests', publicAgendaWriteLimiter, (req, res, next) => {
  upload.array('images', MAX_SITE_QUOTE_IMAGES)(req, res, async (err: unknown) => {
    try {
      if (err) return res.status(400).json({ success: false, message: 'Envie até 5 imagens (JPG, PNG ou WebP) de até 8 MB.' });
      const companyId = String(req.params.companyId || '').trim();
      await ensureAgendaCompany(companyId);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const result = await createSiteQuoteRequest({
        companyId,
        input: parseSiteQuoteInput(req.body),
        images: files.map((f) => ({ buffer: f.buffer, mime: f.mimetype })),
      });
      res.status(201).json({ success: true, ...result });
    } catch (e) {
      if (e instanceof SiteQuoteError) return res.status(e.status).json({ success: false, message: e.message });
      next(e);
    }
  });
});
}
