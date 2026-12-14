#!/usr/bin/env node
/* 版本发布前置：版本号统一递增（替代散落在临时目录的手工 bump 脚本）
   用法：node scripts/bump-version.mjs --version 2.9.57 --entry-file <changelog条目文本文件> [--dry]
   条目文件第一行是标题，其余行每行一条 bullet（自动加 <li>）。
   动作：全站 ?v= 与徽标同步、changelog 顶部插入新条目并更新当前版本行、
        sw.js CACHE 名、package.json version。--dry 只打印将改的文件不写入。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const get = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const VER = get('--version');
const ENTRY = get('--entry-file');
const DRY = args.includes('--dry');
if (!VER || !/^\d+\.\d+\.\d+$/.test(VER) || !ENTRY) {
  console.error('用法: node scripts/bump-version.mjs --version X.Y.Z --entry-file <txt> [--dry]');
  process.exit(2);
}
const versionsSrc = fs.readFileSync(path.join(ROOT, 'data/versions.js'), 'utf8');
const CUR = (versionsSrc.match(/"current"\s*:\s*"([\d.]+)"/) || [])[1];
if (!CUR) { console.error('无法从 data/versions.js 读当前版本'); process.exit(2); }
const [maj, min] = VER.split('.').map(Number);
const [cmaj, cmin] = CUR.split('.').map(Number);
if (maj < cmaj || (maj === cmaj && min < cmin)) { console.error(`目标版本 ${VER} 小于当前 ${CUR}`); process.exit(2); }
const entryLines = fs.readFileSync(ENTRY, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
if (entryLines.length < 2) { console.error('条目文件至少需要标题+1条bullet'); process.exit(2); }
const title = entryLines[0];
const bullets = entryLines.slice(1);
const entryHtml =
  '<section class="log-entry">\n' +
  '    <div class="log-entry-head">\n' +
  '      <span class="log-version">Beta v' + VER + '</span>\n' +
  '      <span class="log-date">' + new Date().toISOString().slice(0, 10) + '</span>\n' +
  '    </div>\n' +
  '    <h3 class="log-title">' + title + '</h3>\n' +
  '    <ul>\n' +
  bullets.map((b) => '      <li>' + b + '</li>\n').join('') +
  '    </ul>\n' +
  '  </section>\n\n  ';
const anchor = '<section class="log-entry">\n    <div class="log-entry-head">\n      <span class="log-version">Beta v' + CUR + '</span>';
const changed = [];
function put(rel, content) {
  const p = path.join(ROOT, rel);
  const old = fs.readFileSync(p, 'utf8');
  if (old !== content) { changed.push(rel); if (!DRY) fs.writeFileSync(p, content); }
}
for (const name of fs.readdirSync(ROOT)) {
  if (!name.endsWith('.html') || name === 'single.html') continue;
  const p = path.join(ROOT, name);
  let t = fs.readFileSync(p, 'utf8');
  if (name === 'changelog.html') t = t.replace(/\r\n/g, '\n');
  t = t.replace(/\?v=2\.\d+\.\d+/g, '?v=' + VER);
  if (name !== 'changelog.html') t = t.replace(/beta v2\.\d+\.\d+/gi, (m) => (m.startsWith('BETA') ? 'BETA v' + VER : 'Beta v' + VER));
  if (name === 'changelog.html') {
    if (!t.includes(anchor)) { console.error('changelog 找不到当前版本条目锚点'); process.exit(2); }
    t = t.replace('Beta v' + CUR + '</b>。</p>', 'Beta v' + VER + '</b>。</p>', 1);
    t = t.replace('<div class="log-current">Beta v' + CUR + '</div>', '<div class="log-current">Beta v' + VER + '</div>', 1);
    t = t.replace(anchor, entryHtml + anchor, 1);
  }
  put(name, t);
}
{
  const p = path.join(ROOT, 'sw.js');
  let t = fs.readFileSync(p, 'utf8');
  t = t.replace('ru-zh-cards-v' + CUR, 'ru-zh-cards-v' + VER);
  put('sw.js', t);
}
{
  const p = path.join(ROOT, 'package.json');
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  j.version = VER;
  put('package.json', JSON.stringify(j, null, 2) + '\n');
}
console.log((DRY ? '[dry] ' : '') + 'bump ' + CUR + ' -> ' + VER + '，将改 ' + changed.length + ' 个文件：');
for (const c of changed) console.log('  ' + c);
if (DRY) console.log('（dry-run，未写入）');
