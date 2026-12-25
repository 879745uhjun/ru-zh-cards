#!/usr/bin/env node
/* 用 GitHub API 发布工作树（这台机器连不上 github.com 的 git 端口，但 gh api 可用）
   - 与远端逐个文件比对 git blob 哈希，只上传有变化的文件
   - 支持新增 / 修改 / 删除
   用法：node scripts/gh-publish.mjs "commit message"   [--dry]
   依赖：gh CLI 已登录（gh auth status）
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = '879745uhjun';
const REPO = 'ru-zh-cards';
const BRANCH = 'main';
const message = process.argv[2] || 'release: update';
const dry = process.argv.includes('--dry');

// 只发布「网站本体 + 桌面壳源码」；设计稿、OCR 中间产物、构建产物都不进仓库
const TOP_FILE = /^[^/]+\.(html|css|js|json|webmanifest|ico|svg|md)$/i;
const TOP_SKIP = /^(preview-|account-demo|version-popup-demo|俄汉记忆卡-单文件版|Yaka-单文件版)/i;
// 构建/检查脚本本来就在仓库里（CI 要用），不能跳过
const TOP_SKIP_FILE = /^(sweep)/i;
const ALLOW_DIRS = ['data', 'icons', 'sources', 'tests', 'scripts', 'docs', '.github', 'app-desktop', 'mac', 'download'];
// drafts/ 是本地草稿，不发布（例如还没上线的新首页）
const SKIP_PATHS = [
  /^app-desktop\/dist\//,
  /^app-desktop\/tmp/,
  /\.WebView2/,
  /^app-desktop\/installer\/payload\.zip$/,
  /\.lnk$/,
  /^mac\/www\//,
  /^mac\/node_modules\//,
  /^mac\/dist\//,
  /^data\/window\.txt$/,
  /^package-lock\.json$/,
  /\.log$/
];

function allowed(rel) {
  if (SKIP_PATHS.some((re) => re.test(rel))) return false;
  if (rel.indexOf('/') === -1) {
    return (TOP_FILE.test(rel) || rel === 'build-texts-b12.py') && !TOP_SKIP.test(rel) && !TOP_SKIP_FILE.test(rel);
  }
  const top = rel.split('/')[0];
  return ALLOW_DIRS.indexOf(top) !== -1;
}

function gh(args, input) {
  // 这台机器到 api.github.com 偶尔 TLS 握手超时，重试几次
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const out = execFileSync('gh', args, {
        cwd: ROOT,
        input: input === undefined ? undefined : JSON.stringify(input),
        encoding: 'utf8',
        maxBuffer: 512 * 1024 * 1024
      });
      return out ? JSON.parse(out) : null;
    } catch (err) {
      lastError = err;
      const msg = String((err && (err.stderr || err.message)) || '');
      const retriable = /TLS handshake timeout|i\/o timeout|connection reset|EOF|502|503|504/i.test(msg);
      if (!retriable || attempt === 3) throw err;
      console.log('  gh 调用失败（第 ' + attempt + ' 次），5 秒后重试：' + msg.trim().slice(0, 80));
      execFileSync(process.execPath, ['-e', 'setTimeout(()=>{},5000)']);
    }
  }
  throw lastError;
}

function gitBlobSha(buffer) {
  const header = Buffer.from('blob ' + buffer.length + '\0', 'utf8');
  return crypto.createHash('sha1').update(Buffer.concat([header, buffer])).digest('hex');
}

function walk(dir, rel, acc) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const relPath = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (!rel && ALLOW_DIRS.indexOf(entry.name) === -1) continue;
      if (rel && SKIP_PATHS.some((re) => re.test(relPath + '/'))) continue;
      walk(abs, relPath, acc);
    } else if (entry.isFile()) {
      if (!allowed(relPath)) continue;
      acc.push({ rel: relPath, abs });
    }
  }
  return acc;
}

const local = walk(ROOT, '', []);
console.log('本地文件 ' + local.length + ' 个');

const ref = gh(['api', 'repos/' + OWNER + '/' + REPO + '/git/ref/heads/' + BRANCH]);
const headSha = ref.object.sha;
const headCommit = gh(['api', 'repos/' + OWNER + '/' + REPO + '/git/commits/' + headSha]);
const baseTree = headCommit.tree.sha;
const remoteTree = gh(['api', 'repos/' + OWNER + '/' + REPO + '/git/trees/' + baseTree + '?recursive=1']);
const remote = new Map();
for (const item of remoteTree.tree) {
  if (item.type === 'blob') remote.set(item.path, item.sha);
}
console.log('远端文件 ' + remote.size + ' 个，HEAD ' + headSha.slice(0, 7));

const localMap = new Map();
const toUpload = [];
for (const file of local) {
  const buf = fs.readFileSync(file.abs);
  const sha = gitBlobSha(buf);
  localMap.set(file.rel, sha);
  if (remote.get(file.rel) !== sha) toUpload.push({ rel: file.rel, buf, sha });
}
const toDelete = [...remote.keys()].filter(function (p) {
  return !fs.existsSync(path.join(ROOT, p));
});

console.log('待上传 ' + toUpload.length + ' 个，待删除 ' + toDelete.length + ' 个');
toUpload.forEach((f) => console.log('  + ' + f.rel));
toDelete.forEach((p) => console.log('  - ' + p));
if (dry) process.exit(0);
if (!toUpload.length && !toDelete.length) {
  console.log('没有变化，退出');
  process.exit(0);
}

const treeEntries = [];
for (const file of toUpload) {
  const blob = gh(
    ['api', '--method', 'POST', 'repos/' + OWNER + '/' + REPO + '/git/blobs',
      '--input', '-'],
    { content: file.buf.toString('base64'), encoding: 'base64' }
  );
  treeEntries.push({ path: file.rel, mode: '100644', type: 'blob', sha: blob.sha });
}
for (const p of toDelete) {
  treeEntries.push({ path: p, mode: '100644', type: 'blob', sha: null });
}

const newTree = gh(
  ['api', '--method', 'POST', 'repos/' + OWNER + '/' + REPO + '/git/trees', '--input', '-'],
  { base_tree: baseTree, tree: treeEntries }
);
const commit = gh(
  ['api', '--method', 'POST', 'repos/' + OWNER + '/' + REPO + '/git/commits', '--input', '-'],
  { message, tree: newTree.sha, parents: [headSha] }
);
gh(
  ['api', '--method', 'PATCH', 'repos/' + OWNER + '/' + REPO + '/git/refs/heads/' + BRANCH, '--input', '-'],
  { sha: commit.sha, force: false }
);
console.log('已推送 commit ' + commit.sha);
console.log('https://github.com/' + OWNER + '/' + REPO + '/commit/' + commit.sha);
