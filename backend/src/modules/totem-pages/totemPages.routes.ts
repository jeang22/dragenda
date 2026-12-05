import { Router } from 'express';
import multer from 'multer';
import { authenticateToken, type AuthenticatedRequest } from '../../middlewares/auth';
import { totemPagesController } from './totemPages.controller';
import { totemPageService } from './totemPages.service';
import { uploadBuffer } from '../../utils/r2Client';
import { getCompanyR2Account } from '../../services/r2Router.service';
import { createManagedRateLimit } from '../../infra/rateLimit';

const router = Router();

const MAX_FILE_MB = 120;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
const ALLOWED_EXTENSIONS_BY_MIME: Record<string, Set<string>> = {
	'image/jpeg': new Set(['jpg', 'jpeg']),
	'image/png': new Set(['png']),
	'image/webp': new Set(['webp']),
	'image/gif': new Set(['gif']),
	'video/mp4': new Set(['mp4']),
	'video/webm': new Set(['webm']),
};
const DANGEROUS_FILENAME_PARTS = new Set(['bat', 'cmd', 'com', 'exe', 'hta', 'htm', 'html', 'js', 'mjs', 'php', 'ps1', 'sh', 'svg', 'vbs']);

function getExtension(name: string) {
	const ext = String(name || '').split('.').pop() || '';
	return ext.trim().toLowerCase();
}

function getFilenameParts(name: string) {
	return String(name || '')
		.toLowerCase()
		.split(/[\\/]/)
		.pop()
		?.split('.')
		.map((part) => part.trim())
		.filter(Boolean) || [];
}

function hasExpectedMagicBytes(buffer: Buffer | undefined, mimeType: string) {
	if (!buffer || buffer.length < 4) return false;
	const ascii = buffer.subarray(0, Math.min(buffer.length, 16)).toString('ascii');
	if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
	if (mimeType === 'image/png') {
		return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
	}
	if (mimeType === 'image/webp') return ascii.startsWith('RIFF') && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
	if (mimeType === 'image/gif') return ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a');
	if (mimeType === 'video/mp4') return buffer.subarray(4, 12).toString('ascii').includes('ftyp');
	if (mimeType === 'video/webm') return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
	return false;
}

function validateUploadFile(file: Express.Multer.File) {
	const mimeType = String(file.mimetype || '').toLowerCase();
	const ext = getExtension(file.originalname);
	const allowedExtensions = ALLOWED_EXTENSIONS_BY_MIME[mimeType];
	if (!allowedExtensions || !allowedExtensions.has(ext)) {
		return { ok: false as const, message: 'Extensao do arquivo incompativel com o tipo informado.' };
	}
	const parts = getFilenameParts(file.originalname);
	if (parts.slice(0, -1).some((part) => DANGEROUS_FILENAME_PARTS.has(part))) {
		return { ok: false as const, message: 'Nome de arquivo com extensao intermediaria nao permitida.' };
	}
	if (!hasExpectedMagicBytes(file.buffer, mimeType)) {
		return { ok: false as const, message: 'Conteudo do arquivo incompativel com o tipo informado.' };
	}
	return { ok: true as const };
}

function buildSafeUploadFilename(originalName: string, fallbackExt = 'bin') {
	const raw = String(originalName || '').trim();
	const extRaw = getExtension(raw) || String(fallbackExt || 'bin').replace(/^\./, '').toLowerCase();
	const ext = extRaw.replace(/[^a-z0-9]/g, '').slice(0, 12) || 'bin';
	const baseRaw = raw.replace(/\.[^.]*$/, '') || 'arquivo';
	const base = baseRaw
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 90) || 'arquivo';
	return `${base}.${ext}`;
}

