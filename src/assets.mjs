import fs from 'node:fs';
import path from 'node:path';
import sea from 'node:sea';
import { HERE, IS_SEA } from './config.mjs';

const normalizeKey = (rel) => String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
const BOOT_REV = Date.now();

export function hasAsset(rel) {
  const key = normalizeKey(rel);
  if (IS_SEA) {
    try {
      return sea.getAssetKeys().includes(key);
    } catch {
      return false;
    }
  }
  const f = path.resolve(HERE, key);
  return f.startsWith(HERE + path.sep) && fs.existsSync(f);
}

export function readAssetText(rel) {
  const key = normalizeKey(rel);
  if (IS_SEA) {
    return sea.getAsset(key, 'utf8');
  }
  const f = path.resolve(HERE, key);
  if (!f.startsWith(HERE + path.sep)) return null;
  return fs.readFileSync(f, 'utf8');
}

export function readAssetBuffer(rel) {
  const key = normalizeKey(rel);
  if (IS_SEA) {
    const raw = sea.getRawAsset(key);
    return Buffer.from(raw);
  }
  const f = path.resolve(HERE, key);
  if (!f.startsWith(HERE + path.sep)) return null;
  return fs.readFileSync(f);
}

export function assetMtime(rel) {
  if (IS_SEA) return BOOT_REV;
  try {
    return fs.statSync(path.join(HERE, normalizeKey(rel))).mtimeMs;
  } catch {
    return 0;
  }
}

export function codeRev() {
  if (IS_SEA) return BOOT_REV;
  return Math.max(
    assetMtime('template.html'),
    assetMtime('answer-spec.md'),
    assetMtime('home.html'),
    assetMtime('src/ui/ai-settings.js'),
    assetMtime('src/ui/ai-settings.css'),
  );
}

export function serverCodeSignature(files) {
  if (IS_SEA) return `sea-${BOOT_REV}`;
  let max = 0;
  for (const f of files) {
    try {
      const m = fs.statSync(path.join(HERE, f)).mtimeMs;
      if (m > max) max = m;
    } catch {
      // ignore missing optional file
    }
  }
  return String(max);
}
