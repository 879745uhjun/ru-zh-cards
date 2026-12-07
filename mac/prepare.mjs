#!/usr/bin/env node
/* 把仓库根目录的网页资源拷进 mac/www（Electron 打包时一起塞进 .app）
   用法：node mac/prepare.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const out = path.join(here, 'www');

const ROOT_FILES = /\.(html|css|js|webmanifest|ico|svg)$/i;
const SKIP_FILE = /^(check-site|build-|sweep|scan_|lt_test|make-)/i;
const SKIP_HTML = /^(preview-|account-demo|version-popup-demo|single\.html$)/i;
const DIRS = ['data', 'icons', 'sources'];

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, name.name);
    const dst = path.join(to, name.name);
    if (name.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

let count = 0;
for (const name of fs.readdirSync(root, { withFileTypes: true })) {
  if (!name.isFile()) continue;
  if (!ROOT_FILES.test(name.name)) continue;
  if (SKIP_FILE.test(name.name)) continue;
  if (SKIP_HTML.test(name.name)) continue;
  fs.copyFileSync(path.join(root, name.name), path.join(out, name.name));
  count++;
}

for (const dir of DIRS) {
  const src = path.join(root, dir);
  if (fs.existsSync(src)) copyDir(src, path.join(out, dir));
}

// 更新清单也带上，Electron 版后续做自动更新时用
const manifest = path.join(root, 'update.json');
if (fs.existsSync(manifest)) fs.copyFileSync(manifest, path.join(out, 'update.json'));

console.log('mac/www 准备完成：顶层文件 ' + count + ' 个，目录 ' + DIRS.join('/'));
