import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..', '..');

let dataDir = path.join(ROOT, 'data');

export function getDataDir() { return dataDir; }
export function setDataDir(dir) {
  dataDir = path.resolve(dir);
  fs.mkdirSync(dataDir, { recursive: true });
}
export function ensureDataDirs() {
  for (const sub of ['knowledge', 'attachments', 'reports', '']) {
    fs.mkdirSync(path.join(dataDir, sub), { recursive: true });
  }
}
export const DIST_DIR = path.join(ROOT, 'dist');
