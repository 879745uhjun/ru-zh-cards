const fs = require('fs');
const vm = require('vm');
const path = require('path');

const base = __dirname;
let failures = 0;
function check(name, condition, detail) {
  if (condition) { console.log('PASS ' + name); }
  else { failures++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function load(file, name) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(base, file), 'utf8'), sandbox, { filename: file });
  return sandbox.window[name];
}

// The lock records counts for the content revision independently of search updates.
const { inventory } = require('./korpus.lock.json');
const LESSONS = Array.from({ length: 10 }, (_, i) => {
  const n = i + 1;
  const file = n === 4 ? 'deck.js' : 'lesson' + n + '.js';
  const key = n === 4 ? 'RU_ZH_DECK' : 'RU_ZH_LESSON' + n;
  return { id: 'lesson' + n, file: 'data/' + file, key, cards: inventory.lessonCards[file] };
});
for (const [file, count] of Object.entries(inventory.lessonCards)) {
  const name = file.slice(0, -3).toUpperCase();
  if (!LESSONS.some(item => item.file === 'data/' + file)) {
    check(file + ' ' + count + ' 张', load('data/' + file, 'RU_ZH_' + name).cards.length === count);
  }
}

const decks = [];
LESSONS.forEach(function (item) {
  const data = load(item.file, item.key);
  check(item.id + ' 可加载', !!data && Array.isArray(data.cards), item.file);
  if (data && Array.isArray(data.cards)) {
    data.id = item.id;
    decks.push(data);
    check(item.id + ' ' + item.cards + ' 张', data.cards.length === item.cards, String(data.cards.length));
    check(item.id + ' 有标题', !!String(data.title || '').trim(), item.file);
  }
});

const expectedTotal = LESSONS.reduce(function (n, item) { return n + item.cards; }, 0);
const total = decks.reduce(function (sum, deck) { return sum + deck.cards.length; }, 0);
check('课程数 ' + LESSONS.length, decks.length === LESSONS.length, String(decks.length));
check('总卡数 ' + expectedTotal, total === expectedTotal, String(total));
check('没有 plan 课程', decks.every(function (deck) { return deck.id !== 'plan'; }));
check('课程 id 不重复', new Set(decks.map(function (d) { return d.id; })).size === decks.length);
check('每张卡有 ru 和 zh', decks.every(function (deck) {
  return deck.cards.every(function (card) { return String(card.ru || '').trim() && String(card.zh || '').trim(); });
}));
check('同义卡已合并', decks.reduce(function (n, deck) {
  return n + deck.cards.filter(function (card) { return Array.isArray(card.ruVariants) && card.ruVariants.length; }).length;
}, 0) >= 4);

// 脏写守卫：任何源码文件被写成极小内容都直接失败
const GUARD_JS = ['app.js', 'unit.js', 'plan.js', 'sources.js', 'texts.js', 'global-search.js',
  'version-update.js', 'pwa.js', 'sw.js', 'check-site.js', 'build-sources.js', 'build-single.js', 'build-version-data.js',
  'app-rail.js', 'words-page.js', 'grammar-page.js', 'tango-audio.js'];
GUARD_JS.forEach(function (file) {
  const size = fs.statSync(path.join(base, file)).size;
  check(file + ' 未被写坏', size > 200, size + 'B');
});
const GUARD_HTML = ['index.html', 'book.html', 'unit.html', 'plan.html', 'sources.html', 'texts.html',
  'changelog.html', 'download.html', 'single.html', 'modules.html', 'home.html', 'words.html', 'grammar.html'];
GUARD_HTML.forEach(function (file) {
  const source = fs.readFileSync(path.join(base, file), 'utf8');
  check(file + ' 未被写坏', source.length > 400 && /<!doctype html>/i.test(source), source.length + 'B');
});
const GUARD_DATA = ['data/deck.js', 'data/lesson1.js', 'data/lesson2.js', 'data/lesson3.js', 'data/lesson5.js',
  'data/lesson6.js', 'data/lesson7.js', 'data/lesson8.js', 'data/lesson9.js', 'data/lesson10.js', 'data/sources.js', 'data/lemmas.js', 'data/versions.js', 'data/extra-texts.js', 'data/text-search.js', 'data/text-search-b1.js', 'data/text-search-b2.js', 'data/korpus-search.js', 'data/usage-forms.js', 'data/decks-source.js', 'data/words-data.js', 'data/words-b1-data.js', 'data/words-b2-data.js', 'data/word-forms.js', 'data/grammar-data.js', 'data/grammar-b2-data.js', 'data/grammar-b1-data.js'];
GUARD_DATA.forEach(function (file) {
  const source = fs.readFileSync(path.join(base, file), 'utf8');
  check(file + ' 未被写坏', source.length > 200 && source.indexOf('window.') !== -1, source.length + 'B');
});

const sourceSandbox = { window: {} };
vm.createContext(sourceSandbox);
vm.runInContext(fs.readFileSync(path.join(base, 'data/sources.js'), 'utf8'), sourceSandbox, { filename: 'data/sources.js' });
const sources = sourceSandbox.window.RU_ZH_SOURCES || {};
const sourceTexts = sourceSandbox.window.RU_ZH_SOURCE_TEXTS || {};
const sourceKeys = Object.keys(sources);
check('来源至少 150 个键', sourceKeys.length >= 150, String(sourceKeys.length));
check('15 篇全文各存一份', Object.keys(sourceTexts).length === 15, String(Object.keys(sourceTexts).length));
check('来源全文无 Привёт', !JSON.stringify(sourceTexts).includes('Привёт'));
check('来源全文无 хотёл', !JSON.stringify(sourceTexts).includes('хотёл'));
check('来源全文无 °®©™• 等符号', !/[°®©™•|]/.test(JSON.stringify(sourceTexts)));
check('来源引文无 °®©™• 等符号', !/[°®©™•|]/.test(JSON.stringify(sources)));

