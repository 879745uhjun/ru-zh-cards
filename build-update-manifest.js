#!/usr/bin/env node
/* 生成应用端自动更新清单 update.json
   - 只收录「桌面应用真正需要的网页资源」，不含 single.html / 预览页 / 构建脚本
   - 每个文件带 size + sha1，应用端只下载 sha1 变了的文件（sources 里的大 PDF 通常不会重下）
   - version 取 data/versions.js 的 current

   用法：node build-update-manifest.js [base]
   base 默认 https://879745uhjun.github.io/ru-zh-cards/
*/
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const base = path.resolve(__dirname);
const baseUrl = (process.argv[2] || 'https://879745uhjun.github.io/ru-zh-cards/').replace(/\/?$/, '/');

const INCLUDE_DIRS = ['data', 'icons'];   // sources/ 里的 PDF 走线上，不进应用包/更新清单
const INCLUDE_EXT = ['.html', '.css', '.js', '.webmanifest', '.ico', '.svg', '.png', '.pdf', '.json'];
const SKIP_FILES = new Set([
  'single.html',
  'account-demo.html',
  'version-popup-demo.html',
  'update.json',
  'check-site.js',
  'build-single.js',
  'build-version-data.js',
  'build-update-manifest.js',
  'build-sources.js',
  'build-text-index.js',
  'sweep.js'
]);
const SKIP_PREFIX = ['preview-', '俄汉记忆卡-单文件版'];

function shouldSkip(name) {
  if (SKIP_FILES.has(name)) return true;
  return SKIP_PREFIX.some((p) => name.startsWith(p));
}

function sha1(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

const files = [];
function walk(rel) {
  const abs = path.join(base, rel);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    fs.readdirSync(abs).forEach((name) => walk(rel ? rel + '/' + name : name));
    return;
  }
  const name = path.basename(rel);
  if (shouldSkip(name)) return;
  if (!INCLUDE_EXT.includes(path.extname(rel).toLowerCase())) return;
  if (!rel) return;
  files.push({ path: rel.replace(/\\/g, '/'), size: stat.size, sha1: sha1(abs) });
}

// 顶层文件
fs.readdirSync(base).forEach((name) => {
  const abs = path.join(base, name);
  if (!fs.statSync(abs).isFile()) return;
  const rel = name;
  if (shouldSkip(name)) return;
  if (!INCLUDE_EXT.includes(path.extname(rel).toLowerCase())) return;
  files.push({ path: rel, size: fs.statSync(abs).size, sha1: sha1(abs) });
});
// 目录
INCLUDE_DIRS.forEach((dir) => {
  if (fs.existsSync(path.join(base, dir))) walk(dir);
});

files.sort((a, b) => a.path.localeCompare(b.path));

const versionsSrc = fs.readFileSync(path.join(base, 'data', 'versions.js'), 'utf8');
const versionMatch = versionsSrc.match(/"current"\s*:\s*"([^"]+)"/);
const version = versionMatch ? versionMatch[1] : '0.0.0';

const manifest = {
  version,
  generatedAt: new Date().toISOString(),
  base: baseUrl,
  fileCount: files.length,
  totalSize: files.reduce((n, f) => n + f.size, 0),
  files
};
fs.writeFileSync(path.join(base, 'update.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log('manifest version', version, '| files', manifest.fileCount, '| size', Math.round(manifest.totalSize / 1024), 'KB');