const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: MAX_FILE_BYTES },
	fileFilter: (_req, file, cb) => {
		if (!ALLOWED_MIME.includes(file.mimetype)) {
			return cb(new Error('Tipo de arquivo não permitido. Use JPEG, PNG, WEBP, GIF, MP4 ou WEBM.'));
		}
		cb(null, true);
	},
});
const uploadRateLimiter = createManagedRateLimit({
	scope: 'public_upload:totem_pages',
	windowMs: 15 * 60 * 1000,
	max: 60,
	message: { success: false, message: 'Muitos uploads em pouco tempo. Aguarde e tente novamente.' },
});

const handleMulterSingle = (field: string) => (req: any, res: any, next: any) => {
	uploadRateLimiter(req, res, (rateLimitErr: any) => {
		if (rateLimitErr) return next(rateLimitErr);
		upload.single(field)(req, res, (err: any) => {
		if (err) {
			const message = err.message === 'File too large' ? `Tamanho máximo ${MAX_FILE_MB}MB.` : err.message;
			return res.status(400).json({ success: false, message });
		}
			if (req.file) {
				const validation = validateUploadFile(req.file);
				if (!validation.ok) return res.status(400).json({ success: false, message: validation.message });
			}
			return next();
		});
	});
};

/**
 * Rotas de Páginas do Totem (protegidas)
 * 
 * Prefixo: /api/totems/:totemId/pages
 */

// Listar páginas de um totem
router.get('/totems/:totemId/pages', authenticateToken, totemPagesController.listPages.bind(totemPagesController));

// Estatísticas das páginas
router.get('/totems/:totemId/pages/stats', authenticateToken, totemPagesController.getStats.bind(totemPagesController));

// Reordenar páginas
router.put('/totems/:totemId/pages/reorder', authenticateToken, totemPagesController.reorderPages.bind(totemPagesController));

// Alias de compatibilidade: POST /api/totems/:totemId/pages/reorder
// Aceita body no formato { pageIds: string[] } (ordem do array) ou { pageOrders: Array<{id, order}> }
router.post('/totems/:totemId/pages/reorder', authenticateToken, async (req: AuthenticatedRequest, res, next) => {
	try {
		const { totemId } = req.params;
		const body = (req.body ?? {}) as any;

		let pageOrders = body.pageOrders;
		if (!Array.isArray(pageOrders) && Array.isArray(body.pageIds)) {
			pageOrders = body.pageIds.map((id: any, idx: number) => ({ id: String(id), order: idx }));
		}

		if (!Array.isArray(pageOrders)) {
			return res.status(400).json({ success: false, message: 'Envie pageIds (array) ou pageOrders (array).' });
		}

		const pages = await totemPageService.reorderPages(String(totemId), pageOrders);
		return res.json({ success: true, data: pages, message: 'Páginas reordenadas com sucesso' });
	} catch (err) {
		next(err);
	}
});

// Criar nova página
router.post('/totems/:totemId/pages', authenticateToken, totemPagesController.createPage.bind(totemPagesController));

// Buscar página específica
router.get('/totem-pages/:pageId', authenticateToken, totemPagesController.getPage.bind(totemPagesController));

// Atualizar página
router.put('/totem-pages/:pageId', authenticateToken, totemPagesController.updatePage.bind(totemPagesController));

// Alias de compatibilidade: PATCH /api/totem-pages/:pageId (partial update)
router.patch('/totem-pages/:pageId', authenticateToken, totemPagesController.updatePage.bind(totemPagesController));

// Ativar/desativar página
router.patch('/totem-pages/:pageId/toggle', authenticateToken, totemPagesController.toggleActive.bind(totemPagesController));

// Duplicar página
router.post('/totem-pages/:pageId/duplicate', authenticateToken, totemPagesController.duplicatePage.bind(totemPagesController));

// Excluir página
router.delete('/totem-pages/:pageId', authenticateToken, totemPagesController.deletePage.bind(totemPagesController));

