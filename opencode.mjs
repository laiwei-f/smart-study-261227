import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, execFile } from 'node:child_process';

// OpenCode Desktop updates install the CLI in a new versioned folder.
function findCLI() {
  if (process.env.APPDATA) {
    const root = path.join(process.env.APPDATA, 'ai.opencode.desktop', 'cli');
    if (fs.existsSync(root)) {
      const versions = fs.readdirSync(root).filter(v => /^\d+[.\d]+-x64$/.test(v));
      for (const v of versions.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) {
        const file = path.join(root, v, 'opencode-cli.exe');
        if (fs.existsSync(file)) return file;
      }
    }
  }
  return process.platform === 'win32' ? 'opencode.exe' : 'opencode';
}

export function startOpenCode({ prompt, cwd, tools, model, onDelta, onStatus }, errorCode) {
  const cli = findCLI();
  const agent = { learn: 'vl-tutor', research: 'vl-research', none: 'vl-text' }[tools] ?? 'vl-text';
  const env = { ...process.env };
  delete env.OPENCODE_SESSION_ID;
  const options = { cwd, env, windowsHide: true };
  const args = ['run', '--archived', '--format', 'json', '--agent', agent];
  if (typeof model === 'string' && model.trim()) args.push('--model', model.trim());
  args.push('--title', 'Vibe Learning');
  const child = spawn(cli, args, options);
  let text = '', stderr = '', sessionID, lastError, finished = false;
  const { promise: done, resolve } = Promise.withResolvers();
  function finish(result) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    resolve(result);
  }
  function kill(error = 'cancelled') {
    if (finished) return;
    finish({ error, text });
    if (sessionID) execFile(cli, ['api', 'post', `/api/session/${sessionID}/interrupt`], { ...options, timeout: 10000 }, () => {});
    child.kill();
  }
  const timer = setTimeout(() => kill('network'), 600000);
  child.on('error', e => finish({ error: e.code === 'ENOENT' ? 'no_cli' : 'upstream_error', message: e.message, text }));
  child.stdin.on('error', () => {});
  child.stdin.end(prompt);
  child.stderr.setEncoding('utf8').on('data', s => { stderr = (stderr + s).slice(-1000); });
  readline.createInterface({ input: child.stdout }).on('line', line => {
    if (finished) return;
    let e;
    try { e = JSON.parse(line); } catch { return; }
    if (/^ses_\w+$/.test(e.sessionID)) sessionID = e.sessionID;
    if (e.type === 'text' && typeof e.part?.text === 'string') {
      text += e.part.text;
      onDelta?.(e.part.text);
    } else if (e.type === 'tool_use' || e.type === 'retry') {
      text = '';
      onStatus?.(e.type === 'retry' ? '正在重新连接模型' : '正在查资料');
    } else if (e.type === 'error') {
      lastError = e.error?.message || e.error?.data?.message || 'OpenCode 请求失败';
    }
  });
  child.on('close', code => {
    if (!code && !lastError && text.trim()) return finish({ text, model: 'OpenCode' });
    const message = (lastError || stderr).trim().slice(-400);
    finish({ error: errorCode(message), message, text });
  });
  return { done, kill };
}

export function availableModels(cwd) {
  const cli = findCLI();
  return new Promise((resolve, reject) => {
    execFile(cli, ['models'], { cwd, windowsHide: true, timeout: 30000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout) => {
      if (error) {
        if (error.code === 'ENOENT') return resolve([]);
        return reject(error);
      }
      const models = [...new Set(stdout.split(/\r?\n/).map(s => s.trim()).filter(s => /^[\w.-]+\/.+/.test(s)))];
      resolve(models);
    });
  });
}
