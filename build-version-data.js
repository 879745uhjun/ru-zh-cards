const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, 'changelog.html'), 'utf8');
const blocks = [...html.matchAll(/<section class="log-entry">([\s\S]*?)<\/section>/g)].map(m => m[1]);
const versions = [];
for (const block of blocks) {
  const label = block.match(/<span class="log-version">([^<]+)<\/span>/);
  const date = block.match(/<span class="log-date">([^<]+)<\/span>/);
  if (!label || !/^Beta\s+v/i.test(label[1])) continue;
  const versionMatch = label[1].match(/v([\d.]+)/i);
  if (!versionMatch) continue;
  const list = block.match(/<ul>([\s\S]*?)<\/ul>/);
  const items = list ? [...list[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(item =>
    item[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()
  ) : [];
  versions.push({
    version: versionMatch[1],
    label: label[1].replace(/\s+/g, ' ').trim(),
    date: date ? date[1].trim() : '',
    items
  });
}
if (!versions.length) throw new Error('No Beta versions found in changelog.html');
const data = { current: versions[0].version, versions };
fs.writeFileSync(path.join(__dirname, 'data', 'versions.js'),
  'window.RU_ZH_VERSIONS = ' + JSON.stringify(data, null, 2) + ';\n', 'utf8');
console.log('versions', versions.length, 'current', data.current);

// ---- 双端发布状态：app 跟着当前版本走，web 只有真正上线才改 ----
const deployPath = path.join(__dirname, 'data', 'deploy.js');
let deploy = { app: data.current, web: data.current, appAt: versions[0].date || '', webAt: '' };
try {
  const prev = fs.readFileSync(deployPath, 'utf8');
  const pick = (key) => {
    const m = prev.match(new RegExp(key + '"?\\s*:\\s*["\']?([^"\',\\s}]+)'));
    return m ? m[1] : '';
  };
  deploy.web = pick('web') || data.current;
  deploy.webAt = pick('webAt') || '';
} catch (err) { /* 首次生成 */ }
deploy.app = data.current;
deploy.appAt = versions[0].date || '';
fs.writeFileSync(deployPath,
  '/* 双端发布状态：app = 桌面应用最新打包版本，web = 线上（GitHub Pages）已发布版本。\n' +
  '   app 由 build-version-data.js 自动同步成当前版本；web 只在真正上线后手动或由发布方改。\n' +
  '   更新日志页面据此标注「本端是否有这条更新」。 */\n' +
  'window.RU_ZH_DEPLOY = ' + JSON.stringify(deploy, null, 2) + ';\n', 'utf8');
console.log('deploy app', deploy.app, 'web', deploy.web);
