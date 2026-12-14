#!/usr/bin/env node
/* 打包桌面应用安装程序：RuZhCards-Setup-<版本>.exe
   1) 生成 update.json（自动更新清单）
   2) 把 app-desktop/dist/RuZhCards 压成 payload.zip
   3) 用 csc.exe 把 installer/Setup.cs + payload.zip 编成单一 exe

   用法：node app-desktop/installer/build-installer.mjs
*/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const root = path.resolve(app, '..');
const dist = path.join(app, 'dist', 'RuZhCards');
const outDir = path.join(app, 'dist');
const payload = path.join(here, 'payload.zip');
const setupSrc = path.join(here, 'Setup.cs');
const uninstallSrc = path.join(here, 'UninstallForm.cs');
const icon = path.join(app, 'app.ico');
const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';

function step(text) { console.log(text); }

if (!fs.existsSync(path.join(dist, 'RuZhCards.exe'))) {
  console.error('[ERROR] 找不到 app-desktop/dist/RuZhCards/RuZhCards.exe，请先跑 app-desktop\\build.cmd');
  process.exit(1);
}

step('[1/4] 生成 update.json …');
execFileSync(process.execPath, [path.join(root, 'build-update-manifest.js')], { cwd: root, stdio: 'inherit' });
fs.copyFileSync(path.join(root, 'update.json'), path.join(dist, 'www', 'update.json'));

step('[2/4] 打包 payload.zip …');
if (fs.existsSync(payload)) fs.unlinkSync(payload);
// 先拷到暂存区并剔除运行缓存与无关大文件：WebView2用户数据(EBWebView)、单文件页、安装截图、根构建脚本、docs
const stage = path.join(here, 'stage-payload');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(dist, stage, {
  recursive: true,
  filter: function (src) {
    const rel = path.relative(dist, src);
    if (!rel) return true;
    const parts = rel.split(path.sep);
    const base = parts[parts.length - 1];
    if (parts.some(function (p) { return /\.exe\.WebView2$/i.test(p) || p === 'EBWebView'; })) return false;
    if (base === 'single.html' || /^shot-.*\.png$/i.test(base)) return false;
    if (parts[0] === 'www' && /^build-.*\.(js|py)$/i.test(base)) return false;
    if (parts[0] === 'www' && base === 'check-site.js') return false;
    if (parts[0] === 'www' && parts[1] === 'docs') return false;
    return true;
  }
});
execFileSync('powershell', [
  '-NoProfile', '-Command',
  'Compress-Archive -Path ' + JSON.stringify(path.join(stage, '*')) +
  ' -DestinationPath ' + JSON.stringify(payload) + ' -CompressionLevel Optimal -Force'
], { stdio: 'inherit' });
fs.rmSync(stage, { recursive: true, force: true });
if (!fs.existsSync(payload)) {
  console.error('[ERROR] 打包失败');
  process.exit(1);
}

step('[3/4] 读取版本 …');
const versionsSrc = fs.readFileSync(path.join(dist, 'www', 'data', 'versions.js'), 'utf8');
const versionMatch = versionsSrc.match(/"current"\s*:\s*"([^"]+)"/);
const version = versionMatch ? versionMatch[1] : '0.0.0';
console.log('    version = ' + version);

step('[4/4] 编译安装程序 …');
const setupExe = path.join(outDir, 'RuZhCards-Setup-' + version + '.exe');
execFileSync(csc, [
  '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+',
  '/out:' + setupExe,
  '/win32icon:' + icon,
  '/resource:' + payload + ',payload.zip',
  '/r:System.dll', '/r:System.Core.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll',
  '/r:System.IO.Compression.dll', '/r:System.IO.Compression.FileSystem.dll', '/r:System.Management.dll',
  setupSrc,
  uninstallSrc
], { stdio: 'inherit' });

const size = fs.statSync(setupExe).size;
console.log('');
console.log('  安装程序 : ' + setupExe);
console.log('  版本     : ' + version);
console.log('  大小     : ' + (size / 1024 / 1024).toFixed(1) + ' MB');
console.log('');
console.log('  用法：');
console.log('    "' + setupExe + '"                  安装（问是否立即打开）');
console.log('    "' + setupExe + '" --silent         静默安装到 %LOCALAPPDATA%\\Programs\\RuZhCards');
console.log('    "' + setupExe + '" --dir=D:\\SomeDir  装到指定目录');
console.log('    "' + setupExe + '" --uninstall      卸载');