const sections = {};
Object.values(sources).forEach(function (list) {
  (list || []).forEach(function (source) {
    sections[[source.unit, source.kind, source.number].join('|')] = source;
  });
});
check('15 篇对话/课文（至少 14 篇有卡片来源）', Object.keys(sections).length >= 14, String(Object.keys(sections).length));

const extraSandbox = { window: {} };
vm.createContext(extraSandbox);
vm.runInContext(fs.readFileSync(path.join(base, 'data/extra-texts.js'), 'utf8'), extraSandbox, { filename: 'data/extra-texts.js' });
const extra = extraSandbox.window.RU_ZH_EXTRA_TEXTS || {};
const extraSections = Array.isArray(extra.sections) ? extra.sections : [];
const extraTexts = extra.texts || {};
check('第 6–12 课文本 21 篇', extraSections.length === 21, String(extraSections.length));
check('新增文本都有正文', extraSections.every(function (s) {
  return String(extraTexts[s.id] || '').trim().length > 100;
}));
check('对话文本每行以 — 开头', extraSections.filter(function (s) { return s.kind === '对话'; }).every(function (s) {
  return String(extraTexts[s.id] || '').split('\n').filter(Boolean).every(function (line) {
    return line.trim().indexOf('—') === 0;
  });
}));
const baseSections = Array.isArray(sourceSandbox.window.RU_ZH_SOURCE_SECTIONS) ? sourceSandbox.window.RU_ZH_SOURCE_SECTIONS : [];
check('原文区块 15 篇', baseSections.length === 15, String(baseSections.length));
check('文本库总篇数 36', baseSections.length + extraSections.length === 36,
  String(baseSections.length + extraSections.length));

for (const book of [1, 2, 3]) {
  const suffix = book === 3 ? '' : '-b' + book;
  const index = load('data/text-search' + suffix + '.js', 'RU_ZH_TEXT_SEARCH' + (book === 3 ? '' : '_B' + book));
  const passages = book === 3 ? baseSections.concat(extraSections) : load('data/texts-b' + book + '-data.js', 'RU_ZH_TEXTS_B' + book + '_SECTIONS');
  const ids = new Set(index.sections.map(s => s.id));
  check('书' + book + ' 搜索索引覆盖全部课文', ids.size === passages.length && passages.every(s => ids.has(s.id)));
  check('书' + book + ' 搜索索引含中文释义', index.sections.some(s => s.zh.length > 0));
  check('书' + book + ' 词形还原', index.forms['шел'].includes('идти.VERB') && index.sections.every(s => Array.isArray(s.lemmas)));
}
check('文本页有搜索框', fs.readFileSync(path.join(base, 'texts.html'), 'utf8').includes('id="textSearch"'));

const versionsSandbox = { window: {} };
vm.createContext(versionsSandbox);
vm.runInContext(fs.readFileSync(path.join(base, 'data/versions.js'), 'utf8'), versionsSandbox, { filename: 'data/versions.js' });
const versions = versionsSandbox.window.RU_ZH_VERSIONS || {};
check('版本数据有 current', !!versions.current, String(versions.current));
check('版本数据至少 3 个版本', Array.isArray(versions.versions) && versions.versions.length >= 3);
check('版本条目都有 items', (versions.versions || []).every(function (v) {
  return Array.isArray(v.items) && v.items.length > 0;
}));

check('文本页存在', fs.existsSync(path.join(base, 'texts.html')));
check('书页为重定向存根', fs.readFileSync(path.join(base, 'book.html'), 'utf8').includes("location.replace('modules.html?book='"));
check('书页存根含回退链接', fs.readFileSync(path.join(base, 'book.html'), 'utf8').includes('modules.html?book=b3'));

// 随机抽查入口与卡片页容器
const bookHtml = fs.readFileSync(path.join(base, 'book.html'), 'utf8');
const indexHtml = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(base, 'app.js'), 'utf8');
check('首页有随机抽查入口', fs.readFileSync(path.join(base, 'home.html'), 'utf8').includes('index.html?quiz=1'));
const downloadHtml = fs.readFileSync(path.join(base, 'download.html'), 'utf8');
check('下载页存在且有 Windows 入口', downloadHtml.includes('id="winDownloadBtn"'));
check('下载页有 macOS/Windows 入口且资源名与发布一致', downloadHtml.includes('id="macDownloadBtn"') && downloadHtml.includes('Yaka-mac.dmg') && downloadHtml.includes('Yaka-mac-intel.zip') && downloadHtml.includes('Yaka-Setup.exe'));
/* 品牌页的俄语是招牌，不是教材：不标重音，也不拆字上色 */
{ /* 品牌页写的数量要跟词库一致 */
  const brand = fs.readFileSync(path.join(base, 'brand.html'), 'utf8'), counts = fs.readFileSync(path.join(base, 'data/deploy.js'), 'utf8');
  const count = key => (counts.match(new RegExp('"' + key + '": (\\d+)')) || [])[1];
  check('品牌页数量与词库一致', brand.includes(count('words') + ' 个单词') && brand.includes(count('grammar') + ' 道填空') && brand.includes(count('translations') + ' 道翻译'));
}
check('首页封面和品牌页画面都能离线用', ['scenes/birches', 'scenes/neva', 'scenes/moscow', 'film/first-wide', 'film/first-tall', 'film/table-wide', 'film/table-tall'].every(f => fs.existsSync(path.join(base, 'icons', f + '.webp')) && fs.readFileSync(path.join(base, 'sw.js'), 'utf8').includes('./icons/' + f + '.webp')));
check('品牌页俄语不标重音', ['brand.html'].every(f => !/\u0301|\\u0301|<em>/.test(fs.readFileSync(path.join(base, f), 'utf8'))));
const capitalStress = fs.readdirSync(path.join(base, 'data')).filter(f => f.endsWith('.js') && f !== 'korpus-search.js' &&
  /(?<![А-Яа-яЁё\u0301])[А-ЯЁ]\u0301(?![А-ЯЁ])/.test(fs.readFileSync(path.join(base, 'data', f), 'utf8')));
