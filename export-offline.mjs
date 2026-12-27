import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { HERE, embed, escapeHtml, listTopics } from './render.mjs';

const root = path.join(os.homedir(), '.vibe-learning');
const out = path.resolve(process.argv[2] || path.join(os.homedir(), 'Desktop', 'Vibe Learning 离线笔记'));
fs.mkdirSync(out, { recursive: true });
const read = name => fs.readFileSync(path.join(HERE, name), 'utf8');
const css = read('vendor/katex/katex.min.css').replace(/src:url\(fonts\/([\w.-]+\.woff2)\)[^}]+/g, (_, file) => {
  const data = fs.readFileSync(path.join(HERE, 'vendor/katex/fonts', file), 'base64');
  return `src:url(data:font/woff2;base64,${data}) format("woff2")`;
});
const licenses = ['LICENSE','vendor/marked.LICENSE.md','vendor/dompurify.LICENSE','vendor/katex/LICENSE']
  .map(file => file + '\n' + read(file)).join('\n\n');
const template = read('template.html')
  .replace('<link rel="stylesheet" href="/_vendor/katex/katex.min.css">', () => `<style>${css}</style>
  <style>
    #ask-form,#selbar,#cpop,.card-foot,[data-del],[data-cpick],[data-keep],[data-retell],#btn-video,.starters { display:none!important }
    .view-fig.keepable > .vt { padding-right:0 }
    .offline { color:var(--ink-2);font-size:13px;white-space:nowrap }
    @media(max-width:560px){.offline{display:none}}
  </style>`)
  .replace(/<script src="\/_vendor\/([\w./-]+)"><\/script>/g, (_, file) => `<script>${read('vendor/'+file).replace(/\/\/# sourceMappingURL=.*$/gm, '')}\n</script>`)
  .replace('href="/" title="首页"', 'href="离线目录.html" title="离线目录"')
  .replace('<button type="button" class="btn" id="btn-map"', '<span class="offline">离线阅读</span><button type="button" class="btn" id="btn-map"')
  .replace("return { out: courseUrl() || '/'", "return { out: '离线目录.html'")
  .replace('  function connectLocal() {', '  function connectLocal() {\n    if (window.__VL_DATA) return Promise.resolve(null);')
  .replace('__SPEC_JSON__', '""')
  .replace('<script type="application/json" id="topic-data">', '<script type="application/json" id="licenses">'+embed(licenses).replaceAll('$','$$$$')+'</script>\n<script>window.__VL_DATA=__OFFLINE_DATA__;</script>\n<script type="application/json" id="topic-data">');

// 只更新本工具为同一项目生成的文件。标题相同的项目分别保存。
function save(name, id, body) {
  const marker = `<!DOCTYPE html>\n<!-- Vibe Learning offline ${id} -->\n`;
  for (let n = 1; ; n++) {
    const file = name + (n === 1 ? '' : ` (${n})`) + '.html';
    const dest = path.join(out, file);
    if (fs.existsSync(dest)) {
      if (!fs.lstatSync(dest).isFile() || !fs.readFileSync(dest, 'utf8').startsWith(marker)) continue;
    }
    const tmp = dest + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, marker + '<html lang="zh-CN"><meta charset="utf-8">\n' + body + '\n</html>', { flag:'wx' });
    fs.renameSync(tmp, dest);
    return file;
  }
}

const rows = [];
for (const {slug, title} of listTopics(root)) {
  const dir = path.join(root, slug, 'data', 'qa');
  if (!fs.existsSync(dir)) continue;
  const qa = fs.readdirSync(dir).filter(n => n.endsWith('.json'))
    .map(n => JSON.parse(fs.readFileSync(path.join(dir,n),'utf8')))
    .filter(q => q.id && Array.isArray(q.blocks) && q.blocks.length)
    .sort((a,b) => String(a.at).localeCompare(String(b.at)));
  if (!qa.length) continue;
  const vars = { __TITLE__:escapeHtml(title), __TOPIC_JSON__:embed({slug,title}), __OFFLINE_DATA__:embed({qa}) };
  const html = template.replace(/__TITLE__|__TOPIC_JSON__|__OFFLINE_DATA__/g, key => vars[key]);
  let name = title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,75).replace(/[. ]+$/, '') || slug;
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) || name==='离线目录') name = '_' + name;
  const file = save(name,slug,html);
  const count = qa.reduce((n,q) => n + q.blocks.filter(b => b.t==='view').length,0);
  rows.push(`<a href="${encodeURIComponent(file)}"><strong>${escapeHtml(title)}</strong><span>${qa.length} 条问答 · ${count} 张图</span></a>`);
}
const index = save('离线目录','index',`<meta name="viewport" content="width=device-width, initial-scale=1"><title>Vibe Learning 离线笔记</title>
<style>
  *{box-sizing:border-box} body{font:16px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#16202b;background:#f2f4f7;margin:auto;max-width:800px;padding:40px 20px}
  h1{font-size:26px;margin:0} p,span{font-size:14px;color:#516177}p{margin:6px 0 24px}
  a{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:17px 20px;background:white;color:inherit;text-decoration:none;border:1px solid #dae0e8;border-radius:12px;margin:10px 0}
  a:hover,a:focus-visible{color:#3045cd;border-color:currentColor}strong{font-weight:600}
</style><main><h1>Vibe Learning 离线笔记</h1><p>${rows.length} 个主题 · ${new Date().toLocaleString('zh-CN',{hour12:false})} 导出</p>${rows.join('\n')}</main>`);
console.log(`已保存 ${rows.length} 个主题到 ${out}`);
if (process.argv.includes('--open')) execFile('rundll32.exe', ['url.dll,FileProtocolHandler',path.join(out,index)], { windowsHide:true });
