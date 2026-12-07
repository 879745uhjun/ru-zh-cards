#!/usr/bin/env node
/* ===================================================================
   自动发布脚本 · 俄汉记忆卡

   发布节奏（用户 2026-12-08 更新：不用卡太死）：
   - 有改动就可以发，小的也单独发一个 patch 版本；
   - --min-items 默认 1（想批量发可以自己调高，例如 --min-items 3）；
   - --force 无视门槛立刻发。

   用法：
     node scripts/publish.mjs --check          # 只读：待发几条、够不够发布门槛
     node scripts/publish.mjs                  # 够门槛就发，不够就 deferred
     node scripts/publish.mjs --force          # 无视门槛，立刻发
     node scripts/publish.mjs --min-items 5    # 改门槛
     node scripts/publish.mjs --dry-run        # 走完构建与校验，不提交不推送

   退出码：0 成功/无事/未到门槛；2 不是 git 仓库（仅发布路径）；3 构建或校验失败；4 git 操作失败
   输出：最后一行 JSON，便于定时任务记录
   =================================================================== */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const value = (flag, fallback) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const CHECK_ONLY = has('--check');
const DRY_RUN = has('--dry-run');
const FORCE = has('--force');
const MIN_ITEMS = Math.max(1, parseInt(value('--min-items', '1'), 10) || 1);

function out(obj, code = 0) {
  console.log(JSON.stringify(obj));
  process.exit(code);
}

function git(list, allowFail = false) {
  try {
    return execFileSync('git', list, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return null;
    throw err;
  }
}

function node(script) {
  return execFileSync(process.execPath, [script], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function readVersion() {
  const src = readFileSync(join(ROOT, 'data', 'versions.js'), 'utf8');
  const m = src.match(/"current"\s*:\s*"([^"]+)"/);
  return m ? m[1] : '';
}

function readWebVersion() {
  const src = readFileSync(join(ROOT, 'data', 'deploy.js'), 'utf8');
  const m = src.match(/"web"\s*:\s*"([^"]+)"/);
  return m ? m[1] : '';
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function parts(v) {
  return String(v || '0').split('.').map((n) => parseInt(n, 10) || 0);
}
function compare(a, b) {
  const x = parts(a), y = parts(b), len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

// 待发条数 = 线上版本之后，changelog 里新增的条目数
function pendingItems(webVersion) {
  const html = readFileSync(join(ROOT, 'changelog.html'), 'utf8');
  const blocks = [...html.matchAll(/<section class="log-entry">([\s\S]*?)<\/section>/g)].map((m) => m[1]);
  let count = 0;
  for (const block of blocks) {
    const ver = block.match(/<span class="log-version">[^0-9]*([\d.]+)<\/span>/);
    if (!ver) continue;
    if (webVersion && compare(ver[1], webVersion) <= 0) continue;
    const items = block.match(/<ul>([\s\S]*?)<\/ul>/);
    count += items ? [...items[1].matchAll(/<li>/g)].length : 1;
  }
  return count;
}

function topChangelogItem() {
  const html = readFileSync(join(ROOT, 'changelog.html'), 'utf8');
  const entry = html.match(/<section class="log-entry">([\s\S]*?)<\/section>/);
  if (!entry) return '';
  const li = entry[1].match(/<li>([\s\S]*?)<\/li>/);
  if (!li) return '';
  return li[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

// ---------- 1. 现状 ----------
const version = readVersion();
if (!version) out({ status: 'no-version', hint: 'data/versions.js 里读不到 current' }, 3);
const web = readWebVersion();
const items = pendingItems(web);
const gitRepo = !!git(['rev-parse', '--is-inside-work-tree'], true);
const dirty = gitRepo ? git(['status', '--porcelain']) : '';
const pendingFiles = dirty ? dirty.split('\n').length : 0;
let ahead = 0;
const branch = gitRepo ? (git(['rev-parse', '--abbrev-ref', 'HEAD'], true) || 'HEAD') : '';
if (gitRepo) {
  const upstream = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], true);
  if (upstream) {
    const count = git(['rev-list', '--count', upstream + '..HEAD'], true);
    ahead = count ? parseInt(count, 10) : 0;
  }
}

const needPublish = FORCE || items >= MIN_ITEMS || ahead > 0;
const base = {
  version,
  webVersion: web || null,
  pendingItems: items,
  minItems: MIN_ITEMS,
  changedFiles: pendingFiles,
  commitsAhead: ahead,
  gitRepo
};

if (CHECK_ONLY) {
  out({
    ...base,
    status: needPublish ? 'ready' : (items || pendingFiles ? 'collecting' : 'up-to-date'),
    shouldPublish: needPublish
  });
}

// ---------- 2. 未到门槛：攒着 ----------
if (!needPublish) {
  out({ ...base, status: 'deferred', hint: '更新内容不足 ' + MIN_ITEMS + ' 条，继续攒；要立刻发用 --force' });
}

// ---------- 3. 发布需要 git ----------
if (!gitRepo) {
  out({ ...base, status: 'not-a-git-repo', hint: '这个目录没有 .git；走 GitHub API 发布的话请照 --check 的结论自行提交' }, 2);
}

// ---------- 4. 双端状态对齐 ----------
const deployPath = join(ROOT, 'data', 'deploy.js');
let deploySrc = readFileSync(deployPath, 'utf8');
deploySrc = deploySrc.replace(/("app"\s*:\s*")[^"]*(")/, `$1${version}$2`);
deploySrc = deploySrc.replace(/("web"\s*:\s*")[^"]*(")/, `$1${version}$2`);
deploySrc = deploySrc.replace(/("webAt"\s*:\s*")[^"]*(")/, `$1${today()}$2`);
writeFileSync(deployPath, deploySrc, 'utf8');

// ---------- 5. 构建 + 校验 ----------
for (const step of ['build-version-data.js', 'build-single.js', 'check-site.js']) {
  try {
    const log = node(step);
    if (/FAIL/.test(log)) {
      out({ ...base, status: 'check-failed', step, logTail: log.split('\n').slice(-8).join('\n') }, 3);
    }
  } catch (err) {
    out({ ...base, status: 'step-failed', step, error: String(err.stderr || err.stdout || err.message).slice(-800) }, 3);
  }
}

if (DRY_RUN) out({ ...base, status: 'dry-run-ok' });

// ---------- 6. 提交 + 推送 ----------
try {
  git(['add', '-A']);
  const title = topChangelogItem();
  git(['commit', '-m', `chore(release): v${version}` + (title ? ` · ${title}` : '')]);
} catch (err) {
  out({ ...base, status: 'commit-failed', error: String(err.stderr || err.message).slice(-500) }, 4);
}

if (!git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], true)) {
  out({ ...base, status: 'committed-not-pushed', hint: '当前分支没有上游，请先 git push -u origin <branch>' }, 4);
}

try {
  git(['push', 'origin', branch]);
} catch (err) {
  out({ ...base, status: 'push-failed', branch, error: String(err.stderr || err.message).slice(-500) }, 4);
}

out({ ...base, status: 'published' });
