import fs from 'node:fs';
import path from 'node:path';
import { readAssetBuffer, readAssetText, hasAsset } from './assets.mjs';
import { embed, escapeHtml, listTopics } from './render.mjs';
import { readJson } from './storage.mjs';

let timer;
let running = false;
let pending = false;
let tmpSeq = 0;

export function scheduleOfflineExport(root, outDir) {
  if (process.platform !== 'win32') return;
  pending = true;
  if (timer || running) return;
  timer = setTimeout(() => {
    timer = null;
    if (!pending) return;
    pending = false;
    running = true;
    try {
      const count = exportOfflineNotes(root, outDir);
      if (count > 0) console.log(new Date().toISOString(), `已保存 ${count} 个主题到 ${outDir}`);
    } catch (error) {
      console.error(new Date().toISOString(), '离线笔记导出失败', error?.message || error);
    } finally {
      running = false;
      if (pending) scheduleOfflineExport(root, outDir);
    }
  }, 300);
}

export function exportOfflineNotes(root, outDir) {
  const out = path.resolve(outDir);
  const topics = listTopics(root);
  const prepared = [];

  for (const { slug, title } of topics) {
    const dir = path.join(root, slug, 'data', 'qa');
    if (!fs.existsSync(dir)) continue;
    const qa = fs
      .readdirSync(dir)
      .filter((n) => n.endsWith('.json'))
      .map((n) => readJson(path.join(dir, n)))
      .filter((q) => q && q.id && Array.isArray(q.blocks) && q.blocks.length)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    if (qa.length) prepared.push({ slug, title, qa });
  }

  if (!prepared.length && !fs.existsSync(out)) return 0;
  fs.mkdirSync(out, { recursive: true });

  const css = readAssetText('vendor/katex/katex.min.css').replace(/src:url\(fonts\/([\w.-]+\.woff2)\)[^}]+/g, (match, file) => {
    const key = `vendor/katex/fonts/${file}`;
    if (!hasAsset(key)) return match;
    const data = readAssetBuffer(key).toString('base64');
    return `src:url(data:font/woff2;base64,${data}) format("woff2")`;
  });
  const licenseFiles = ['LICENSE', 'vendor/marked.LICENSE.md', 'vendor/dompurify.LICENSE', 'vendor/katex/LICENSE'].filter(
    (f) => hasAsset(f),
  );
  const licenses = licenseFiles.map((file) => file + '\n' + readAssetText(file)).join('\n\n');

  const template = readAssetText('template.html')
    .replace('<link rel="stylesheet" href="/_ui/ai-settings.css">', '')
    .replace('<script src="/_ui/ai-settings.js"></script>', '')
    .replace(
      '<link rel="stylesheet" href="/_vendor/katex/katex.min.css">',
      () => `<style>${css}</style>
  <style>
    #ask-form,#selbar,#cpop,.card-foot,[data-del],[data-cpick],[data-keep],[data-retell],#btn-video,#btn-ai-settings,.starters { display:none!important }
    .view-fig.keepable > .vt { padding-right:0 }
    .offline { color:var(--ink-2);font-size:13px;white-space:nowrap }
    @media(max-width:560px){.offline{display:none}}
  </style>`,
    )
    .replace(
      /<script src="\/_vendor\/([\w./-]+)"><\/script>/g,
      (_, file) => `<script>${readAssetText('vendor/' + file).replace(/\/\/# sourceMappingURL=.*$/gm, '')}\n</script>`,
    )
    .replace('href="/" title="首页"', 'href="离线目录.html" title="离线目录"')
    .replace('<button type="button" class="btn" id="btn-map"', '<span class="offline">离线阅读</span><button type="button" class="btn" id="btn-map"')
    .replace("return { out: courseUrl() || '/'", "return { out: '离线目录.html'")
    .replace('  function connectLocal() {', '  function connectLocal() {\n    if (window.__VL_DATA) return Promise.resolve(null);')
    .replace('__SPEC_JSON__', '""')
    .replace(
      '<script type="application/json" id="topic-data">',
      () =>
        '<script type="application/json" id="licenses">' +
        embed(licenses) +
        '</script>\n<script>window.__VL_DATA=__OFFLINE_DATA__;</script>\n<script type="application/json" id="topic-data">',
    );

  function save(name, id, body) {
    const marker = `<!DOCTYPE html>\n<!-- Vibe Learning offline ${id} -->\n`;
    for (let n = 1; ; n++) {
      const file = name + (n === 1 ? '' : ` (${n})`) + '.html';
      const dest = path.join(out, file);
      if (fs.existsSync(dest)) {
        if (!fs.lstatSync(dest).isFile() || !fs.readFileSync(dest, 'utf8').startsWith(marker)) continue;
      }
      const tmp = `${dest}.${process.pid}.${Date.now()}.${tmpSeq++}.tmp`;
      try {
        fs.writeFileSync(tmp, marker + '<html lang="zh-CN"><meta charset="utf-8">\n' + body + '\n</html>', { flag: 'wx' });
        fs.renameSync(tmp, dest);
      } catch (e) {
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* ignore cleanup error */
        }
        throw e;
      }
      return file;
    }
  }

  const rows = [];
  for (const { slug, title, qa } of prepared) {
    const vars = { __TITLE__: escapeHtml(title), __TOPIC_JSON__: embed({ slug, title }), __OFFLINE_DATA__: embed({ qa }) };
    const html = template.replace(/__TITLE__|__TOPIC_JSON__|__OFFLINE_DATA__/g, (key) => vars[key]);
    let name = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 75).replace(/[. ]+$/, '') || slug;
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) || name === '离线目录') name = '_' + name;
    const file = save(name, slug, html);
    const count = qa.reduce((n, q) => n + q.blocks.filter((b) => b.t === 'view').length, 0);
    rows.push(`<a href="${encodeURIComponent(file)}"><strong>${escapeHtml(title)}</strong><span>${qa.length} 条问答 · ${count} 张图</span></a>`);
  }

  save(
    '离线目录',
    'index',
    `<meta name="viewport" content="width=device-width, initial-scale=1"><title>Vibe Learning 离线笔记</title>
<style>
  *{box-sizing:border-box} body{font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#16202b;background:#f2f4f7;margin:auto;max-width:800px;padding:40px 20px}
  h1{font-size:26px;margin:0} p,span{font-size:14px;color:#516177}p{margin:6px 0 24px}
  a{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:17px 20px;background:white;color:inherit;text-decoration:none;border:1px solid #dae0e8;border-radius:12px;margin:10px 0}
  a:hover,a:focus-visible{color:#3045cd;border-color:currentColor}strong{font-weight:600}
</style><main><h1>Vibe Learning 离线笔记</h1><p>${rows.length} 个主题 · ${new Date().toLocaleString('zh-CN', { hour12: false })} 导出</p>${rows.join('\n')}</main>`,
  );

  return rows.length;
}