// Alias de compatibilidade: POST /api/totem-pages (body inclui totemId)
router.post('/totem-pages', authenticateToken, async (req: AuthenticatedRequest, res, next) => {
	try {
		const { totemId, type, name, icon, order, active, config } = (req.body ?? {}) as any;
		if (!totemId || !type || !name || !config) {
			return res.status(400).json({ success: false, message: 'Campos obrigatórios: totemId, type, name, config' });
		}
		const page = await totemPageService.createPage({
			totemId: String(totemId),
			type,
			name,
			icon: icon === undefined ? '📄' : (() => {
				const v = String(icon ?? '').trim();
				return v ? v : null;
			})(),
			order: Number(order) || 0,
			active: active ?? false,
			config,
		});
		return res.status(201).json({ success: true, data: page, message: 'Página criada com sucesso' });
	} catch (err) {
		next(err);
	}
});

// Upload de asset de página (logo/background/etc)
// POST /api/totem-pages/:pageId/upload  (multipart/form-data: file, type)
router.post('/totem-pages/:pageId/upload', authenticateToken, handleMulterSingle('file'), async (req: AuthenticatedRequest, res, next) => {
	try {
		const companyId = String(req.user?.companyId || '').trim();
		if (!companyId) return res.status(401).json({ success: false, message: 'Empresa não identificada' });

		const { pageId } = req.params;
		const file = (req as any).file as Express.Multer.File | undefined;
		if (!file) return res.status(400).json({ success: false, message: 'Nenhum arquivo foi enviado.' });

		// Confere se a página pertence à empresa autenticada
		const page = await totemPageService.getPageById(String(pageId));
		const pageCompanyId = (page as any)?.totem?.companyId ?? (page as any)?.totem?.company?.id;
		if (!page || !pageCompanyId) return res.status(404).json({ success: false, message: 'Página não encontrada' });
		if (String(pageCompanyId) !== companyId) return res.status(403).json({ success: false, message: 'Acesso negado' });

		const rawType = String((req.body as any)?.type ?? 'asset').trim().toLowerCase();
		const safeType = ['logo', 'background', 'background-image', 'background-video', 'asset', 'media'].includes(rawType) ? rawType : 'asset';

		const r2Config = await getCompanyR2Account(companyId);
		const timestamp = Date.now();
		const randomNum = Math.floor(Math.random() * 1000000000);
		const filename = `${timestamp}-${randomNum}-${buildSafeUploadFilename(file.originalname)}`;

		const { key, url } = await uploadBuffer({
			buffer: file.buffer,
			contentType: file.mimetype,
			companyId,
			folder: `totem-pages/${String(pageId)}/${safeType}`,
			filename,
			r2Config,
		});

		const safeCompany = companyId.trim().toLowerCase();
		const keyTail = key.toLowerCase().startsWith(`${safeCompany}/`) ? key.slice(safeCompany.length + 1) : key;
		const proxyUrl = `/api/public/media/${encodeURIComponent(safeCompany)}/${keyTail
			.split('/')
			.filter(Boolean)
			.map((seg) => encodeURIComponent(seg))
			.join('/')}`;

		return res.json({
			success: true,
			url: proxyUrl,
			directUrl: url,
			key,
			originalName: file.originalname,
			size: file.size,
			type: safeType,
		});
	} catch (err) {
		next(err);
	}
});

export const publicTotemPagesRouter = Router();

// Rota pública usada pelos totens físicos (sem autenticação)
// Formato: /totems/:companyId/:slug/pages
publicTotemPagesRouter.get('/totems/:companyId/:slug/pages', totemPagesController.listActivePagesBySlug.bind(totemPagesController));

// Rota pública por empresa (sem slug) para links como /senha/:companyId
publicTotemPagesRouter.get('/totems/:companyId/pages', totemPagesController.listActivePagesByCompany.bind(totemPagesController));

// Rota pública NÃO ambígua por empresa (recomendado para /senha/:companyId)
// Evita conflito com /api/public/totems/:slug/pages (secure) do publicTotemAuthRouter.
publicTotemPagesRouter.get('/company/:companyId/totem/pages', totemPagesController.listActivePagesByCompany.bind(totemPagesController));

export default router;