check('词首大写字母不标重音', !capitalStress.length, capitalStress.join());
check('首页有桌面版下载入口', fs.readFileSync(path.join(base, 'home.html'), 'utf8').includes('download.html'));
check('下载页已进 Service Worker 缓存', fs.readFileSync(path.join(base, 'sw.js'), 'utf8').includes('./download.html'));
check('抽查走卡片页quiz参数', appJs.includes("params.get('quiz')"));
check('卡片页有抽查进度容器', indexHtml.includes('id="quizHud"') && indexHtml.includes('id="quizStep"'));
check('app.js 支持 quiz 参数', appJs.includes('params.get(\'quiz\')') && appJs.includes('startQuiz'));
check('删除状态键存在', fs.readFileSync(path.join(base, 'app.js'), 'utf8').includes('yaka-deleted-v1'));
check('备份包含 deleted', fs.readFileSync(path.join(base, 'app.js'), 'utf8').includes('deleted: loadDeleted()'));
check('每课数据都挂在页面上', GUARD_HTML.filter(function (f) { return f !== 'single.html' && f !== 'download.html'; }).every(function (f) {
  if (f === 'texts.html' || f === 'changelog.html' || f === 'modules.html' || f === 'home.html' || f === 'words.html' || f === 'grammar.html' || f === 'book.html') return true;
  const source = fs.readFileSync(path.join(base, f), 'utf8');
  return source.includes('data/lesson6.js');
}));

// 内容双端同步（默认规则）：每一课的词组/句子都要同时出现在单文件版（浏览器端离线）里
const singleHtml = fs.readFileSync(path.join(base, 'single.html'), 'utf8');
LESSONS.forEach(function (item) {
  const deck = decks.find(function (d) { return d.id === item.id; });
  const title = deck ? String(deck.title || '') : '';
  check('单文件版包含 ' + item.id + ' 内容', !!title && singleHtml.includes(title), title);
});
check('单文件版包含全部课程脚本', LESSONS.every(function (item) {
  return singleHtml.includes('RU_ZH_' + item.key.replace('RU_ZH_', '')) || singleHtml.includes(item.key);
}));

// ---- 大学俄语 2 接入 ----
const B2 = Array.from({ length: 12 }, (_, i) => `data/b2lesson${i + 1}.js`);
check('书2 的 11 个课程数据文件齐全', B2.every((f) => fs.existsSync(path.join(base, f))));

