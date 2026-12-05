import sharp from 'sharp';
import { appLogger } from '../infra/logger';

interface OptimizeImageOptions {
  buffer: Buffer;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  format?: 'webp' | 'jpeg' | 'png';
}

/**
 * Otimiza uma imagem mantendo alta qualidade visual
 * - Redimensiona para largura máxima
 * - Converte para WebP (mais eficiente)
 * - Qualidade padrão: 90% (imperceptível ao olho humano)
 */
export async function optimizeImage(options: OptimizeImageOptions): Promise<Buffer> {
  const {
    buffer,
    maxWidth = 1920,
    maxHeight = 1920,
    quality = 90,
    format = 'webp'
  } = options;

  try {
    const image = sharp(buffer);
    const metadata = await image.metadata();

    // Só redimensiona se a imagem for maior que o máximo
    const shouldResize = (metadata.width && metadata.width > maxWidth) || 
                        (metadata.height && metadata.height > maxHeight);

    let pipeline = image;

    if (shouldResize) {
      pipeline = pipeline.resize(maxWidth, maxHeight, {
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    // Converte para o formato otimizado
    if (format === 'webp') {
      pipeline = pipeline.webp({ quality });
    } else if (format === 'jpeg') {
      pipeline = pipeline.jpeg({ quality });
    } else if (format === 'png') {
      pipeline = pipeline.png({ quality });
    }

    const optimizedBuffer = await pipeline.toBuffer();

    const originalSize = (buffer.length / 1024).toFixed(1);
    const optimizedSize = (optimizedBuffer.length / 1024).toFixed(1);
    const savings = (((buffer.length - optimizedBuffer.length) / buffer.length) * 100).toFixed(1);

    appLogger.log(`📸 Imagem otimizada: ${originalSize}KB → ${optimizedSize}KB (economia de ${savings}%)`);

    return optimizedBuffer;
  } catch (error) {
    appLogger.error('Erro ao otimizar imagem:', error);
    // Se falhar, retorna o buffer original
    return buffer;
  }
}

/**
 * Verifica se o arquivo é uma imagem
 */
export function isImage(mimetype: string): boolean {
  return mimetype.startsWith('image/');
}
