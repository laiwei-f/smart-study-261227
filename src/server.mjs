import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { availableModels, flatten, killRuns, prepareTopic, runAgent } from './agent.mjs';
import { listRemoteModels, publicAiConfig, publicAiProfilesPayload, sanitizeConfigInput, testAiConnection, testKeenableSearch } from './ai-client.mjs';
import { hasAsset, readAssetBuffer, serverCodeSignature } from './assets.mjs';
import { ALLOWED_HOSTS, APP, BASE, CODE_FILES, COLS, HOST, MAX_BODY, MAX_FILE, OFFLINE_DIR, PORT, ROOT, SLUG } from './config.mjs';
import { scheduleOfflineExport } from './offline.mjs';
import { codeRev, listModels, listTopics, renderHome, renderTopic } from './render.mjs';
import {
  activateAiProfile,
  aiModelSettings,
  deleteAiProfile,
  docFile,
  filePath,
  getAiConfig,
  getAiProfile,
  getAiProfilesState,
  learner,
  listCol,
  listFiles,
  readJson,
  saveAiConfig,
  saveModelSettings,
  trashDoc,
  trashTopic,
  writeJson,
} from './storage.mjs';

const CODE = serverCodeSignature(CODE_FILES);
const VENDOR_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};
const MEDIA_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      console.error(new Date().toISOString(), e);
      if (!res.headersSent) json(res, 500, { error: 'server' });
      else res.end();
    });
  });
}

export function startServer({ onReady } = {}) {
  fs.mkdirSync(ROOT, { recursive: true });
  const server = createServer();
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `端口 ${PORT} 被占用了` : e);
    process.exit(1);
  });
  server.listen(PORT, HOST, () => {
    console.log(`${new Date().toISOString()} Vibe Learning 已启动：${BASE}/（数据目录 ${ROOT}）`);
    scheduleOfflineExport(ROOT, OFFLINE_DIR);
    onReady?.();
  });
  return server;
}

