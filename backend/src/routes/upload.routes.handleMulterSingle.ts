import multer from 'multer';
import { createManagedRateLimit } from '../infra/rateLimit';
import { Request, Response, NextFunction } from 'express';

export const MAX_FILE_MB = 120;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
export const MAX_CONCURRENT_UPLOADS = Math.max(1, Math.min(8, Number(process.env.UPLOAD_MAX_CONCURRENT || 4)));
export let activeUploads = 0;
export const ALLOWED_MIME = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/wav',
  'audio/ogg',
  'video/mp4',
  'video/webm'
];
export const ALLOWED_EXTENSIONS_BY_MIME: Record<string, Set<string>> = {
  'application/pdf': new Set(['pdf']),
  'image/jpeg': new Set(['jpg', 'jpeg']),
  'image/png': new Set(['png']),
  'image/webp': new Set(['webp']),
  'image/gif': new Set(['gif']),
  'audio/mpeg': new Set(['mp3', 'mpeg']),
  'audio/mp3': new Set(['mp3']),
  'audio/aac': new Set(['aac']),
  'audio/x-aac': new Set(['aac']),
  'audio/wav': new Set(['wav']),
  'audio/ogg': new Set(['ogg']),
  'video/mp4': new Set(['mp4']),
  'video/webm': new Set(['webm']),
};
export const DANGEROUS_FILENAME_PARTS = new Set([
  'bat',
  'cmd',
  'com',
  'exe',
  'hta',
  'htm',
  'html',
  'js',
  'mjs',
  'php',
  'ps1',
  'sh',
  'svg',
  'vbs',
]);
export const storage = multer.memoryStorage();
export const uploadRateLimiter = createManagedRateLimit({
  scope: 'public_upload',
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { success: false, message: 'Muitos uploads em pouco tempo. Aguarde e tente novamente.' },
});
export const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new Error('Tipo de arquivo não permitido. Use PDF, JPEG, PNG, WEBP, GIF, MP4 ou WEBM.'));
    }
    cb(null, true);
  }
});
export const handleMulterSingle = (field: string) => (req: Request, res: Response, next: NextFunction) => {
  uploadRateLimiter(req, res, (rateLimitErr: any) => {
    if (rateLimitErr) return next(rateLimitErr);
    if (activeUploads >= MAX_CONCURRENT_UPLOADS) {
      return res.status(429).json({ success: false, message: 'Muitos uploads em andamento. Aguarde e tente novamente.' });
    }
    activeUploads += 1;
    let released = false;
    const releaseUploadSlot = () => {
      if (released) return;
      released = true;
      activeUploads = Math.max(0, activeUploads - 1);
    };
    res.once('finish', releaseUploadSlot);
    res.once('close', releaseUploadSlot);
    upload.single(field)(req, res, (err: any) => {
    if (err) {
      const message = err.message === 'File too large'
        ? `Tamanho máximo ${MAX_FILE_MB}MB.`
        : err.message;
      return res.status(400).json({ success: false, message });
    }
    if (req.file) {
      const validation = validateGeneralUploadFile(req.file);
      if (!validation.ok) {
        return res.status(400).json({ success: false, message: validation.message });
      }
    }
      return next();
    });
  });
};
export const TOTEM_MEDIA_ALLOWED = {
  video: {
    extensions: new Set(['mp4']),
    mimeTypes: new Set(['video/mp4']),
  },
  image: {
    extensions: new Set(['jpg', 'jpeg', 'png', 'webp']),
    mimeTypes: new Set(['image/jpeg', 'image/png', 'image/webp']),
  },
  audio: {
    extensions: new Set(['mp3', 'aac']),
    mimeTypes: new Set(['audio/mpeg', 'audio/mp3', 'audio/aac', 'audio/x-aac']),
  },
} as const;
export function getExtension(name: string) {
  const ext = String(name || '').split('.').pop() || '';
  return ext.trim().toLowerCase();
}
export function getFilenameParts(name: string) {
  return String(name || '')
    .toLowerCase()
    .split(/[\\/]/)
    .pop()
    ?.split('.')
    .map((part) => part.trim())
    .filter(Boolean) || [];
}
export function validateGeneralUploadFile(file: Express.Multer.File) {
  const mimeType = String(file.mimetype || '').toLowerCase();
  const ext = getExtension(file.originalname);
  const allowedExtensions = ALLOWED_EXTENSIONS_BY_MIME[mimeType];

  if (!allowedExtensions || !allowedExtensions.has(ext)) {
    return {
      ok: false as const,
      message: 'Extensao do arquivo incompativel com o tipo informado.',
    };
  }

  const parts = getFilenameParts(file.originalname);
  const hiddenDangerousPart = parts.slice(0, -1).find((part) => DANGEROUS_FILENAME_PARTS.has(part));
  if (hiddenDangerousPart) {
    return {
      ok: false as const,
      message: 'Nome de arquivo com extensao intermediaria nao permitida.',
    };
  }

  if (!hasExpectedMagicBytes(file.buffer, mimeType)) {
    return {
      ok: false as const,
      message: 'Conteudo do arquivo incompativel com o tipo informado.',
    };
  }

  return { ok: true as const, extension: ext, mimeType };
}
export function hasExpectedMagicBytes(buffer: Buffer | undefined, mimeType: string) {
  if (!buffer || buffer.length < 4) return false;
  const ascii = buffer.subarray(0, Math.min(buffer.length, 16)).toString('ascii');

  if (mimeType === 'application/pdf') return ascii.startsWith('%PDF');
  if (mimeType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimeType === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/webp') return ascii.startsWith('RIFF') && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (mimeType === 'image/gif') return ascii.startsWith('GIF87a') || ascii.startsWith('GIF89a');
  if (mimeType === 'video/mp4') return buffer.subarray(4, 12).toString('ascii').includes('ftyp');
  if (mimeType === 'video/webm') return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  if (mimeType === 'audio/wav') return ascii.startsWith('RIFF') && buffer.subarray(8, 12).toString('ascii') === 'WAVE';
  if (mimeType === 'audio/ogg') return ascii.startsWith('OggS');
  if (mimeType === 'audio/mpeg' || mimeType === 'audio/mp3') {
    return ascii.startsWith('ID3') || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
  }
  if (mimeType === 'audio/aac' || mimeType === 'audio/x-aac') return buffer[0] === 0xff && (buffer[1] & 0xf0) === 0xf0;
  return false;
}
export function buildSafeUploadFilename(originalName: string, fallbackExt = 'bin') {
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
export function validateTotemMediaFile(file: Express.Multer.File) {
  const ext = getExtension(file.originalname);
  const mimeType = String(file.mimetype || '').toLowerCase();

  for (const [mediaType, rules] of Object.entries(TOTEM_MEDIA_ALLOWED)) {
    if (rules.extensions.has(ext) && rules.mimeTypes.has(mimeType as any)) {
      return { ok: true as const, mediaType, extension: ext, mimeType };
    }
  }

  return {
    ok: false as const,
    mediaType: '',
    extension: ext,
    mimeType,
    message:
      'Formato nao suportado para o Totem. Use video MP4, imagens JPG/JPEG/PNG/WebP ou audio MP3/AAC. Recomendado para videos: MP4, H.264, AAC, ate 1080p.',
  };
}
