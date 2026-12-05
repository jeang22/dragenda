import path from 'path';
import fs from 'fs';

export function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
export function safeRename(filePath: string, nextPath: string) {
  try {
    if (!fs.existsSync(filePath)) return;
    ensureDir(nextPath);
    fs.renameSync(filePath, nextPath);
  } catch {
    // ignore
  }
}
export function safeCopyFile(src: string, dest: string) {
  try {
    ensureDir(dest);
    fs.copyFileSync(src, dest);
  } catch {
    // ignore
  }
}