async function handle(req, res) {
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  // 本机桌面版（EXE / 127.0.0.1）额外校验 Host，防止 DNS 重绑定
  if ((HOST === '127.0.0.1' || HOST === 'localhost') && !ALLOWED_HOSTS.includes(req.headers.host)) {
    return json(res, 403, { error: 'host' });
  }
  if (!isRead) {
    const origin = req.headers.origin;
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        /* 非法 origin */
      }
      const reqHosts = [
        req.headers.host,
        String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim(),
        ...ALLOWED_HOSTS,
      ].filter(Boolean);
      if (!originHost || !reqHosts.includes(originHost)) return json(res, 403, { error: 'origin' });
    }
    if (req.method !== 'DELETE' && !String(req.headers['content-type'] ?? '').startsWith('application/json')) {
      return json(res, 415, { error: 'type' });
    }
  }

  let url;
  try {
    url = new URL(req.url, BASE);
  } catch {
    return json(res, 400, { error: 'url' });
  }
  if (url.pathname === '/__vl') return json(res, 200, { app: APP, pid: process.pid, code: CODE });
  if (url.pathname.startsWith('/_vendor/') && isRead) return sendStaticAsset(res, 'vendor', url.pathname.slice(9));
  if (url.pathname.startsWith('/_ui/') && isRead) return sendStaticAsset(res, 'src/ui', url.pathname.slice(5));

  const parts = url.pathname.split('/').filter(Boolean);
  if (!parts.length) return html(res, renderHome(homeData()));
  if (parts[0] === '_course' && parts.length === 2 && isRead) {
    if (!url.pathname.endsWith('/')) {
      res.writeHead(302, { Location: url.pathname + '/' });
      return res.end();
    }
    let id;
    try {
      id = decodeURIComponent(parts[1]);
    } catch {
      return json(res, 400, { error: 'path' });
    }
    return html(res, renderHome({ ...homeData(), course: id }));
  }

  if (parts[0] === 'api') {
    if (req.method === 'GET' && parts[1] === 'home') return json(res, 200, homeData());
    if (req.method === 'GET' && parts[1] === 'ai-config') return json(res, 200, aiConfigPayload());
    if (req.method === 'POST' && parts[1] === 'ai-config') return handleSaveAiConfig(req, res);
    if (req.method === 'POST' && parts[1] === 'ai-profiles' && parts[2] === 'activate') return handleActivateAiProfile(req, res);
    if (req.method === 'DELETE' && parts[1] === 'ai-profiles') return handleDeleteAiProfile(res, url.searchParams.get('id'));
    if (req.method === 'POST' && parts[1] === 'ai-models') return handleFetchAiModels(req, res);
    if (req.method === 'POST' && parts[1] === 'ai-test') return handleTestAi(req, res);
    if (req.method === 'POST' && parts[1] === 'ai-test-search') return handleTestSearch(req, res);
    if (req.method === 'GET' && parts[1] === 'models') {
      try {
        fs.mkdirSync(ROOT, { recursive: true });
        return json(res, 200, { models: await availableModels(ROOT) });
      } catch (e) {
        console.error(new Date().toISOString(), '读取模型列表失败', e.message);
        return json(res, 502, { error: 'models' });
      }
    }
    if (req.method === 'POST' && parts[1] === 'models') return handleSaveModels(req, res);
    if (req.method === 'POST' && parts[1] === 'new') return handleNewTopic(req, res);
    if (req.method === 'DELETE' && parts[1] === 'project') return handleDeleteTopic(res, url.searchParams.get('slug'));
    return json(res, 404, { error: 'not_found' });
  }

  const slug = parts[0];
  const dir = path.join(ROOT, slug);
  if (!SLUG.test(slug) || !fs.existsSync(path.join(dir, 'topic.json'))) return json(res, 404, { error: 'not_found' });
  if (parts.length === 1) {
    if (!url.pathname.endsWith('/')) {
      res.writeHead(302, { Location: '/' + slug + '/' + url.search });
      return res.end();
    }
    const page = renderTopic(dir);
    return page ? html(res, page) : json(res, 404, { error: 'not_found' });
  }

  if (req.method === 'GET' && parts[1] === 'media' && parts.length === 3) return sendMedia(req, res, dir, parts[2]);
  if (req.method === 'GET' && parts[1] === 'video' && parts.length === 2) return sendVideo(req, res, dir);
  if (parts[1] !== 'api' || parts.length !== 3) return json(res, 404, { error: 'not_found' });

  const data = path.join(dir, 'data');
  const p = url.searchParams;
  switch (`${req.method} ${parts[2]}`) {
    case 'GET rev':
      return json(res, 200, rev(dir));
    case 'GET topic':
      return json(res, 200, { topic: readJson(path.join(dir, 'topic.json')) });
    case 'GET doc': {
      const f = docFile(data, p.get('path'));
      return f ? json(res, 200, { data: readJson(f) }) : json(res, 400, { error: 'path' });
    }
    case 'PUT doc': {
      const f = docFile(data, p.get('path'));
      if (!f) return json(res, 400, { error: 'path' });
      const body = await readBody(req, res);
      if (body === undefined) return;
      writeJson(f, body);
      if (p.get('path')?.startsWith('qa/')) scheduleOfflineExport(ROOT, OFFLINE_DIR);
      return json(res, 200, { ok: true });
    }
    case 'DELETE doc': {
      const f = docFile(data, p.get('path'));
      if (!f) return json(res, 400, { error: 'path' });
      if (fs.existsSync(f)) {
        trashDoc(slug, data, f);
        if (p.get('path')?.startsWith('qa/')) scheduleOfflineExport(ROOT, OFFLINE_DIR);
      }
      return json(res, 200, { ok: true });
    }
    case 'GET col': {
      const col = p.get('col');
      if (!COLS.includes(col)) return json(res, 400, { error: 'col' });
      return json(res, 200, { docs: listCol(data, col, p.get('orderBy')) });
    }
    case 'POST add': {
      const col = p.get('col');
      if (!COLS.includes(col)) return json(res, 400, { error: 'col' });
      const body = await readBody(req, res);
      if (body === undefined) return;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      writeJson(path.join(data, col, id + '.json'), body);
      if (col === 'qa') scheduleOfflineExport(ROOT, OFFLINE_DIR);
      return json(res, 200, { id });
    }
    case 'POST ask':
      return handleAsk(req, res, dir);
    case 'GET files':
      return json(res, 200, { files: listFiles(dir) });
    case 'GET file': {
      const f = filePath(dir, p.get('name'));
      if (!f || !fs.existsSync(f)) return json(res, 404, { error: 'not_found' });
      const st = fs.statSync(f);
      if (!st.isFile() || st.size > MAX_FILE) return json(res, 413, { error: 'too_large' });
      return json(res, 200, { name: p.get('name'), text: fs.readFileSync(f, 'utf8'), mtime: st.mtimeMs });
    }
  }
  return json(res, 404, { error: 'not_found' });
}

