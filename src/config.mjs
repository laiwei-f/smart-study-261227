import os from 'node:os';
import path from 'node:path';
import sea from 'node:sea';
import { fileURLToPath } from 'node:url';

export const IS_SEA = sea.isSea();
export const APP = 'vibe-learning';
export const OLD_APPS = ['visual-learning'];
export const SLUG = /^[a-z0-9][a-z0-9-]*$/;
export const ID = /^[A-Za-z0-9_-]{1,80}$/;
export const COLS = ['qa'];
export const MAX_BODY = 1 << 20;
export const MAX_FILE = 512 * 1024;
export const DEFAULT_LEARNER =
  '没有特别说明。当他从零学起：讲真概念、真术语，每个术语紧跟一句大白话；图上的字写成完整的话，不用暗号式的缩写。';

function detectAppRoot() {
  if (IS_SEA) return path.dirname(process.execPath);
  if (typeof __dirname === 'string') return path.resolve(__dirname, '..');
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

export const HERE = detectAppRoot();
export const ROOT =
  process.env.VIBE_LEARNING_HOME ||
  process.env.VISUAL_LEARNING_HOME ||
  path.join(os.homedir(), '.vibe-learning');

// Packaged Windows EXE defaults to 127.0.0.1:4178 (matching desktop app behavior);
// server/dev/container mode respects PORT (default 3000) and HOST (default 0.0.0.0).
const defaultPort = IS_SEA ? 4178 : 3000;
const defaultHost = IS_SEA ? '127.0.0.1' : '0.0.0.0';

export const PORT =
  Number(process.env.VIBE_LEARNING_PORT || process.env.VISUAL_LEARNING_PORT || process.env.PORT) || defaultPort;
export const HOST = process.env.HOST || defaultHost;
export const LOCAL_HOST = HOST === '0.0.0.0' || HOST === '::' ? '127.0.0.1' : HOST;
export const BASE = `http://${LOCAL_HOST}:${PORT}`;

const APP_URL_HOST = (() => {
  try {
    return process.env.APP_URL ? new URL(process.env.APP_URL).host : '';
  } catch {
    return '';
  }
})();

export const ALLOWED_HOSTS = [
  `127.0.0.1:${PORT}`,
  `localhost:${PORT}`,
  `${HOST}:${PORT}`,
  ...(APP_URL_HOST ? [APP_URL_HOST] : []),
];

export const LOG_FILE = path.join(ROOT, 'server.log');
export const OFFLINE_DIR =
  process.env.VIBE_LEARNING_EXPORT_DIR || path.join(os.homedir(), 'Desktop', 'Vibe Learning 离线笔记');
export const SELF_ENTRY = IS_SEA ? process.execPath : path.join(HERE, 'serve.mjs');

export const CODE_FILES = [
  'serve.mjs',
  'render.mjs',
  'opencode.mjs',
  'src/config.mjs',
  'src/assets.mjs',
  'src/storage.mjs',
  'src/render.mjs',
  'src/ai-client.mjs',
  'src/agent.mjs',
  'src/offline.mjs',
  'src/server.mjs',
  'src/main.mjs',
  'src/ui/ai-settings.css',
  'src/ui/ai-settings.js',
];
