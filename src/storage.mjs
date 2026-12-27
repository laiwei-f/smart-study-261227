import fs from 'node:fs';
import path from 'node:path';
import { COLS, DEFAULT_LEARNER, ID, ROOT } from './config.mjs';

export function readJson(f) {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
}

let writeSeq = 0;

export function writeJson(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.${Date.now()}.${writeSeq++}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(v, null, 2) + '\n');
    fs.renameSync(tmp, f);
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore cleanup error */
    }
    throw e;
  }
}

export function docFile(data, docPath) {
  const [col, id, extra] = String(docPath ?? '').split('/');
  return COLS.includes(col) && ID.test(id ?? '') && extra === undefined
    ? path.join(data, col, id + '.json')
    : null;
}

export function listCol(data, col, orderBy) {
  let names = [];
  try {
    names = fs.readdirSync(path.join(data, col));
  } catch {
    /* 还没有 */
  }
  const docs = names
    .filter((n) => n.endsWith('.json'))
    .map((n) => ({ id: n.slice(0, -5), data: readJson(path.join(data, col, n)) }))
    .filter((d) => d.data && typeof d.data === 'object');
  if (orderBy) docs.sort((a, b) => String(a.data[orderBy] ?? '').localeCompare(String(b.data[orderBy] ?? '')));
  return docs;
}

export function listFiles(dir) {
  const base = path.join(dir, 'files');
  const out = [];
  const walk = (d, rel) => {
    let names = [];
    try {
      names = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of names) {
      if (e.name.startsWith('.') || out.length >= 300) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile()) {
        const st = fs.statSync(path.join(d, e.name));
        out.push({ name: r, size: st.size, mtime: st.mtimeMs });
      }
    }
  };
  walk(base, '');
  return out.sort((a, b) => b.mtime - a.mtime);
}

export function filePath(dir, name) {
  const raw = String(name ?? '');
  if (!raw || raw.includes('\0')) return null;
  const base = path.join(dir, 'files');
  const f = path.resolve(base, raw);
  return f.startsWith(base + path.sep) ? f : null;
}

export function settings() {
  const s = readJson(path.join(ROOT, 'settings.json'));
  return s && typeof s === 'object' ? s : {};
}

export function learner() {
  const p = readJson(path.join(ROOT, 'profile.json'));
  return typeof p?.learner === 'string' && p.learner.trim() ? p.learner.trim() : DEFAULT_LEARNER;
}

const AI_CONFIG_FILE = () => path.join(ROOT, 'data', 'ai_config.json');
const AI_PROFILES_FILE = () => path.join(ROOT, 'data', 'ai_profiles.json');
const PROFILE_ID = /^[a-z0-9_-]{1,40}$/i;

function normalizeProfileName(raw, fallback = '默认方案') {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 48);
  return s || fallback;
}

function makeProfileId() {
  return 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function sanitizeStoredProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const id = PROFILE_ID.test(String(p.id ?? '')) ? String(p.id) : makeProfileId();
  return {
    id,
    name: normalizeProfileName(p.name, String(p.model ?? '').trim() || '未命名方案'),
    protocol: String(p.protocol ?? 'gemini'),
    baseUrl: String(p.baseUrl ?? ''),
    model: String(p.model ?? ''),
    apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
    webSearch: Boolean(p.webSearch),
    keenableApiKey: typeof p.keenableApiKey === 'string' ? p.keenableApiKey : '',
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
  };
}

function syncActiveConfigFile(active) {
  if (!active) {
    try {
      fs.unlinkSync(AI_CONFIG_FILE());
    } catch {
      /* file may not exist */
    }
    return null;
  }
  const payload = {
    protocol: active.protocol,
    baseUrl: active.baseUrl,
    model: active.model,
    apiKey: active.apiKey || '',
    webSearch: Boolean(active.webSearch),
    keenableApiKey: active.keenableApiKey || '',
    updatedAt: active.updatedAt || new Date().toISOString(),
  };
  writeJson(AI_CONFIG_FILE(), payload);
  return payload;
}

export function getAiProfilesState() {
  const raw = readJson(AI_PROFILES_FILE());
  if (raw && Array.isArray(raw.profiles)) {
    const profiles = raw.profiles.map(sanitizeStoredProfile).filter(Boolean).slice(0, 30);
    const activeId = profiles.some((p) => p.id === raw.activeId) ? raw.activeId : (profiles[0]?.id || '');
    return { activeId, profiles };
  }
  const legacy = readJson(AI_CONFIG_FILE());
  if (legacy && typeof legacy === 'object') {
    const migrated = sanitizeStoredProfile({
      id: makeProfileId(),
      name: normalizeProfileName(legacy.model, '默认方案'),
      ...legacy,
    });
    const state = { activeId: migrated.id, profiles: [migrated] };
    writeJson(AI_PROFILES_FILE(), state);
    return state;
  }
  return { activeId: '', profiles: [] };
}

