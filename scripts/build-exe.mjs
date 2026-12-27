import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const IS_WIN = process.platform === 'win32';
const BUNDLE_ONLY = process.argv.includes('--bundle-only');
const SKIP_ICON = process.argv.includes('--no-icon');
const EXE_NAME = IS_WIN ? 'VibeLearning.exe' : 'vibe-learning';
const OUT_BIN = path.join(DIST, EXE_NAME);
const SEA_CONFIG = path.join(DIST, 'sea-config.json');
const SEA_BLOB = path.join(DIST, 'sea-prep.blob');
const ICON_PATH = path.join(ROOT, 'vibe-learning.ico');
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const ESBUILD_BIN = path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild');
const POSTJECT_CLI = path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js');
const RCEDIT_ENTRY = path.join(ROOT, 'node_modules', 'rcedit', 'lib', 'index.js');

function run(cmd, args, opts = {}) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: ROOT, stdio: 'inherit', ...opts });
}

function runTool(localJsPath, pkgSpec, args) {
  if (fs.existsSync(localJsPath)) {
    run(process.execPath, [localJsPath, ...args]);
    return;
  }
  const npmCmd = IS_WIN ? 'npm.cmd' : 'npm';
  run(npmCmd, ['exec', '--yes', `--package=${pkgSpec}`, '--', pkgSpec.split('@')[0], ...args], { shell: IS_WIN });
}

function collectVendorFiles(dir, rel = 'vendor') {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    const key = `${rel}/${entry.name}`.replace(/\\/g, '/');
    if (entry.isDirectory()) {
      Object.assign(out, collectVendorFiles(full, key));
    } else if (entry.isFile()) {
      out[key] = path.relative(ROOT, full).replace(/\\/g, '/');
    }
  }
  return out;
}

function buildAssetsMap() {
  const assets = {};
  for (const name of ['home.html', 'template.html', 'answer-spec.md', 'topic-spec.md', 'LICENSE']) {
    if (fs.existsSync(path.join(ROOT, name))) {
      assets[name] = name;
    }
  }
  Object.assign(assets, collectVendorFiles(path.join(ROOT, 'vendor')));
  Object.assign(assets, collectVendorFiles(path.join(ROOT, 'src', 'ui'), 'src/ui'));
  return assets;
}

function findSigntool() {
  const roots = [
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Windows Kits', '10', 'bin'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Windows Kits', '10', 'bin'),
  ].filter(Boolean);
  for (const base of roots) {
    if (!fs.existsSync(base)) continue;
    const versions = fs.readdirSync(base).filter((v) => /^\d+\.\d+/.test(v)).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
    for (const v of versions) {
      const candidate = path.join(base, v, 'x64', 'signtool.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return 'signtool';
}

function tryRemoveWindowsSignature(target) {
  const signtool = findSigntool();
  try {
    execFileSync(signtool, ['remove', '/s', target], { stdio: 'inherit' });
  } catch {
    console.log('signtool 未找到或无签名可移除，继续打包。');
  }
}

async function tryApplyWindowsIcon(target) {
  if (!IS_WIN || SKIP_ICON || !fs.existsSync(ICON_PATH)) return;
  if (!fs.existsSync(RCEDIT_ENTRY)) {
    console.log('未安装 rcedit，跳过图标嵌入（如需图标请执行 npm install --no-save rcedit@5.0.2）。');
    return;
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = String(pkg.version || '1.0.0').replace(/[^\d.]/g, '') || '1.0.0';
  const { rcedit } = await import(pathToFileURL(RCEDIT_ENTRY).href);
  console.log(`正在写入图标与版本信息：${path.relative(ROOT, ICON_PATH)} (v${version})`);
  await rcedit(target, {
    icon: ICON_PATH,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: 'Vibe Learning',
      FileDescription: 'Vibe Learning - Visual AI Study Companion',
    },
  });
}

async function main() {
  const [major] = process.versions.node.split('.').map(Number);
  if (major < 22) {
    throw new Error(`需要 Node.js 22+ 才能生成 SEA 单文件可执行程序，当前版本：${process.versions.node}`);
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  console.log('1/4 打包服务端代码为单个 CommonJS 文件...');
  runTool(ESBUILD_BIN, 'esbuild@0.25.0', [
    'src/main.mjs',
    '--bundle',
    '--platform=node',
    '--target=node22',
    '--format=cjs',
    '--log-override:empty-import-meta=silent',
    '--outfile=dist/server.cjs',
  ]);

  console.log('2/4 生成 Node SEA 资源配置并构建 blob...');
  const assets = buildAssetsMap();
  console.log(`已收集 ${Object.keys(assets).length} 个内嵌资源文件。`);
  const seaConfig = {
    main: 'dist/server.cjs',
    output: 'dist/sea-prep.blob',
    disableExperimentalSEAWarning: true,
    useSnapshot: false,
    useCodeCache: true,
    assets,
  };
  fs.writeFileSync(SEA_CONFIG, JSON.stringify(seaConfig, null, 2) + '\n');
  run(process.execPath, ['--experimental-sea-config', 'dist/sea-config.json']);

  if (BUNDLE_ONLY) {
    console.log('已完成 --bundle-only 验证：dist/server.cjs 与 dist/sea-prep.blob 已生成。');
    return;
  }

  console.log(`3/4 复制 Node 运行时到 ${path.relative(ROOT, OUT_BIN)}...`);
  fs.copyFileSync(process.execPath, OUT_BIN);
  if (!IS_WIN) fs.chmodSync(OUT_BIN, 0o755);

  if (IS_WIN) {
    tryRemoveWindowsSignature(OUT_BIN);
    await tryApplyWindowsIcon(OUT_BIN);
  }

  console.log('4/4 使用 postject 注入 SEA blob...');
  const postjectArgs = [
    OUT_BIN,
    'NODE_SEA_BLOB',
    SEA_BLOB,
    '--sentinel-fuse',
    SEA_FUSE,
    '--overwrite',
  ];
  if (process.platform === 'darwin') postjectArgs.push('--macho-segment-name', 'NODE_SEA');
  runTool(POSTJECT_CLI, 'postject@1.0.0-alpha.6', postjectArgs);

  const stat = fs.statSync(OUT_BIN);
  console.log(`完成：${OUT_BIN} (${(stat.size / (1024 * 1024)).toFixed(1)} MB)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
