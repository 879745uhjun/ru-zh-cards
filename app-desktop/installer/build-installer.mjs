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
execFileSync('powershell', [
  '-NoProfile', '-Command',
  'Compress-Archive -Path ' + JSON.stringify(path.join(dist, '*')) +
  ' -DestinationPath ' + JSON.stringify(payload) + ' -CompressionLevel Optimal -Force'
], { stdio: 'inherit' });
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