const b2Total = B2.reduce((sum, f) => {
  const src = fs.readFileSync(path.join(base, f), 'utf8');
  const m = src.match(/"cards":\s*\[/);
  const n = (src.match(/"ru":/g) || []).length;
  return sum + (m ? n : 0);
}, 0);
check('书2 词组卡只保留词组表内容（308 条）', b2Total === 308);
check('书2 卡片 ru 字段无残留组合重音符', B2.every((f) => fs.readFileSync(path.join(base, f), 'utf8').split(String.fromCharCode(10)).filter((l) => l.indexOf('"ru":') !== -1).every((l) => l.indexOf(String.fromCharCode(769)) === -1)));

const decksSrc = fs.readFileSync(path.join(base, 'data/decks-source.js'), 'utf8');
check('词形原型数据含动词体对和词形', (function () {
  const w = {}; try { vm.runInNewContext(fs.readFileSync(path.join(base, 'data/usage-forms.js'), 'utf8'), { window: w }); } catch (e) { return false; }
  const F = w.RU_ZH_USAGE_FORMS && w.RU_ZH_USAGE_FORMS.forms;
  if (!F) return false;
  const hasVerb = Object.values(F).some(list => list.some(x => x.pos === 'VERB' && x.lemma && x.aspect && x.partner));
  return Object.keys(F).length > 500 && !!F['заниматься'] && !!F['страдает'] && hasVerb && (w.RU_ZH_USAGE_FORMS.meta.phraseCards >= 700);
})());
check('词组页侧栏含词形原型面板并引用数据', fs.readFileSync(path.join(base, 'index.html'), 'utf8').includes('id="lemmaPanel"') && fs.readFileSync(path.join(base, 'index.html'), 'utf8').includes('data/usage-forms.js') && fs.readFileSync(path.join(base, 'sw.js'), 'utf8').includes('./data/usage-forms.js'));
check('decks-source 注册了书2 的 11 个 deck', Array.from({ length: 12 }, (_, i) => `'b2-${i + 1}'`).every((id) => decksSrc.includes(id)));
check('decks-source 使用 yaka 存储键并兼容旧键', decksSrc.includes("'yaka-decks-v0.3'") && decksSrc.includes("'yaka-deleted-v1'") && decksSrc.includes('ru-zh-cards-deleted-v1'));
const _migrateFiles = ['app.js','home.html','page-bar.js','words-page.js','grammar-page.js','translations-page.js'];
check('各入口脚本都含旧存储键迁移', _migrateFiles.every(f => fs.readFileSync(path.join(base, f), 'utf8').includes('yaka-migrated-v1')));

const bookHtmlB2 = fs.readFileSync(path.join(base, 'book.html'), 'utf8');
check('书页存根无旧弹层与旧视图', bookHtmlB2.indexOf('id="quizBtn"') === -1 && bookHtmlB2.indexOf('BOOK_META') === -1);

// ---- 整体首页（选书）与入口 ----
const homePath = path.join(base, 'home.html');
check('整体首页 home.html 存在', fs.existsSync(homePath));
const homeSrc = fs.existsSync(homePath) ? fs.readFileSync(homePath, 'utf8') : '';
check('整体首页可进入书3 / 书2', homeSrc.includes('modules.html?book=b3') && homeSrc.includes('modules.html?book=b2'));
check('整体首页列出三本书', ['b1', 'b2', 'b3'].every(key => homeSrc.includes("key: '" + key + "'") && homeSrc.includes('modules.html?book=' + key)));
check('网页默认进入整体首页', fs.readFileSync(path.join(base, 'index.html'), 'utf8').includes("location.replace('home.html')"));
check('离线缓存安装时绕过浏览器缓存，且按版本取文件', (function () { const s = fs.readFileSync(path.join(base, 'sw.js'), 'utf8'); return s.includes("cache: 'reload'") && s.includes('=== VERSION'); })());
check('离线缓存含整体首页', fs.readFileSync(path.join(base, 'sw.js'), 'utf8').includes("'./home.html'"));

// ---- 两页式：首页只选书，板块页按 ?book= 选模块 ----
const modulesPath = path.join(base, 'modules.html');
check('板块页 modules.html 存在', fs.existsSync(modulesPath));
const modulesSrc = fs.existsSync(modulesPath) ? fs.readFileSync(modulesPath, 'utf8') : '';
check('选书页跳转到板块页', homeSrc.indexOf('modules.html?book=') !== -1);
check('选书页不再内嵌板块区', homeSrc.indexOf('modulesSection') === -1 && homeSrc.indexOf('id="modWords"') === -1);
check('板块页三模块齐全', modulesSrc.indexOf('id="modWords"') !== -1 && modulesSrc.indexOf('id="modPhrase"') !== -1 && modulesSrc.indexOf('id="modGrammar"') !== -1);
check('书1在板块页不显示词组板块', modulesSrc.indexOf("key==='b1'") !== -1 && modulesSrc.indexOf('modPhrase') !== -1);
check('板块页按 book 参数选模块', modulesSrc.indexOf('[?&]book=') !== -1 && modulesSrc.indexOf('words.html?book=') !== -1 && modulesSrc.indexOf('grammar.html?book=') !== -1);
// 内联脚本语法守卫：home/modules 的内联 <script> 必须能编译（防括号类笔误导致整页脚本失效）
['home.html', 'modules.html', 'book.html', 'index.html', 'unit.html'].forEach(function (f) {
  const src = fs.readFileSync(path.join(base, f), 'utf8');
  const blocks = src.match(/<script>([\s\S]*?)<\/script>/g) || [];
  let ok = blocks.length > 0;
  blocks.forEach(function (b) {
    const code = b.replace(/^<script>/, '').replace(/<\/script>$/, '');
    try { new vm.Script(code); } catch (e) { ok = false; }
  });
  check(f + ' 内联脚本语法OK', ok);
});
check('离线缓存含板块页', fs.readFileSync(path.join(base, 'sw.js'), 'utf8').includes("'./modules.html'"));
check('SW导航网络优先策略在册', (function () { const s = fs.readFileSync(path.join(base, 'sw.js'), 'utf8'); return s.indexOf("mode === 'navigate'") !== -1 && s.indexOf("cache: 'no-cache'") !== -1 && s.indexOf('skipWaiting') !== -1 && s.indexOf('clients.claim') !== -1; })());
check('全站资源引用引号闭合', (function () {
  const files = ['index.html', 'home.html', 'modules.html', 'words.html', 'grammar.html', 'book.html', 'unit.html', 'plan.html', 'sources.html', 'texts.html', 'download.html', 'changelog.html'];
  return files.every(function (f) {
    const s = fs.readFileSync(path.join(base, f), 'utf8');
    return !/\.(css|js)\?v=[^"']*>/.test(s);
  });
})());

// ---- 单词/语法页与统一进度、位置保存 ----
const wordsBook = load('data/words-data.js', 'RU_WORDS_BOOK');
check('单词数据 1019 词', !!wordsBook && Array.isArray(wordsBook.items) && wordsBook.items.length === 1019, wordsBook && wordsBook.items ? String(wordsBook.items.length) : 'none');
check('三本单词 id 全局唯一', [wordsBook, load('data/words-b1-data.js', 'RU_WORDS_B1_BOOK'), load('data/words-b2-data.js', 'RU_WORDS_B2_BOOK')].every(function (b) {
  if (!b || !Array.isArray(b.items)) return false;
  const ids = b.items.map(function (i) { return i.id; });
  return new Set(ids).size === ids.length;
}));
const wordsB1 = load('data/words-b1-data.js', 'RU_WORDS_B1_BOOK');
check('书1单词数据 711 词·17课', !!wordsB1 && Array.isArray(wordsB1.items) && wordsB1.items.length === 711 && Array.isArray(wordsB1.lessons) && wordsB1.lessons.length === 17, wordsB1 && wordsB1.items ? String(wordsB1.items.length) : 'none');
check('书1单词例句库 892 条', !!wordsB1 && wordsB1.items.filter(function (i) { return Array.isArray(i.ex) && i.ex.length; }).length === 706 && Array.isArray(wordsB1.bank) && wordsB1.bank.length === 892);
check('书1单词页按 book 参数切换', fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('data/words-b1-data.js') && fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('RU_WORDS_B1_BOOK') && modulesSrc.includes('words.html?book=b1'));
const wordsB2 = load('data/words-b2-data.js', 'RU_WORDS_B2_BOOK');
check('书2单词数据 858 词·12课', !!wordsB2 && Array.isArray(wordsB2.items) && wordsB2.items.length === 858 && Array.isArray(wordsB2.lessons) && wordsB2.lessons.length === 12, wordsB2 && wordsB2.items ? String(wordsB2.items.length) : 'none');
check('书2单词页按 book 参数切换', fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('data/words-b2-data.js') && fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('RU_WORDS_B2_BOOK') && modulesSrc.includes('words.html?book=b2'));
const grammarBook = load('data/grammar-data.js', 'GRAMMAR_BOOK');
let grammarTotal = 0;
if (grammarBook && Array.isArray(grammarBook.units)) grammarBook.units.forEach(function (u) { grammarTotal += (u.cards || []).length; });
check('语法数据 345 题', grammarTotal === 345, String(grammarTotal));
const grammarB2 = load('data/grammar-b2-data.js', 'GRAMMAR_B2_BOOK');
let grammarB2Total = 0;
if (grammarB2 && Array.isArray(grammarB2.units)) grammarB2.units.forEach(function (u) { grammarB2Total += (u.cards || []).length; });
check('书2语法数据 86 题', grammarB2Total === 86, String(grammarB2Total));
const grammarB1 = load('data/grammar-b1-data.js', 'GRAMMAR_B1_BOOK');
let grammarB1Total = 0;
if (grammarB1 && Array.isArray(grammarB1.units)) grammarB1.units.forEach(function (u) { grammarB1Total += (u.cards || []).length; });
check('书1语法数据 162 题', grammarB1Total === 162, String(grammarB1Total));
check('书1语法按 book 参数切换', fs.readFileSync(path.join(base, 'grammar.html'), 'utf8').indexOf('data/grammar-b1-data.js') !== -1 && fs.readFileSync(path.join(base, 'grammar-page.js'), 'utf8').indexOf('GRAMMAR_B1_BOOK') !== -1 && modulesSrc.indexOf('grammar.html?book=b1') !== -1);
check('书2语法按 book 参数切换', fs.readFileSync(path.join(base, 'grammar.html'), 'utf8').includes('data/grammar-b2-data.js') && fs.readFileSync(path.join(base, 'grammar-page.js'), 'utf8').includes('GRAMMAR_B2_BOOK'));
check('单词/语法页挂载各自数据', fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('data/words-data.js') && fs.readFileSync(path.join(base, 'grammar.html'), 'utf8').includes('data/grammar-data.js'));
check('词组进度镜像统一键', fs.readFileSync(path.join(base, 'app.js'), 'utf8').includes('syncUnifiedPhraseProgress') && fs.readFileSync(path.join(base, 'home.html'), 'utf8').includes('yaka-progress-v0.2'));
check('单词/语法页保存位置', fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').includes('yaka-words-pos-v1') && fs.readFileSync(path.join(base, 'grammar-page.js'), 'utf8').includes('yaka-grammar-pos-v1'));

const winSrc = fs.readFileSync(path.join(base, 'app-desktop/src/Program.cs'), 'utf8');
check('Windows 桌面端启动页为 home.html', winSrc.indexOf('/home.html"') !== -1 && winSrc.indexOf('/book.html"') === -1);
const macSrc = fs.readFileSync(path.join(base, 'mac/main.js'), 'utf8');
check('macOS 桌面端启动页为 home.html', macSrc.indexOf("app://ruzh/home.html") !== -1);
check('卡片页引入了书2 数据', indexHtml.includes('data/b2lesson1.js'));

const swSrc = fs.readFileSync(path.join(base, 'sw.js'), 'utf8');
check('离线缓存含书2 数据', swSrc.includes('./data/b2lesson11.js'));

// ---- 课文库口径与数据一致（主库 + 追加，合并去重）----
const textsSrc = fs.readFileSync(path.join(base, 'texts.html'), 'utf8');
const textData = (function () {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(base, 'data/sources.js'), 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(base, 'data/extra-texts.js'), 'utf8'), sandbox);
  return {
    main: sandbox.window.RU_ZH_SOURCE_SECTIONS || [],
    extra: (sandbox.window.RU_ZH_EXTRA_TEXTS && sandbox.window.RU_ZH_EXTRA_TEXTS.sections) || []
  };
})();
const seenId = {};
const mergedTexts = textData.main.concat(textData.extra).filter(function (x) {
  if (!x || !x.id || seenId[x.id]) return false;
  seenId[x.id] = 1;
  return true;
});
const textUnits = [];
mergedTexts.forEach(function (x) { if (x.unit && textUnits.indexOf(x.unit) === -1) textUnits.push(x.unit); });
/* 页面不再写死数量，目录由数据生成；实际条数由 tests/browser-smoke.js 核对 */
check('课文数据按课齐全且页面不写死数量', mergedTexts.length >= textUnits.length && textUnits.length === 12 && !/\d+ (篇|课)/.test(textsSrc));
check('文本页按两个数据源统计', textsSrc.includes('data/sources.js') && textsSrc.includes('data/extra-texts.js'));
check('三本书文本数据齐全', (function () {
  const b2 = load('data/texts-b2-data.js', 'RU_ZH_TEXTS_B2_SECTIONS');
  const b1 = load('data/texts-b1-data.js', 'RU_ZH_TEXTS_B1_SECTIONS');
  return Array.isArray(b2) && b2.length === 123 && b2.every(function (s) { return s.unit && s.kind && s.text && s.text.length > 10; }) &&
    Array.isArray(b1) && b1.length === 31 && b1.every(function (s) { return s.unit && s.kind && s.text && s.text.length > 10; });
})());
check('草稿首页已下线', !fs.existsSync(path.join(base, 'drafts', 'home.html')));

// ---- 文案里不许复述统计数字（写死的课数/卡片数一定会和数据打架）----
const copyPages = ['book.html', 'home.html'];
const badCopy = [];
copyPages.forEach(function (f) {
  const src = fs.readFileSync(path.join(base, f), 'utf8');
  const re = /[\d一二三四五六七八九十]+ 课(核心短语|词组|生词)/g;
  let m;
  while ((m = re.exec(src))) badCopy.push(f + ': ' + m[0]);
});
check('页面文案不复述课数', badCopy.length === 0, badCopy.join(' / '));

// ---- 课程列表按课本隔离（书3/书2 不能混编 01–21）----
const railSrc = fs.readFileSync(path.join(base, 'app-rail.js'), 'utf8');
check('左侧课程栏按当前课本过滤', railSrc.indexOf('currentBook') !== -1 && railSrc.indexOf('bookOf') !== -1);
check('左侧背卡片/本课全部带 deck 参数直达', railSrc.indexOf('navHref') !== -1 &&
  railSrc.indexOf("'index.html?deck='") !== -1 && railSrc.indexOf("'unit.html?deck='") !== -1);
const appSrc = fs.readFileSync(path.join(base, 'app.js'), 'utf8');
check('学习页左栏按课本过滤', appSrc.indexOf('function bookDecks') !== -1 &&
  fs.readFileSync(path.join(base, 'app-rail.js'), 'utf8').indexOf('function currentBook') !== -1);

// ---- 默认课本（默认打开本书）----
const homeDefault = fs.readFileSync(path.join(base, 'home.html'), 'utf8');
check('选书页可设默认课本', homeDefault.includes('id="defaultBook"') && homeDefault.includes('localStorage.setItem(DEF_KEY, picker.value)') &&
  homeDefault.indexOf('yaka-book-default-v1') !== -1);
check('选书页有启动模式开关', homeDefault.indexOf('yaka-open-mode-v1') !== -1 &&
  homeDefault.indexOf('startupSw') !== -1);
check('设了默认课本会直接跳转', homeDefault.indexOf("location.replace('modules.html?book='") !== -1);
check('默认书覆盖 b1/b2/b3 直达板块页', homeDefault.indexOf("db === 'b1' || db === 'b2' || db === 'b3'") !== -1);
check('模块页书1隐藏词组卡', fs.readFileSync(path.join(base, 'modules.html'), 'utf8').indexOf("key==='b1'") !== -1);
check('模块切换样式全站统一引用', ['words.html', 'grammar.html', 'index.html', 'unit.html'].every(function (f) {
  return fs.readFileSync(path.join(base, f), 'utf8').indexOf('module-switch.css') !== -1;
}) && fs.existsSync(path.join(base, 'module-switch.css')));
const msCss = fs.readFileSync(path.join(base, 'module-switch.css'), 'utf8');
check('顶栏不换行且切换组整组不拆', msCss.indexOf('flex-wrap:nowrap') !== -1 && msCss.indexOf('.top-actions .module-switch,.top-links .module-switch,.unit-controls .module-switch{flex:none}') !== -1 && msCss.indexOf('.top-actions .kbd-hint{display:none}') !== -1);
check('浏览器端隐藏全局快捷条且课本本课固定主区', msCss.indexOf('html:not(.app-ui) .global-sidebar{display:none}') !== -1 && msCss.indexOf('body.fixed-main') !== -1 && fs.readFileSync(path.join(base, 'app.js'), 'utf8').indexOf('modules.html?book=') !== -1);
check('双端统一：词组与辅助页恒定v3', ['index.html', 'unit.html', 'plan.html', 'sources.html', 'texts.html', 'changelog.html', 'download.html'].every(function (f) {
  return fs.readFileSync(path.join(base, f), 'utf8').indexOf('var app = true;') !== -1;
}));
check('词组来源映射与同步版本一致', (function () {
  const m = load('data/phrase-sources.js', 'RU_PHRASE_SOURCES_EXTRA');
  return !!m && Object.keys(m).length === inventory.phraseSourceKeys;
})());
check('背卡页四档评分与统一键', fs.readFileSync(path.join(base, 'app.js'), 'utf8').indexOf('gradePhrase') !== -1 && fs.readFileSync(path.join(base, 'app.js'), 'utf8').indexOf('data-grade') !== -1 && fs.readFileSync(path.join(base, 'module-switch.css'), 'utf8').indexOf('.grades4') !== -1);
check('语法页左栏显示语法主题', fs.readFileSync(path.join(base, 'grammar-page.js'), 'utf8').indexOf('u.sections.map(function(s){return s.title;})') !== -1);
check('全局设置三页共用同一键', ['words-page.js', 'grammar-page.js', 'app.js'].every(function (f) {
  return fs.readFileSync(path.join(base, f), 'utf8').indexOf('yaka-settings-v1') !== -1;
}));
check('背卡页范围下拉与四档评分', fs.readFileSync(path.join(base, 'index.html'), 'utf8').indexOf('id="scopeSel"') !== -1 && fs.readFileSync(path.join(base, 'app.js'), 'utf8').indexOf('gradePhrase') !== -1);
check('书1书2单词变形表', (function () {
  const f1 = load('data/words-b1-forms.js', 'RU_WORDS_B1_FORMS');
  const f2 = load('data/words-b2-forms.js', 'RU_WORDS_B2_FORMS');
  return !!f1 && Object.keys(f1).length === 508 && !!f2 && Object.keys(f2).length === 714;
})());
check('动词变位表完整性：人称与过去时格非空、重音至多一处、不定式与词条lemma一致', (function () {
  const strip = s => String(s).replace(/\u0301/g, '');
  const pairs = [['data/words-b1-data.js', 'RU_WORDS_B1_BOOK', 'data/words-b1-forms.js', 'RU_WORDS_B1_FORMS'], ['data/words-b2-data.js', 'RU_WORDS_B2_BOOK', 'data/words-b2-forms.js', 'RU_WORDS_B2_FORMS']];
  let bad = 0, verbs = 0;
  pairs.forEach(([bf, bk, ff, fk]) => {
    const book = load(bf, bk), fm = load(ff, fk);
    if (!book || !fm) return;
    book.items.forEach(it => {
      const f = fm[it.id]; if (!f || f.k !== 'v') return;
      verbs++;
      const cells = [];
      (f.r || []).forEach(r => cells.push(r[1], r[2]));
      ((f.p && f.p.r) || []).forEach(r => cells.push(r[1]));
      if (cells.some(c => !c || !String(c).trim())) bad++;
      if (cells.some(c => (String(c).match(/\u0301/g) || []).length > 1)) bad++;
      const lem = strip(it.ru).replace(/[\[\]]/g, '').toLowerCase().split('//')[0].trim();
      if (!f.i || strip(f.i).toLowerCase() !== lem) bad++;
    });
  });
  return verbs >= 100 && bad === 0;
})());
check('deploy 预计算计数与数据一致', (function () {
  const dep = load('data/deploy.js', 'RU_ZH_DEPLOY');
  if (!dep || !dep.counts) return false;
  const w1 = load('data/words-b1-data.js', 'RU_WORDS_B1_BOOK'), w2 = load('data/words-b2-data.js', 'RU_WORDS_B2_BOOK'), w3 = load('data/words-data.js', 'RU_WORDS_BOOK');
  const gsum = (B) => B && Array.isArray(B.units) ? B.units.reduce(function (s, u) { return s + ((u.cards || []).length); }, 0) : 0;
  const gw = ((w1 && w1.items || []).length) + ((w2 && w2.items || []).length) + ((w3 && w3.items || []).length);
  const gg = gsum(load('data/grammar-b1-data.js', 'GRAMMAR_B1_BOOK')) + gsum(load('data/grammar-b2-data.js', 'GRAMMAR_B2_BOOK')) + gsum(load('data/grammar-data.js', 'GRAMMAR_BOOK'));
  return dep.counts.words === gw && dep.counts.grammar === gg;
})());
check('变形表伪形零检：主格==lemma、形容词阳性四格∈{主格,二格}、形容词无-яго、颚音阳性二格非-я、动画样本四格=二格', (function () {
  const strip = s => String(s).replace(/\u0301/g, '');
  const plain = s => strip(s).replace(/[\[\]]/g, '').toLowerCase();
  const pairs = [['data/words-b1-data.js', 'RU_WORDS_B1_BOOK', 'data/words-b1-forms.js', 'RU_WORDS_B1_FORMS'], ['data/words-b2-data.js', 'RU_WORDS_B2_BOOK', 'data/words-b2-forms.js', 'RU_WORDS_B2_FORMS']];
  let yago = 0, velarJa = 0, animChecked = 0, animBad = 0, nomBad = 0, accBad = 0;
  const animWords = ['студент', 'друг', 'человек', 'отец', 'учитель', 'мальчик', 'мужчина', 'ребёнок'];
  pairs.forEach(([bf, bk, ff, fk]) => {
    const book = load(bf, bk), fm = load(ff, fk);
    if (!book || !fm) return;
    book.items.forEach(it => {
      const f = fm[it.id]; if (!f) return;
      if (f.k === 'v') return; // 动词变位表走下方专属完整性断言
      const pl = plain(it.ru);
      if (f.k === 'a') {
        if (!f.r[0].slice(1).some(c => strip(c).toLowerCase() === pl)) nomBad++;
      } else if (f.k === 'n') {
        const nomCells = f.r[0].slice(1).map(c => strip(c).toLowerCase());
        if (nomCells.every(c => c !== pl)) nomBad++;
      } else {
        if (strip(f.r[0][1]).toLowerCase() !== pl) nomBad++;
      }
      if (f.k === 'a') { const _acc = strip(f.r[3][1]).toLowerCase(); if (_acc !== strip(f.r[0][1]).toLowerCase() && _acc !== strip(f.r[1][1]).toLowerCase()) accBad++; }
      if (f.k === 'a' && strip(JSON.stringify(f.r)).includes('яго')) yago++;
      if (f.k === 'n' && /[гкх]$/.test(pl) && strip(f.r[1][1]).endsWith('я')) velarJa++;
      if (animWords.some(w => pl === w || pl === w.replace(/ё/g, 'е'))) {
        animChecked++;
        const accSg = strip(f.r[3][1]), genSg = strip(f.r[1][1]), accPl = strip(f.r[3][2]), genPl = strip(f.r[1][2]);
        const aStemOk = /[ая]$/.test(pl); // -a词干阳性（мужчина）单数四格用-у形，复数须=二格
        const inCell = (x, cell) => String(cell || '').split('/').map(s => s.trim()).indexOf(x) !== -1;
        if (!inCell(accPl, genPl) || (!aStemOk && !inCell(accSg, genSg))) animBad++;
      }
    });
  });
  return nomBad === 0 && accBad === 0 && yago === 0 && velarJa === 0 && animBad === 0 && animChecked >= 6;
})());
check('更新弹窗限定首页且日志条目不重复', fs.readFileSync(path.join(base, 'version-update.js'), 'utf8').indexOf("_pg !== 'home.html'") !== -1 && (function () {
  const spans = fs.readFileSync(path.join(base, 'changelog.html'), 'utf8').match(/<span class="log-version">([^<]+)<\/span>/g) || [];
  return new Set(spans).size === spans.length;
})());
check('新首页快捷入口齐全', ['plan.html', 'index.html?review=1', 'index.html?quiz=1', 'texts.html', 'dl-btn'].every(function (s) { return homeSrc.indexOf(s) !== -1; }));
check('旧课本入口已改板块页', fs.readFileSync(path.join(base, 'app-rail.js'), 'utf8').indexOf("['home.html?pick=1', '首页']") !== -1 && fs.readFileSync(path.join(base, 'app-rail.js'), 'utf8').indexOf('modulesHref') !== -1 && fs.readFileSync(path.join(base, 'app-rail.js'), 'utf8').indexOf('initGlobalSidebar') !== -1);
check('词组切换直达背卡页', ['words-page.js', 'grammar-page.js', 'index.html', 'unit.js'].every(function (f) {
  const s = fs.readFileSync(path.join(base, f), 'utf8');
  if (f === 'unit.js') return s.includes("'index.html?deck=' + encodeURIComponent(deck.id)");
  return s.indexOf('index.html?deck=') !== -1 && s.indexOf('b2-1') !== -1 && s.indexOf('lesson1') !== -1;
}));
check('单词语法页词组按 data-mod 匹配', ['words.html', 'grammar.html'].every(function (f) {
  return fs.readFileSync(path.join(base, f), 'utf8').indexOf('data-mod="phrase"') !== -1;
}) && fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').indexOf("a.dataset.mod==='phrase'") !== -1 && fs.readFileSync(path.join(base, 'grammar-page.js'), 'utf8').indexOf("a.dataset.mod==='phrase'") !== -1);
check('词组界面有模块切换导航', ['index.html', 'unit.html'].every(function (f) {
  const s = fs.readFileSync(path.join(base, f), 'utf8');
  if (f === 'unit.html') return ['words', 'phrase', 'trans', 'grammar'].every(mod => s.includes('data-mod="' + mod + '"'));
  return s.indexOf('module-switch') !== -1 && s.indexOf('words.html?book=') !== -1 && s.indexOf('grammar.html?book=') !== -1;
}));
check('选书页启动开关变量在渲染函数外（点击不失效）', homeDefault.indexOf("var DEF_KEY") !== -1 && homeDefault.indexOf("var DEF_KEY") < homeDefault.indexOf('function renderBooks'));
const bookDefault = fs.readFileSync(path.join(base, 'book.html'), 'utf8');
check('书首页不再有旧的默认开关', bookDefault.indexOf('defaultToggle') === -1);
check('模块页可回选书页', fs.readFileSync(path.join(base, 'modules.html'), 'utf8').indexOf('home.html?pick=1') !== -1);

check('翻译卡书3数据 283 题', (function () {
  const T = load('data/translations-b3-data.js', 'RU_TRANSLATIONS_B3');
  if (!T || !Array.isArray(T.items) || T.items.length !== 283) return false;
  const ids = new Set(T.items.map(function (i) { return i.id; }));
  if (ids.size !== 283) return false;
  if (!T.items.every(function (i) { return i.ru && i.zh && i.l >= 1 && i.l <= 12; })) return false;
  const lessons = new Set(T.items.map(function (i) { return i.l; }));
  if (lessons.size !== 12) return false;
  const teacher = T.items.filter(function (i) { return i.src === 'teacher'; }).length;
  const order = T.items.filter(function (i) { return i.type === 'order'; }).length;
  return teacher === 93 && order === 47;
})());
check('模块顺序 单词词组翻译语法', ['words.html', 'grammar.html', 'index.html', 'unit.html', 'translations.html'].every(function (f) {
  const h = fs.readFileSync(path.join(base, f), 'utf8');
  const iw = h.indexOf('data-mod="words"'), ip = h.indexOf('data-mod="phrase"'), it2 = h.indexOf('data-mod="trans"'), ig = h.indexOf('data-mod="grammar"');
  return iw > -1 && ip > iw && it2 > ip && ig > it2;
}));
check('板块页翻译卡顺序与书3入口', (function () {
  const h = fs.readFileSync(path.join(base, 'modules.html'), 'utf8');
  const iw = h.indexOf('id="modWords"'), ip = h.indexOf('id="modPhrase"'), it2 = h.indexOf('id="modTrans"'), ig = h.indexOf('id="modGrammar"');
  return iw > -1 && ip > iw && it2 > ip && ig > it2 && h.indexOf('translations.html?book=b3') > -1;
})());
check('学习模式未揭开的语法注释不占位，俄语重音字距正常', (function () {
  const st = fs.readFileSync(path.join(base, 'styles.css'), 'utf8');
  const tk = fs.readFileSync(path.join(base, 'tokens.css'), 'utf8');
  const ruLine = (tk.match(/--ru:\s*([^;]+);/) || [])[1] || '';
  return st.indexOf('.study-mode .token:not(.is-revealed) .grammar{display:none;}') !== -1 &&
    st.indexOf('.word-line .punct,.word-line .lead{line-height:1.05;}') !== -1 &&
    ruLine.indexOf('Times New Roman') !== -1 && ruLine.indexOf('Georgia') > ruLine.indexOf('Times New Roman');
})());
check('tango 音频上游已同步', (function () {
  const lock = JSON.parse(fs.readFileSync(path.join(base, 'tango.lock.json'), 'utf8'));
  const file = fs.readFileSync(path.join(base, 'tango-audio.js'), 'utf8');
  return lock.repository === 'https://github.com/foliata/tango' && /^[0-9a-f]{40}$/.test(lock.revision) &&
    file.indexOf('@ ' + lock.revision) !== -1 && file.indexOf('globalThis.tangoSpeak') !== -1 &&
    file.indexOf('audioSession') !== -1 && file.indexOf('emitAudio') !== -1;
})());
check('朗读页先加载 tango 播放器再加载点读逻辑', ['index.html', 'words.html', 'grammar.html', 'translations.html'].every(function (f) {
  const h = fs.readFileSync(path.join(base, f), 'utf8');
  const a = h.indexOf('tango-audio.js'), b = h.indexOf('tts.js');
  return a !== -1 && b !== -1 && a < b;
}) && fs.readFileSync(path.join(base, 'sw.js'), 'utf8').indexOf('./tango-audio.js') !== -1 &&
  fs.readFileSync(path.join(base, 'tts.js'), 'utf8').indexOf('window.tangoSpeak') !== -1);
check('单词数据带真人录音地址', (function () {
  let total = 0, withAudio = 0, bad = 0;
  [['data/words-data.js', 'RU_WORDS_BOOK'], ['data/words-b1-data.js', 'RU_WORDS_B1_BOOK'], ['data/words-b2-data.js', 'RU_WORDS_B2_BOOK']].forEach(function (pair) {
    const b = load(pair[0], pair[1]);
    b.items.forEach(function (it) {
      total++;
      if (it.audio) {
        withAudio++;
        if (!/^https:\/\/upload\.wikimedia\.org\//.test(it.audio)) bad++;
      }
    });
  });
  return withAudio >= 2000 && withAudio < total && bad === 0;
})());
check('单词页朗读按钮使用词条录音', fs.readFileSync(path.join(base, 'words-page.js'), 'utf8').indexOf("window.speechButton(it.ru, '朗读单词', '朗读', it.audio)") !== -1);
console.log(failures ? ('FAILED: ' + failures) : 'ALL PASS');
process.exit(failures ? 1 : 0);
