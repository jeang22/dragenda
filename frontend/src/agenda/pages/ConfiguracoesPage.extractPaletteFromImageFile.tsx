import { SuggestedPalette } from './ConfiguracoesPage.types';

export function clampByte(x: number) {
  return Math.max(0, Math.min(255, Math.round(x)));
}
export function rgbToHex(r: number, g: number, b: number) {
  const to = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}
export function colorDistance(a: [number, number, number], b: [number, number, number]) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}
export async function extractPaletteFromImageFile(file: File): Promise<SuggestedPalette> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Falha ao carregar imagem'));
    el.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const target = 80;
  const scale = Math.min(1, target / Math.max(img.width || 1, img.height || 1));
  canvas.width = Math.max(1, Math.floor((img.width || 1) * scale));
  canvas.height = Math.max(1, Math.floor((img.height || 1) * scale));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  type Bucket = { count: number; r: number; g: number; b: number };
  const buckets = new Map<number, Bucket>();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const rq = r >> 4;
    const gq = g >> 4;
    const bq = b >> 4;
    const key = (rq << 8) | (gq << 4) | bq;

    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.r += r;
      existing.g += g;
      existing.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const candidates = Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 30)
    .map((x) => {
      const rr = x.r / x.count;
      const gg = x.g / x.count;
      const bb = x.b / x.count;
      return { rgb: [rr, gg, bb] as [number, number, number], hex: rgbToHex(rr, gg, bb), weight: x.count };
    });

  if (candidates.length === 0) return null;

  const picked: { rgb: [number, number, number]; hex: string }[] = [];
  const minDist = 70;
  for (const c of candidates) {
    if (picked.length === 0) {
      picked.push({ rgb: c.rgb, hex: c.hex });
      continue;
    }
    if (picked.every((p) => colorDistance(p.rgb, c.rgb) >= minDist)) {
      picked.push({ rgb: c.rgb, hex: c.hex });
    }
    if (picked.length >= 3) break;
  }

  const primary = picked[0]?.hex || candidates[0].hex;
  const secondary = picked[1]?.hex || candidates[Math.min(1, candidates.length - 1)].hex;
  const accent = picked[2]?.hex || candidates[Math.min(2, candidates.length - 1)].hex;

  return { primary, secondary, accent };
}