const homeData = () => {
  const ai = publicAiConfig(getAiConfig());
  return {
    topics: listTopics(ROOT),
    models: listModels(ROOT),
    page: codeRev(),
    aiModels: aiModelSettings(),
    aiConfigured: ai.configured,
    aiProtocol: ai.protocol,
    aiModel: ai.model,
  };
};

function aiConfigPayload(store = getAiProfilesState()) {
  const pub = publicAiProfilesPayload(store);
  const active = store.profiles.find((p) => p.id === store.activeId) || null;
  const cfg = active ? publicAiConfig(active) : publicAiConfig(getAiConfig());
  return {
    ...cfg,
    activeProfileId: pub.activeId,
    profiles: pub.profiles,
  };
}

async function handleSaveAiConfig(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  try {
    const existing = body?.saveAsNew && !body?.profileId
      ? null
      : (body?.profileId ? getAiProfile(body.profileId) : getAiConfig());
    const clean = sanitizeConfigInput(body, existing);
    const { saved, state } = saveAiConfig(clean);
    const pub = publicAiProfilesPayload(state);
    return json(res, 200, {
      ok: true,
      config: publicAiConfig(saved),
      activeProfileId: pub.activeId,
      profiles: pub.profiles,
    });
  } catch (e) {
    return json(res, 400, { error: 'invalid_config', message: e?.message || '配置格式不正确' });
  }
}

async function handleActivateAiProfile(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  const result = activateAiProfile(body?.id);
  if (!result) return json(res, 404, { ok: false, error: 'not_found', message: '未找到该接口方案。' });
  const pub = publicAiProfilesPayload(result.state);
  return json(res, 200, {
    ok: true,
    config: publicAiConfig(result.active),
    activeProfileId: pub.activeId,
    profiles: pub.profiles,
  });
}

function handleDeleteAiProfile(res, id) {
  const result = deleteAiProfile(id);
  if (!result) return json(res, 404, { ok: false, error: 'not_found', message: '未找到该接口方案。' });
  const pub = publicAiProfilesPayload(result.state);
  return json(res, 200, {
    ok: true,
    config: publicAiConfig(result.active),
    activeProfileId: pub.activeId,
    profiles: pub.profiles,
  });
}

async function handleFetchAiModels(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  try {
    const models = await listRemoteModels(body);
    return json(res, 200, { models });
  } catch (e) {
    return json(res, 400, { error: e?.code || 'models_failed', message: e?.message || '获取模型列表失败' });
  }
}

async function handleTestAi(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  try {
    const result = await testAiConnection(body);
    return json(res, 200, result);
  } catch (e) {
    return json(res, 400, { ok: false, error: e?.code || 'test_failed', message: e?.message || '连接测试失败' });
  }
}

async function handleTestSearch(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  try {
    const result = await testKeenableSearch(body);
    return json(res, 200, result);
  } catch (e) {
    return json(res, 400, { ok: false, error: 'search_failed', message: e?.message || 'Keenable 搜索测试失败' });
  }
}

async function handleSaveModels(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  return json(res, 200, { ok: true, aiModels: saveModelSettings(body) });
}

async function handleNewTopic(req, res) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  const q = String(body?.q ?? '').trim();
  if (!q || q.length > 4000) return json(res, 400, { error: 'q' });
  let slug;
  do slug = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  while (fs.existsSync(path.join(ROOT, slug)));
  const dir = path.join(ROOT, slug);
  const plain = q.replace(/\s+/g, ' ');
  const topic = {
    schema: 2,
    slug,
    title: plain.length > 24 ? plain.slice(0, 24) + '…' : plain,
    scope: '',
    learner: learner(),
    sources: [],
    brief: '',
    starters: [],
    createdAt: new Date().toISOString(),
    preparing: true,
  };
  writeJson(path.join(dir, 'topic.json'), topic);
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  prepareTopic(dir, q).catch((e) => console.error(new Date().toISOString(), '开题', slug, e));
  return json(res, 200, { slug });
}

function handleDeleteTopic(res, rawSlug) {
  const slug = String(rawSlug ?? '');
  const dir = path.join(ROOT, slug);
  if (!SLUG.test(slug) || !fs.existsSync(path.join(dir, 'topic.json'))) return json(res, 404, { error: 'not_found' });
  if (readJson(path.join(dir, 'topic.json'))?.course) return json(res, 409, { error: 'course' });
  killRuns(dir);
  const to = trashTopic(slug, dir);
  console.log(new Date().toISOString(), '删了项目', slug, '→', path.relative(ROOT, to));
  return json(res, 200, { ok: true });
}

