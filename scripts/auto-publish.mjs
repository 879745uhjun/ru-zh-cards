#!/usr/bin/env node
/* 自动发布：把「已经升好版本」的改动推上线（不自己升版本、不改内容）
   判定门槛：距上次发布已经攒了 >= MIN_VERSIONS（默认 1）个版本才发
   用法补充：node scripts/auto-publish.mjs --min-versions 2   # 攒两版一起发

   用法：
     node scripts/auto-publish.mjs --check     # 只看该不该发
     node scripts/auto-publish.mjs             # 该发就发（构建 → 检查 → 推送 → Release → 对齐 web）
     node scripts/auto-publish.mjs --dry       # 走完构建与检查，不推
   退出码：0 成功/无事可做；3 检查失败；4 发布失败
*/
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = '879745uhjun/ru-zh-cards';
const args = new Set(process.argv.slice(2));
const CHECK_ONLY = args.has('--check');
const DRY = args.has('--dry');
// 攒够几个版本才发（默认 1 = 有新版就发；想批量可用 --min-versions 2）
const MIN_VERSIONS = (() => {
  const i = process.argv.indexOf('--min-versions');
  const n = i >= 0 ? parseInt(process.argv[i + 1], 10) : 1;
  return Number.isFinite(n) && n > 0 ? n : 1;
})();
const LOG_DIR = path.join(ROOT, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'auto-publish.log');

mkdirSync(LOG_DIR, { recursive: true });

function log(line) {
  const text = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + line;
  console.log(text);
  try { appendFileSync(LOG_FILE, text + '\n'); } catch (e) { /* ignore */ }
}

function out(obj, code = 0) {
  log(JSON.stringify(obj));
  process.exit(code);
}

function run(cmd, cmdArgs, opts) {
  return execFileSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...(opts || {}) });
}

function version() {
  const m = readFileSync(path.join(ROOT, 'data', 'versions.js'), 'utf8').match(/"current"\s*:\s*"([^"]+)"/);
  return m ? m[1] : '';
}
function webVersion() {
  const m = readFileSync(path.join(ROOT, 'data', 'deploy.js'), 'utf8').match(/"web"\s*:\s*"([^"]+)"/);
  return m ? m[1] : '';
}
function cmp(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

const local = version();
const web = webVersion();

function pendingVersions() {
  const src = readFileSync(path.join(ROOT, 'data', 'versions.js'), 'utf8');
  const list = [...src.matchAll(/"version"\s*:\s*"([^"]+)"/g)].map((m) => m[1]);
  return list.filter((v) => cmp(v, web) > 0).length;
}

const pending = pendingVersions();
const needsPublish = cmp(local, web) > 0 && pending >= MIN_VERSIONS;

log('检查：local=' + local + ' web=' + web + ' 待发版本=' + pending + '/' + MIN_VERSIONS +
  ' → ' + (needsPublish ? '该发' : (cmp(local, web) > 0 ? '继续攒' : '无事可做')));
if (CHECK_ONLY || !needsPublish) {
  out({ status: needsPublish ? 'ready' : (cmp(local, web) > 0 ? 'collecting' : 'up-to-date'),
        version: local, web, pending, minVersions: MIN_VERSIONS });
}

// 1) 构建 + 检查（任一失败就不发）
for (const step of ['build-version-data.js', 'build-single.js', 'build-update-manifest.js', 'check-site.js']) {
  try {
    const res = run(process.execPath, [step]);
    if (/FAIL/.test(res)) out({ status: 'check-failed', step }, 3);
    log('  ' + step + ' ok');
  } catch (err) {
    out({ status: 'step-failed', step, error: String(err.stderr || err.message).slice(-400) }, 3);
  }
}

// 2) 桌面版 + 安装包
try {
  run('cmd', ['/c', 'app-desktop\\build.cmd'], { stdio: 'ignore' });
  log('  桌面版构建 ok');
} catch (err) {
  out({ status: 'app-build-failed', error: String(err.stderr || err.message).slice(-400) }, 3);
}
try {
  run(process.execPath, ['app-desktop/installer/build-installer.mjs']);
  log('  安装包 ok');
} catch (err) {
  out({ status: 'installer-build-failed', error: String(err.stderr || err.message).slice(-400) }, 3);
}

if (DRY) out({ status: 'dry-run-ok', version: local });

// 3) 推送到 main
try {
  run(process.execPath, ['scripts/gh-publish.mjs', 'release: Beta v' + local + '（自动发布）']);
  log('  推送 ok');
} catch (err) {
  out({ status: 'push-failed', error: String(err.stderr || err.message).slice(-400) }, 4);
}

// 4) 等 Pages 生效
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let live = '';
for (let i = 0; i < 20; i++) {
  await sleep(15000);
  try {
    live = run('curl', ['-s', 'https://879745uhjun.github.io/ru-zh-cards/data/versions.js']);
    if (live.includes('"current": "' + local + '"')) break;
  } catch (e) { /* 网络抖动，继续等 */ }
}
log('  线上版本：' + (live.includes('"current": "' + local + '"') ? local + ' 已生效' : '还没生效（继续）'));

// 5) Release（已存在就跳过）
const setup = path.join(ROOT, 'app-desktop', 'dist', 'RuZhCards-Setup-' + local + '.exe');
const setupStable = path.join(ROOT, 'app-desktop', 'dist', 'RuZhCards-Setup.exe');
try {
  run(process.execPath, ['-e', "require('fs').copyFileSync(process.argv[1], process.argv[2])", setup, setupStable]);
} catch (err) { log('  固定名副本失败：' + err.message); }

try {
  run('gh', ['release', 'view', 'v' + local, '--repo', REPO]);
  log('  Release v' + local + ' 已存在，跳过');
} catch (err) {
  try {
    run('gh', ['release', 'create', 'v' + local, '--repo', REPO,
      '--title', '俄汉记忆卡 Beta v' + local,
      '--notes', '自动发布：Beta v' + local + '（详见 changelog.html）',
      setup, setupStable]);
    log('  Release v' + local + ' 已创建');
  } catch (err2) {
    out({ status: 'release-failed', error: String(err2.stderr || err2.message).slice(-400) }, 4);
  }
}

// 5.5) 安卓签名 APK（失败不阻断网页/桌面发布）
try {
  run(process.execPath, ['scripts/build-android-release.mjs']);
  log('  安卓 APK ok');
} catch (err) {
  log('  安卓 APK 跳过/失败（非致命）：' + String(err.stderr || err.message).slice(-300));
}

// 6) 对齐双端状态（web = current），再推一次
try {
  const deployPath = path.join(ROOT, 'data', 'deploy.js');
  let src = readFileSync(deployPath, 'utf8');
  src = src.replace(/("web"\s*:\s*")[^"]*(")/, '$1' + local + '$2');
  src = src.replace(/("webAt"\s*:\s*")[^"]*(")/, '$1' + new Date().toISOString().slice(0, 10) + '$2');
  writeFileSync(deployPath, src, 'utf8');
  run(process.execPath, ['build-version-data.js']);
  run(process.execPath, ['build-update-manifest.js']);
  run(process.execPath, ['scripts/gh-publish.mjs', 'chore(release): 双端状态对齐 v' + local]);
  log('  双端状态已对齐');
} catch (err) {
  out({ status: 'align-failed', error: String(err.stderr || err.message).slice(-400) }, 4);
}

out({ status: 'published', version: local });
