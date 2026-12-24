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
// 预计算计数：首页统计直接读 deploy.counts，不再预载三本书数据文件
try {
  const vm = require('vm');
  const loadWin = (file, name) => { const c = { window: {} }; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), c); return c.window[name]; };
  const gc = (B) => B && Array.isArray(B.units) ? B.units.reduce((s, u) => s + ((u.cards || []).length), 0) : 0;
  const counts = { words: 0, grammar: 0, translations: loadWin('data/translations-b3-data.js', 'RU_TRANSLATIONS_B3').items.length, books: {} };
  for (const key of ['b1', 'b2', 'b3']) {
    const suffix = key === 'b3' ? '' : key + '-';
    const prefix = key === 'b3' ? '' : key.toUpperCase() + '_';
    const words = loadWin('data/words-' + suffix + 'data.js', 'RU_WORDS_' + prefix + 'BOOK');
    const grammar = loadWin('data/grammar-' + suffix + 'data.js', 'GRAMMAR_' + prefix + 'BOOK');
    const questions = gc(grammar);
    counts.words += words.items.length;
    counts.grammar += questions;
    counts.books[key] = {
      lessons: Math.max(words.lessons.length, grammar.units.length),
      cards: words.items.length + questions + (key === 'b3' ? counts.translations : 0)
    };
  }
  deploy.counts = counts;
} catch (err) { /* 计数失败则首页回退实时求和 */ }
deploy.app = data.current;
deploy.appAt = versions[0].date || '';
fs.writeFileSync(deployPath,
  '/* 双端发布状态：app = 桌面应用最新打包版本，web = 线上（GitHub Pages）已发布版本。\n' +
  '   app 由 build-version-data.js 自动同步成当前版本；web 只在真正上线后手动或由发布方改。\n' +
  '   更新日志页面据此标注「本端是否有这条更新」。 */\n' +
  'window.RU_ZH_DEPLOY = ' + JSON.stringify(deploy, null, 2) + ';\n', 'utf8');
console.log('deploy app', deploy.app, 'web', deploy.web);
