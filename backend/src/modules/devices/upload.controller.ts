import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Criar diretório de uploads se não existir
const uploadsDir = path.join(process.cwd(), 'uploads', 'totems');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_EXTENSIONS_BY_MIME: Record<string, Set<string>> = {
  'image/jpeg': new Set(['jpg', 'jpeg']),
  'image/jpg': new Set(['jpg', 'jpeg']),
  'image/png': new Set(['png']),
  'image/gif': new Set(['gif']),
  'image/webp': new Set(['webp']),
  'video/mp4': new Set(['mp4']),
  'video/webm': new Set(['webm']),
};

const DANGEROUS_FILENAME_PARTS = new Set(['bat', 'cmd', 'com', 'exe', 'hta', 'htm', 'html', 'js', 'mjs', 'php', 'ps1', 'sh', 'svg', 'vbs']);

function validateUploadNameAndMime(file: Express.Multer.File) {
  const original = String(file.originalname || '').toLowerCase();
  const parts = original.split('.').filter(Boolean);
  const ext = parts.length ? parts[parts.length - 1] : '';
  const allowedExts = ALLOWED_EXTENSIONS_BY_MIME[file.mimetype];
  if (!allowedExts || !allowedExts.has(ext)) return false;
  return !parts.slice(0, -1).some((part) => DANGEROUS_FILENAME_PARTS.has(part));
}

function resolveTotemUploadPath(filename: string) {
  const baseName = path.basename(String(filename || ''));
  if (!baseName || baseName !== filename) return null;
  const resolved = path.resolve(uploadsDir, baseName);
  const root = path.resolve(uploadsDir);
  return resolved.startsWith(root + path.sep) ? resolved : null;
}

// Configuração do multer para armazenamento local
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `totem-${uniqueSuffix}${ext}`);
  }
});

// Filtro de arquivos (apenas imagens e vídeos)
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'video/mp4',
    'video/webm',
  ];

  if (allowedMimes.includes(file.mimetype) && validateUploadNameAndMime(file)) {
    cb(null, true);
  } else {
    cb(new Error('Tipo de arquivo não permitido. Use imagens (JPEG, PNG, GIF, WebP) ou vídeos (MP4, WebM).'));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
  },
});

/**
 * POST /api/upload/totem-media
 * Upload de imagem ou vídeo para totem
 */
export async function uploadTotemMedia(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Nenhum arquivo enviado' });
    }

    // URL pública do arquivo
    const fileUrl = `/uploads/totems/${req.file.filename}`;

    res.status(201).json({
      message: 'Arquivo enviado com sucesso',
      url: fileUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/upload/totem-media/:filename
 * Remove um arquivo
 */
export async function deleteTotemMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const { filename } = req.params;
    const filePath = resolveTotemUploadPath(filename);
    if (!filePath) {
      return res.status(400).json({ error: 'Nome de arquivo invalido' });
    }

    // Verificar se arquivo existe
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Arquivo não encontrado' });
    }

    // Remover arquivo
    fs.unlinkSync(filePath);

    res.json({ message: 'Arquivo removido com sucesso' });
  } catch (error) {
    next(error);
  }
}