export function getAiProfile(id) {
  if (!id || !PROFILE_ID.test(String(id))) return null;
  return getAiProfilesState().profiles.find((p) => p.id === id) || null;
}

export function getAiConfig() {
  const cfg = readJson(AI_CONFIG_FILE());
  if (cfg && typeof cfg === 'object') return cfg;
  const { activeId, profiles } = getAiProfilesState();
  const active = profiles.find((p) => p.id === activeId) || null;
  return active ? { ...active } : null;
}

export function saveAiConfig(cfg) {
  const now = new Date().toISOString();
  const state = getAiProfilesState();
  const targetId = cfg.profileId && PROFILE_ID.test(String(cfg.profileId)) ? String(cfg.profileId) : '';
  const idx = targetId ? state.profiles.findIndex((p) => p.id === targetId) : -1;
  const name = normalizeProfileName(cfg.name, idx >= 0 ? state.profiles[idx].name : (cfg.model || '默认方案'));

  let saved;
  if (idx >= 0 && !cfg.saveAsNew) {
    saved = {
      id: state.profiles[idx].id,
      name,
      protocol: cfg.protocol,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: cfg.apiKey || '',
      webSearch: Boolean(cfg.webSearch),
      keenableApiKey: cfg.keenableApiKey || '',
      updatedAt: now,
    };
    state.profiles[idx] = saved;
  } else {
    if (state.profiles.length >= 30) {
      throw new Error('最多可保存 30 个接口方案，请先删除不再使用的方案。');
    }
    saved = {
      id: makeProfileId(),
      name,
      protocol: cfg.protocol,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: cfg.apiKey || '',
      webSearch: Boolean(cfg.webSearch),
      keenableApiKey: cfg.keenableApiKey || '',
      updatedAt: now,
    };
    state.profiles.push(saved);
  }
  state.activeId = saved.id;
  writeJson(AI_PROFILES_FILE(), state);
  syncActiveConfigFile(saved);
  return { saved, state };
}

export function activateAiProfile(id) {
  if (!id || !PROFILE_ID.test(String(id))) return null;
  const state = getAiProfilesState();
  const target = state.profiles.find((p) => p.id === id);
  if (!target) return null;
  state.activeId = target.id;
  writeJson(AI_PROFILES_FILE(), state);
  syncActiveConfigFile(target);
  return { active: target, state };
}

export function deleteAiProfile(id) {
  if (!id || !PROFILE_ID.test(String(id))) return null;
  const state = getAiProfilesState();
  const idx = state.profiles.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  state.profiles.splice(idx, 1);
  if (state.activeId === id) {
    state.activeId = state.profiles[0]?.id || '';
  }
  const active = state.profiles.find((p) => p.id === state.activeId) || null;
  writeJson(AI_PROFILES_FILE(), state);
  syncActiveConfigFile(active);
  return { active, state };
}

export function aiModelSettings() {
  const s = settings();
  return {
    tutor: typeof s.tutorModel === 'string' ? s.tutorModel : '',
    research: typeof s.researchModel === 'string' ? s.researchModel : '',
  };
}

export function saveModelSettings(input) {
  const clean = (v) => (typeof v === 'string' && v.trim().length <= 200 ? v.trim() : '');
  const s = settings();
  s.tutorModel = clean(input?.tutor);
  s.researchModel = clean(input?.research);
  writeJson(path.join(ROOT, 'settings.json'), s);
  return aiModelSettings();
}

function uniqueDest(target) {
  if (!fs.existsSync(target)) return target;
  const ext = path.extname(target);
  const stem = ext ? target.slice(0, -ext.length) : target;
  for (let n = 1; ; n++) {
    const candidate = `${stem}-${n}${ext}`;
    if (!fs.existsSync(candidate)) return candidate;
  }
}

export function trashDoc(slug, data, f) {
  if (!fs.existsSync(f)) return;
  const to = uniqueDest(path.join(ROOT, '_deleted', slug + '-备注', path.relative(data, f)));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(f, to);
}

export function trashTopic(slug, dir) {
  const d = new Date();
  const p2 = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  const to = uniqueDest(path.join(ROOT, '_deleted', stamp + '-' + slug));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(dir, to);
  return to;
}
