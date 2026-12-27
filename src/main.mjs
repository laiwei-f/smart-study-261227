import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { serverCodeSignature } from './assets.mjs';
import { APP, BASE, CODE_FILES, IS_SEA, LOG_FILE, OLD_APPS, PORT, ROOT, SELF_ENTRY, SLUG } from './config.mjs';
import { startServer } from './server.mjs';

const CODE = serverCodeSignature(CODE_FILES);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function openBrowser(url) {
  if (process.env.VIBE_LEARNING_NO_OPEN) return;
  if (process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true }, () => {});
  } else {
    execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => {});
  }
}

async function status() {
  try {
    const r = await fetch(BASE + '/__vl', { signal: AbortSignal.timeout(800) });
    const j = await r.json();
    return j && (j.app === APP || OLD_APPS.includes(j.app)) ? j : 'other';
  } catch (e) {
    return e?.name === 'SyntaxError' ? 'other' : null;
  }
}

async function stop(quiet) {
  const st = await status();
  if (!st || st === 'other') {
    if (!quiet) console.log('服务没在运行。');
    return;
  }
  if (Number.isInteger(st.pid) && st.pid > 0) {
    try {
      process.kill(st.pid);
    } catch {
      /* 已经退出 */
    }
  }
  for (let i = 0; i < 30 && (await status()); i++) await sleep(100);
  if (!quiet) console.log('服务已关闭。');
}

async function openDesktopOrCli(slug) {
  if (slug && (!SLUG.test(slug) || !fs.existsSync(path.join(ROOT, slug, 'topic.json')))) {
    console.error(`没有这个学习项目：${path.join(ROOT, slug)}`);
    process.exit(1);
  }
  let st = await status();
  if (st === 'other') {
    console.error(`端口 ${PORT} 被别的程序占用了。可以用环境变量 VIBE_LEARNING_PORT 换一个端口。`);
    process.exit(1);
  }
  const url = BASE + '/' + (slug ? slug + '/' : '');

  // Double-clicked single-file EXE: run in foreground so closing the window exits cleanly.
  if (IS_SEA) {
    if (st) {
      openBrowser(url);
      console.log(`Vibe Learning 已在运行：${url}`);
      return;
    }
    startServer({
      onReady: () => {
        console.log('保持此窗口打开即可使用；关闭窗口或按 Ctrl+C 停止服务。');
        openBrowser(url);
      },
    });
    return;
  }

  if (st && (st.app !== APP || st.code !== CODE)) {
    await stop(true);
    st = null;
  }
  if (!st) {
    fs.mkdirSync(ROOT, { recursive: true });
    const log = fs.openSync(LOG_FILE, 'a');
    spawn(process.execPath, [SELF_ENTRY, 'run'], {
      detached: true,
      windowsHide: true,
      stdio: ['ignore', log, log],
    }).unref();
    for (let i = 0; i < 50 && !st; i++) {
      await sleep(100);
      st = await status();
    }
    if (!st || st === 'other') {
      console.error(`服务没能启动，看日志：${LOG_FILE}`);
      process.exit(1);
    }
  }
  openBrowser(url);
  console.log(`Vibe Learning：${url}`);
}

export async function main(argv = process.argv.slice(2)) {
  const cmd = argv[0] ?? '';
  if (cmd === 'run') startServer();
  else if (cmd === 'stop') await stop(false);
  else await openDesktopOrCli(cmd);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
