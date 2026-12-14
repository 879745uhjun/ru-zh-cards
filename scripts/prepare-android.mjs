// 把网站文件拷到 android-www/ 供 Capacitor 打包（仿 mac/prepare.mjs 的整站同步思路）。
// 排除：sources/*.pdf（10MB，应用内链接改走线上，见 texts.js/app.js 的 isAppShell）、
//       single.html、docs/、app-desktop/、mac/、android/、scripts/、tests/、node_modules/、.github/。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'android-www');
const SKIP_DIRS = new Set(['android-www', 'android', 'app-desktop', 'mac', 'scripts', 'tests', 'docs', 'download', 'node_modules', '.github', '.git']);
const SKIP_FILES = new Set(['single.html', 'package.json', 'package-lock.json', 'capacitor.config.ts', 'check-site.js', 'shot-home.png', 'shot-words.png']);

function copyDir(src, dst, rel) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const r = rel ? rel + '/' + ent.name : ent.name;
    const s = path.join(src, ent.name), d = path.join(dst, ent.name);
    if (ent.isDirectory()) {
      if (SKIP_DIRS.has(ent.name)) continue;
      copyDir(s, d, r);
    } else if (ent.isFile()) {
      if (SKIP_FILES.has(ent.name)) continue;
      if (/^build-.*\.(js|py)$/i.test(ent.name)) continue;
      if (ent.name.toLowerCase().endsWith('.pdf')) continue; // 课文 PDF 走线上（sources/*.pdf）
      if (ent.name.startsWith('.')) continue;
      fs.copyFileSync(s, d);
    }
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
copyDir(ROOT, OUT, '');
let n = 0, bytes = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else { n++; bytes += fs.statSync(p).size; }
  }
})(OUT);
// 版本戳：versionName = web current，versionCode = major*10000+minor*100+patch（单调递增）
try {
  const verSrc = fs.readFileSync(path.join(ROOT, 'data/versions.js'), 'utf8');
  const m = verSrc.match(/"current"\s*:\s*"(\d+)\.(\d+)\.(\d+)"/);
  const bgPath = path.join(ROOT, 'android/app/build.gradle');
  if (m && fs.existsSync(bgPath)) {
    const code = (+m[1]) * 10000 + (+m[2]) * 100 + (+m[3]);
    let bg = fs.readFileSync(bgPath, 'utf8');
    bg = bg.replace(/versionCode\s+\d+/, 'versionCode ' + code);
    bg = bg.replace(/versionName\s+"[^"]*"/, 'versionName "' + m[1] + '.' + m[2] + '.' + m[3] + '"');
    fs.writeFileSync(bgPath, bg, 'utf8');
    console.log('android version stamp:', m[1] + '.' + m[2] + '.' + m[3], 'code', code);
  }
} catch (e) { console.log('version stamp skipped:', e.message); }
console.log('android-www ready:', n, 'files,', (bytes / 1024 / 1024).toFixed(1), 'MB');