async function handleAsk(req, res, dir) {
  const body = await readBody(req, res);
  if (body === undefined) return;
  const turns = Array.isArray(body?.turns) ? body.turns.filter((t) => t && typeof t.content === 'string') : [];
  if (!turns.length) return json(res, 400, { error: 'turns' });
  const useTools = body.tools !== false;
  if (useTools) fs.mkdirSync(path.join(dir, 'files'), { recursive: true });

  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const send = (o) => {
    if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(o) + '\n');
  };
  const run = runAgent({
    prompt: flatten(turns),
    cwd: dir,
    tools: useTools ? 'learn' : 'none',
    onDelta: (d) => send({ delta: d }),
    onStatus: (s) => send({ status: s, reset: true }),
  });
  res.on('close', () => run.kill());
  const r = await run.done;
  if (res.destroyed || res.writableEnded) return;
  res.end(
    JSON.stringify(
      r.error ? { error: r.error, message: r.message, text: r.text } : { done: true, text: r.text, model: r.model },
    ) + '\n',
  );
}

function sendStaticAsset(res, prefix, rawRel) {
  let rel;
  try {
    rel = decodeURIComponent(rawRel);
  } catch {
    return json(res, 400, { error: 'path' });
  }
  if (!rel || rel.includes('\0')) return json(res, 400, { error: 'path' });
  const normalized = path.posix.normalize('/' + rel.replace(/\\/g, '/')).slice(1);
  if (!normalized || normalized.startsWith('..') || normalized.includes('/../')) {
    return json(res, 400, { error: 'path' });
  }
  const ext = path.extname(normalized);
  const type = VENDOR_TYPES[ext];
  const assetKey = `${prefix}/${normalized}`;
  if (!type || !hasAsset(assetKey)) return json(res, 404, { error: 'not_found' });
  const buf = readAssetBuffer(assetKey);
  if (!buf) return json(res, 404, { error: 'not_found' });
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
  res.end(buf);
}

function sendMedia(req, res, dir, raw) {
  let name;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return json(res, 400, { error: 'path' });
  }
  const type = MEDIA_TYPES[path.extname(name).toLowerCase()];
  if (!type || name !== path.basename(name) || name.startsWith('.')) return json(res, 400, { error: 'path' });
  const f = path.join(dir, 'media', name);
  if (!fs.existsSync(f)) return json(res, 404, { error: 'not_found' });
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=3600', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(f).pipe(res);
}

function sendVideo(req, res, dir) {
  const topic = readJson(path.join(dir, 'topic.json'));
  const f = typeof topic?.course?.video === 'string' ? topic.course.video : '';
  let st;
  try {
    st = fs.statSync(f);
  } catch {
    return json(res, 404, { error: 'not_found' });
  }
  if (!st.isFile()) return json(res, 404, { error: 'not_found' });
  const type = /\.webm$/i.test(f) ? 'video/webm' : 'video/mp4';
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? '').trim());
  if (!m || (!m[1] && !m[2])) {
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
    return fs.createReadStream(f).pipe(res);
  }
  const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
  if (start >= st.size || start > end) {
    res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
    return res.end();
  }
  res.writeHead(206, {
    'Content-Type': type,
    'Content-Length': end - start + 1,
    'Content-Range': `bytes ${start}-${end}/${st.size}`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(f, { start, end }).pipe(res);
}

function rev(dir) {
  const mtime = (f) => {
    try {
      return fs.statSync(f).mtimeMs;
    } catch {
      return 0;
    }
  };
  const files = listFiles(dir);
  const out = {
    page: codeRev(),
    topic: mtime(path.join(dir, 'topic.json')),
    files: files.length + ':' + (files[0]?.mtime ?? 0),
    docs: {},
  };
  for (const col of COLS) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(dir, 'data', col));
    } catch {
      continue;
    }
    for (const n of names) {
      if (n.endsWith('.json')) out.docs[col + '/' + n.slice(0, -5)] = mtime(path.join(dir, 'data', col, n));
    }
  }
  return out;
}

function readBody(req, res) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        json(res, 413, { error: 'too_large' });
        req.destroy();
        resolve(undefined);
      } else chunks.push(c);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        json(res, 400, { error: 'json' });
        resolve(undefined);
      }
    });
  });
}

function json(res, code, v) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(v));
}

function html(res, body) {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
}
