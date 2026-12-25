'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (err) { ({ chromium } = require('playwright-core')); }

const root = path.resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.pdf': 'application/pdf', '.webmanifest': 'application/manifest+json'
};

function serve() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      let rel;
      try { rel = decodeURIComponent(req.url.split('?')[0]); } catch (err) { rel = '/'; }
      if (rel === '/') rel = '/index.html';
      const file = path.resolve(root, '.' + rel);
      if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
      fs.stat(file, (err, stat) => {
        if (err || !stat.isFile()) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

// 轮询直到条件成立，避免固定等待造成偶发失败
async function poll(fn, timeoutMs) {
  const limit = timeoutMs || 10000;
  const started = Date.now();
  let last;
  while (Date.now() - started < limit) {
    last = await fn();
    if (last) return last;
    await new Promise(r => setTimeout(r, 200));
  }
  return last;
}

const diagnostics = [];
function watch(target, label) {
  target.on('pageerror', err => diagnostics.push('[' + label + '] pageerror: ' + err.message));
  target.on('console', msg => {
    if (msg.type() === 'error') diagnostics.push('[' + label + '] console: ' + msg.text());
  });
}

(async () => {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const launchOptions = { headless: true };
  if (process.env.PW_EXECUTABLE) launchOptions.executablePath = process.env.PW_EXECUTABLE;
  const browser = await chromium.launch(launchOptions);
  const results = [];
  const check = (name, ok, detail) => results.push((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail ? ' — ' + detail : ''));

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    watch(page, 'card');
    await page.goto(base + 'home.html?pick=1', { waitUntil: 'load' });
    if (await page.locator('#versionUpdateModal').count()) {
      check('版本弹窗出现', true);
      await page.click('#versionOk');
      check('版本弹窗可关闭', await page.locator('#versionUpdateModal').count() === 0);
    } else {
      check('版本弹窗出现', false, '首次访问未弹出版本说明');
    }

    await page.goto(base + 'index.html?deck=lesson1', { waitUntil: 'load' });
    await page.waitForSelector('.card .word', { timeout: 15000 });

    check('页面标题', (await page.title()).includes('Yaka'));
    check('卡片已渲染', await page.locator('.card .word').count() > 0);

    const deckInfo = await page.evaluate(() => ({
      expected: window.RU_ZH_DECKS_SOURCE.load().filter(d => d.id.startsWith('lesson')).map(d => d.id),
      actual: Array.from(document.querySelectorAll('#railList .rail-item'), el => el.dataset.deck)
    }));
    check('第三册课次列表完整', deckInfo.expected.includes('lesson10') && deckInfo.expected.join() === deckInfo.actual.join(), deckInfo.actual.join());

    await page.click('[data-grade="4"]');
    const progressKey = 'yaka-unified-progress-v1';
    const beforeHome = await page.evaluate(key => localStorage.getItem(key), progressKey);
    await page.goto(base + 'home.html?pick=1');
    const afterHome = await page.evaluate(key => localStorage.getItem(key), progressKey);
    check('返回首页保留词组评分与到期时间', Object.values(JSON.parse(beforeHome)).some(item => item.g === 4) && beforeHome === afterHome);
    const totals = await page.locator('.book .stat:nth-child(2) b').allTextContents();
    check('分册卡片数量与总数一致', totals.length === 3 && totals.reduce((sum, n) => sum + Number(n), 0) === Number(await page.innerText('#sTotal')));

    check('首页可以接着上次的课学', await page.isVisible('#resume') && (await page.getAttribute('#resume', 'href')) === 'index.html?deck=lesson1' && (await page.innerText('#resumeName')).includes('第 1 课'));
    check('三册课本整卡可进入', await page.locator('#books > a[href*="modules.html?book="]').count() === 3);
    await page.click('#moreBtn');
    await page.selectOption('#defaultBook', 'b2');
    await page.click('#startupSw');
    await page.waitForURL('**/modules.html?book=b2');
    await page.goto(base + 'home.html?pick=1');
    await page.click('#moreBtn');
    check('默认课本和启动方式跨页保存', await page.inputValue('#defaultBook') === 'b2' && await page.isChecked('#startupSw'));
    await page.selectOption('#defaultBook', '');
    check('清除默认课本时关闭直接启动', !await page.isChecked('#startupSw'));

    // 品牌页的短片；首页只做工具，不载入氛围画面
    check('首页不载入品牌画面', !await page.evaluate(() => performance.getEntriesByType('resource').some(e => /film\//.test(e.name))));
    await page.goto(base + 'brand.html');
    check('短片放完前没有字', await page.evaluate(() => !document.documentElement.classList.contains('filming') || [...document.querySelectorAll('.masthead, .opening > *')].every(el => getComputedStyle(el).opacity === '0')));
    check('短片里点不到看不见的按钮', await page.evaluate(() => !document.documentElement.classList.contains('filming') || getComputedStyle(document.querySelector('.start')).pointerEvents === 'none'));
    await page.mouse.wheel(0, 40);
    check('滑一下就跳过短片，文字出现', await page.waitForFunction(() => !document.documentElement.classList.contains('filming') && +getComputedStyle(document.querySelector('.start')).opacity > .95, null, { timeout: 6000 }).then(() => true, () => false));
    check('品牌页可进入首页', (await page.getAttribute('.start', 'href')) === 'home.html?pick=1');
    /* 开源版 Chromium 不带 H.264，放不了时应停在静止画面 */
    const plays = await page.evaluate(() => !!document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"'));
    if (plays) check('桌前的循环在放', await poll(() => page.evaluate(() => { const v = document.querySelector('.view'); return !v.paused && v.currentTime > 0; }), 6000));
    if (plays) await page.click('.pause');
    if (plays) check('暂停后画面停住', await page.evaluate(() => document.querySelector('.view').paused));
    check('俄语重音字体随应用加载', await page.evaluate(() => document.fonts.load('40px "Literata RU"', 'е\u0301').then(f => f.length > 0)));
    check('品牌页只有一个主按钮', await page.evaluate(() => [...document.querySelectorAll('a, button')].filter(el => getComputedStyle(el).backgroundColor === 'rgb(201, 56, 45)').length === 1));
    await page.locator('.onward').scrollIntoViewIfNeeded();
    check('滑到最后停在课文，可以开始学习', await poll(() => page.evaluate(() => { const box = document.querySelector('.onward').getBoundingClientRect(); return +getComputedStyle(document.querySelector('.onward')).opacity > .95 && box.bottom <= innerHeight; }), 6000));
    await page.route('**/*.mp4', route => route.abort());
    await page.reload();
    check('短片加载不了时直接看到内容', await page.waitForFunction(() => +getComputedStyle(document.querySelector('.start')).opacity > .95 && !document.querySelector('.pause'), null, { timeout: 6000 }).then(() => true, () => false));
    await page.unroute('**/*.mp4');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    check('减少动态时直接看到内容，不放短片', await page.evaluate(() => getComputedStyle(document.querySelector('.start')).opacity === '1' && [...document.querySelectorAll('video')].every(v => !v.currentSrc) && !document.querySelector('.pause')));
    await page.emulateMedia({ reducedMotion: null });
    await page.goto(base + 'modules.html?book=b1');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + 'words.html?book=b1');
    await page.click('#revealBtn');
    await page.click('#filterToggle');
    check('手机导航与评分按钮文字居中', await page.evaluate(() => [...document.querySelectorAll('.module-switch a, .grade')].filter(el => el.offsetWidth).every(el => {
      const range = document.createRange(); range.selectNodeContents(el);
      const text = [...range.getClientRects()].filter(r => r.width > 1), box = el.getBoundingClientRect();
      const left = Math.min(...text.map(r => r.left)) - box.left, right = box.right - Math.max(...text.map(r => r.right));
      const top = Math.min(...text.map(r => r.top)) - box.top, bottom = box.bottom - Math.max(...text.map(r => r.bottom));
      return Math.abs(left - right) < 4 && Math.abs(top - bottom) < 5;
    })));
    /* 同一层级只有一种规格：四个学习页的工具栏、翻页、评分必须一模一样 */
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const shapes = [];
      for (const url of ['words.html?book=b3', 'index.html?deck=lesson1', 'grammar.html?book=b3', 'translations.html?book=b3']) {
        await page.goto(base + url);
        await page.waitForSelector('.segmented button', { state: 'attached' });
        await page.evaluate(() => { document.querySelector('#versionOk')?.click(); document.querySelector('#filterToggle').click(); });
        shapes.push(await page.evaluate(() => ['.module-switch', '#filterToggle', '.segmented', '#searchInput', '.study-tools .global-search-toggle', '#prevBtn', '#nextBtn', '#cardBody .tts-btn'].map(s => {
          const el = document.querySelector(s), c = getComputedStyle(el);
          return s + ' ' + [Math.round(el.getBoundingClientRect().height), c.borderRadius, c.fontSize].join('/');
        }).join('\n')));
      }
      check('四个学习页控件规格一致 ' + width, new Set(shapes).size === 1, shapes.join(' || '));
    }
    /* 词组卡学习模式：未点击的语法注释不占位，同一行单词与标点对齐，组合重音不撑开字距 */
    const layoutCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const lp = await layoutCtx.newPage();
    watch(lp, 'phrase-layout');
    await lp.goto(base + 'index.html?deck=lesson2&card=23&mode=zh&study=1&reveal=1', { waitUntil: 'load' });
    await lp.evaluate(() => document.querySelector('#versionOk')?.click());
    await lp.waitForSelector('#cardBody .ru-block .token .word', { timeout: 15000 });
    const phraseLayout = await lp.evaluate(() => {
      const tokens = [...document.querySelectorAll('#cardBody .ru-block > .token')];
      const rows = tokens.map(token => {
        const wordLine = token.querySelector('.word-line');
        const word = token.querySelector('.word');
        const grammar = token.querySelector('.grammar');
        const wrap = token.querySelector('.grammar-wrap');
        const box = token.getBoundingClientRect(), line = wordLine.getBoundingClientRect(), wr = word.getBoundingClientRect();
        return {
          tokenTop: box.top, tokenRight: box.right, left: box.left, width: box.width,
          wordTop: wr.top, lineWidth: line.width,
          wrapWidth: wrap ? wrap.getBoundingClientRect().width : 0,
          grammarDisplay: grammar ? getComputedStyle(grammar).display : null
        };
      });
      let sameRowGap = 0;
      for (let i = 1; i < rows.length; i++) {
        if (Math.abs(rows[i].tokenTop - rows[i - 1].tokenTop) < 2) sameRowGap = Math.max(sameRowGap, rows[i].left - rows[i - 1].tokenRight);
      }
      const word = document.querySelector('#cardBody .ru-block .word');
      const canvas = document.createElement('canvas').getContext('2d');
      canvas.font = getComputedStyle(word).font;
      const stressGap = canvas.measureText('Са́ша').width - canvas.measureText('Саша').width;
      return { rows, sameRowGap, stressGap, scroll: document.documentElement.scrollWidth, inner: innerWidth };
    });
    check('学习模式未揭开的语法不占位', phraseLayout.rows.length >= 4 && phraseLayout.rows.every(r => r.grammarDisplay === 'none' && r.wrapWidth <= 1),
      JSON.stringify(phraseLayout.rows.slice(0, 2)));
    check('词组单词与标点同行对齐（无基线偏移）', phraseLayout.rows.every(r => Math.abs(r.wordTop - r.tokenTop) <= 1 && r.width <= r.lineWidth + 1),
      JSON.stringify(phraseLayout.rows.map(r => [Math.round(r.wordTop - r.tokenTop), Math.round(r.width - r.lineWidth)])));
    check('词组同一行单词间距为自然间隙', phraseLayout.sameRowGap > 0 && phraseLayout.sameRowGap <= 22, String(phraseLayout.sameRowGap));
    check('组合重音不撑开俄语字距', Math.abs(phraseLayout.stressGap) <= 1, String(phraseLayout.stressGap));
    await lp.click('#cardBody .ru-block .token[data-word-index="0"]');
    check('点击单词后语法在该词下方展开', await lp.evaluate(() => {
      const t = document.querySelector('#cardBody .ru-block .token.is-revealed');
      const g = t && t.querySelector('.grammar');
      return !!(g && getComputedStyle(g).display !== 'none' && g.getBoundingClientRect().width > 0 && g.getBoundingClientRect().height > 0);
    }));
    await layoutCtx.close();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + 'words.html?book=b1');
    for (const [url, limit] of [['home.html?pick=1', 5], ['plan.html', 14]]) {
      await page.goto(base + url);
      await page.waitForTimeout(400);
      const count = await page.evaluate(() => { document.querySelector('#versionOk')?.click(); return [...document.querySelectorAll('button, a, select, input')].filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.closest('#versionUpdateModal')).length; });
      check('首屏控件有限 ' + url, count <= limit, String(count));
    }
    /* 默认不画线：首屏只允许复选框和填空横线有边 */
    for (const url of ['home.html?pick=1', 'words.html?book=b3', 'index.html?deck=lesson1', 'texts.html?book=b3', 'plan.html', 'unit.html?deck=lesson1', 'modules.html?book=b3', 'sources.html', 'download.html', 'changelog.html']) {
      await page.goto(base + url);
      await page.waitForTimeout(400);
      const lines = await page.evaluate(() => {
        document.querySelector('#versionOk')?.click();
        const solid = color => { const m = color.match(/[\d.]+/g); return m && (m.length < 4 || +m[3] > .03); };
        return [...document.querySelectorAll('body *')].filter(el => {
          const box = el.getBoundingClientRect(), c = getComputedStyle(el);
          if (box.width < 8 || !box.height || box.top > innerHeight || el.type === 'checkbox' || el.closest('#versionUpdateModal, .grammar-hint') || !el.checkVisibility()) return false;
          return ['Top', 'Right', 'Bottom', 'Left'].some(s => parseFloat(c['border' + s + 'Width']) && c['border' + s + 'Style'] !== 'none' && solid(c['border' + s + 'Color']));
        }).map(el => el.id || el.className || el.tagName);
      });
      check('首屏没有描边 ' + url, !lines.length, lines.slice(0, 4).join());
    }
    /* 专注模式的退出按钮要看得清 */
    await page.goto(base + 'index.html?deck=lesson1');
    await page.click('#filterToggle');
    await page.click('#focusToggle');
    await page.waitForTimeout(400);
    check('专注模式退出按钮看得清', await page.evaluate(() => {
      const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return (r * .3 + g * .6 + b * .1) / 255; };
      return lum(getComputedStyle(document.querySelector('#focusToggle')).color) > .8 && lum(getComputedStyle(document.body).backgroundColor) < .2 && /, 0\)|transparent/.test(getComputedStyle(document.querySelector('.unit-header')).backgroundColor);
    }));
    await page.click('#focusToggle');
    /* 一屏里课名只出现一次 */
    for (const [url, name] of [['unit.html?deck=lesson1', '外貌与性格'], ['index.html?deck=lesson1', '外貌与性格']]) {
      await page.goto(base + url);
      await page.waitForTimeout(300);
      const times = await page.evaluate(text => {
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, count = 0;
        while ((n = walk.nextNode())) { const el = n.parentElement; if (el.closest('option, script, #versionUpdateModal') || !n.data.includes(text)) continue; if (el.checkVisibility() && el.getBoundingClientRect().width > 1) count++; }
        const select = document.querySelector('#deckSelect'); if (select && select.checkVisibility()) count++;
        return count;
      }, name);
      check('课名只出现一次 ' + url, times === 1, String(times));
    }
    await page.goto(base + 'unit.html?deck=lesson1');
    check('本课全部：俄语、语法、中文左边对齐', await page.evaluate(() => [...document.querySelectorAll('.unit-card')].slice(0, 12).every(card => {
      const left = s => Math.round(card.querySelector(s).getBoundingClientRect().left);
      return new Set([left('.unit-word'), left('.unit-grammar'), left('.unit-zh-text')]).size === 1;
    })));
    await page.goto(base + 'words.html?book=b1');
    /* 一屏一件事：没看答案前，除了词就只有返回、选课、更多、朗读、前后翻页和「显示答案」 */
    for (const url of ['words.html?book=b3', 'grammar.html?book=b3&lesson=2', 'translations.html?book=b3']) {
      await page.goto(base + url);
      await page.waitForTimeout(500);
      const seen = await page.evaluate(() => { document.querySelector('#versionOk')?.click(); return [...document.querySelectorAll('button, a, select, input')].filter(el => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && el.getBoundingClientRect().top < innerHeight && !el.closest('#versionUpdateModal, #cardBody [data-gap-toggle]')).map(el => el.id || el.className || el.textContent); });
      check('首屏控件不超过 7 个 ' + url, seen.length <= 7, seen.join());
      await page.click('#revealBtn');
      check('看答案后换成评分 ' + url, await page.isVisible('.w-grades') && !await page.isVisible('#revealBtn'));
    }
    await page.click('.bar-title');
    await page.click('#lessonList .w-lesson:nth-child(3)');
    check('标题里可以选课', (await page.innerText('.bar-title')).includes('第 3 课') && !await page.isVisible('#lessonList'));
    await page.goto(base + 'words.html?book=b1');
    await page.click('#filterToggle');
    check('搜索与全书按钮同一行', await page.evaluate(() => Math.abs(document.querySelector('#searchInput').getBoundingClientRect().top - document.querySelector('.study-tools .global-search-toggle').getBoundingClientRect().top) < 3));
    await page.goto(base + 'modules.html?book=b1');
    check('手机上第一册不出现词组入口', !await page.locator('#modPhrase').isVisible() && await page.locator('#modWords').isVisible());
    check('选模块页不放点不开的入口', await page.evaluate(() => [...document.querySelectorAll('.module-list a')].filter(a => a.checkVisibility()).every(a => a.getAttribute('href'))) && !await page.locator('#modTrans').isVisible());
    await page.click('.bar-title');
    await page.click('#bookSwitch [data-b="b2"]');
    await page.waitForURL('**/modules.html?book=b2');
    check('标题里换一册', (await page.innerText('.bar-title')).trim() === '大学俄语 2' && await page.locator('#modPhrase').isVisible());
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base + 'changelog.html');
    if (/^http/.test(base)) check('浏览器里不误报成应用端', (await page.innerText('.log-ends')).startsWith('浏览器端'));
    await page.goto(base + 'download.html');
    check('下载页只摆一个主按钮', await page.locator('.page-primary:visible').count() === 1);
    await page.click('#dlOthers [data-os="android"]');
    check('下载页可换其他设备', await page.isVisible('#apkDownloadBtn') && await page.locator('.page-primary:visible').count() === 1);
    await page.evaluate(() => scrollTo(0, 1e5));
    check('下载页可以滚到底', await page.evaluate(() => document.querySelector('.dl-foot').getBoundingClientRect().bottom <= innerHeight + 1));
    await page.setViewportSize({ width: 1440, height: 1000 });

    // 第 6 课卡片
    await page.goto(base + 'index.html?deck=lesson6&card=1', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });
    const lesson6 = await page.evaluate(() => ({
      total: window.RU_ZH_DECKS_SOURCE.load().find(d => d.id === 'lesson6').cards.length,
      words: Array.from(document.querySelectorAll('.card .word')).map(el => el.textContent).join(' | ')
    }));
    check('第 6 课共 45 张', Number(lesson6.total) === 45, lesson6.total);
    check('第 6 课首卡重音正确', lesson6.words.includes('одноко'), lesson6.words);

    await page.goto(base + 'index.html?deck=lesson7&card=1', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });
    const lesson7Total = String(await page.evaluate(() => window.RU_ZH_DECKS_SOURCE.load().find(d => d.id === 'lesson7').cards.length));
    check('第 7 课共 46 张', Number(lesson7Total) === 46, lesson7Total);

    await page.goto(base + 'index.html?deck=lesson8&card=1', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });
    const lesson8Total = String(await page.evaluate(() => window.RU_ZH_DECKS_SOURCE.load().find(d => d.id === 'lesson8').cards.length));
    check('第 8 课共 43 张', Number(lesson8Total) === 43, lesson8Total);

    await page.goto(base + 'index.html?deck=lesson9&card=1', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });
    const lesson9Total = String(await page.evaluate(() => window.RU_ZH_DECKS_SOURCE.load().find(d => d.id === 'lesson9').cards.length));
    check('第 9 课共 33 张', Number(lesson9Total) === 33, lesson9Total);

    await page.goto(base + 'index.html?deck=lesson1', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });

    await page.click('#filterToggle');
    await page.fill('#searchInput', 'длинная');
    const ruSearch = await poll(async () => {
      const words = (await page.locator('.card .word').allTextContents()).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return words.includes('длинные') ? words : null;
    }, 8000);
    check('搜索过滤（俄语词形还原）', !!ruSearch, String(ruSearch));
    check('俄语搜索高亮', await poll(async () => (await page.locator('.search-hl').count()) > 0, 5000));

    await page.fill('#searchInput', '长发');
    const zhText = await poll(async () => {
      const text = await page.locator('.zh-text').textContent();
      return text && text.includes('长发') ? text : null;
    }, 8000);
    check('中文释义搜索', !!zhText, String(zhText));
    check('中文搜索高亮', await poll(async () => (await page.locator('.zh-text .search-hl').count()) > 0, 5000));

    await page.fill('#searchInput', '');
    await poll(async () => (await page.locator('.card .word').count()) > 0, 5000);
    // 等搜索防抖（约 300ms）落地，否则翻页会被后续 refreshVisible 覆盖
    await page.waitForTimeout(800);
    await page.click('[data-mode="ru"]');
    check('俄→汉模式', await poll(async () => {
      const count = await page.locator('.zh-wrap').count();
      return count === 0 || await page.locator('.zh-wrap').first().isHidden();
    }, 5000));
    await page.click('[data-mode="both"]');
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    check('Esc 收起设置', !await page.isVisible('#studySheet'));

    const before = Number(await page.evaluate(() => document.getElementById('jumpInput')?.value));
    await page.click('#nextBtn');
    const afterNext = await poll(async () => {
      const value = Number(await page.evaluate(() => document.getElementById('jumpInput')?.value));
      return value === before + 1 ? value : null;
    }, 6000);
    check('下一页', !!afterNext, before + ' -> ' + (await page.evaluate(() => document.getElementById('jumpInput')?.value)));
    const beforePrev = Number(await page.evaluate(() => document.getElementById('jumpInput')?.value));
    await page.click('#prevBtn');
    const afterPrev = await poll(async () => {
      const value = Number(await page.evaluate(() => document.getElementById('jumpInput')?.value));
      return value === beforePrev - 1 ? value : null;
    }, 6000);
    check('上一页', !!afterPrev, beforePrev + ' -> ' + (await page.evaluate(() => document.getElementById('jumpInput')?.value)));

    const sw = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return -1;
      const states = [];
      for (let i = 0; i < 40; i++) {
        const reg = await navigator.serviceWorker.getRegistration();
        const state = reg ? (reg.active ? 'active' : reg.installing ? 'installing' : reg.waiting ? 'waiting' : 'idle') : 'none';
        if (states[states.length - 1] !== state) states.push(state);
        if (reg && (reg.active || reg.installing || reg.waiting)) return 1;
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return states.join('>');
    });
    check('Service Worker 注册', sw === 1, String(sw));

    const texts = await context.newPage();
    watch(texts, 'texts');
    await texts.goto(base + 'texts.html?book=b2', { waitUntil: 'load' });
    await texts.waitForSelector('.text-item', { timeout: 15000 });
    const expectedTexts = await texts.evaluate(() => {
      const secs = Array.isArray(window.RU_ZH_TEXTS_B2_SECTIONS) ? window.RU_ZH_TEXTS_B2_SECTIONS : [];
      return { total: secs.length, units: new Set(secs.map(s => s.lesson)).size };
    });
    check('文本库篇数与数据一致', await texts.locator('.text-item').count() === expectedTexts.total,
      String(await texts.locator('.text-item').count()) + ' vs ' + expectedTexts.total);
    check('文本库 12 课', expectedTexts.units === 12 && await texts.locator('.text-unit').count() >= 1,
      'units=' + expectedTexts.units + ' headings=' + await texts.locator('.text-unit').count());

    if (await texts.locator('#versionOk').count()) await texts.click('#versionOk');
    await texts.click('#searchBtn');
    await texts.fill('#textSearch', '至今');
    check('中文词组命中并高亮', await poll(async () => (await texts.locator('.search-hl').allTextContents()).includes('至今'), 8000));
    await texts.fill('#textSearch', 'шёл');
    check('不规则过去式匹配其他词形', await poll(async () => (await texts.locator('.search-hl').allTextContents()).some(w => /^ид/i.test(w)), 8000));
    await texts.fill('#textSearch', 'квартира');
    check('文本库搜索（俄语）', await poll(async () => (await texts.locator('.text-result').count()) > 0, 8000));
    await texts.fill('#textSearch', 'университет');
    check('文本库搜索（俄语第二词）', await poll(async () => (await texts.locator('.text-result').count()) > 0, 8000));
    check('搜索时目录让开', !await texts.isVisible('#textsList'));
    await texts.fill('#textSearch', '');
    check('清空搜索恢复列表', await poll(async () => (await texts.locator('.text-item').count()) === expectedTexts.total, 8000));

    const firstTitle = (await texts.innerText('.text-item')).trim();
    await texts.locator('.text-item').first().click();
    await texts.waitForSelector('#reader:not([hidden])');
    check('打开课文只剩正文', (await texts.innerText('.bar-title')).trim() === firstTitle && (await texts.innerText('#reader')).length > 80 && !await texts.isVisible('#textsList') && !await texts.isVisible('#searchBtn'));
    await texts.click('.reader-next');
    check('读完可接下一篇', (await texts.innerText('.bar-title')).trim() !== firstTitle);
    await texts.click('.bar-back');
    check('返回目录', await texts.isVisible('#textsList') && await texts.isHidden('#reader'));
    await texts.goto(base + 'texts.html');
    await texts.waitForURL('**/texts.html?book=*');
    check('课文页直接进入一册', await texts.locator('.text-item').count() > 0);
    await texts.goto(base + 'texts.html?book=b3');
    const merged = await texts.evaluate(() => {
      const all = [...window.RU_ZH_SOURCE_SECTIONS, ...window.RU_ZH_EXTRA_TEXTS.sections];
      return [new Set(all.map(s => s.id)).size, new Set(all.map(s => s.unit)).size].join();
    });
    check('第三册目录与两个数据源一致', [await texts.locator('.text-item').count(), await texts.locator('.text-unit').count()].join() === merged, merged);

    const planPage = await context.newPage();
    watch(planPage, 'plan');
    await planPage.goto(base + 'plan.html');
    if (await planPage.locator('#versionOk').count()) await planPage.click('#versionOk');
    const fullPlan = await planPage.innerText('#startBtn');
    await planPage.click('#startBtn');
    await planPage.waitForURL('**/index.html?plan=1');
    check('计划张数与实际一致', await poll(async () => fullPlan.includes(' ' + await planPage.locator('#jumpTotal').textContent() + ' 张'), 8000), fullPlan);
    await planPage.goto(base + 'words.html?book=b2');
    await planPage.waitForSelector('.w-lesson.active', { state: 'attached' });
    check('没有主题名的课不重复课号', ((await planPage.locator('.bar-title').textContent()).match(/课/g) || []).length === 1);
    await planPage.goto(base + 'plan.html');
    await planPage.locator('.unit-check').first().uncheck();
    check('计划按钮显示所选张数', /开始 · \d+ 张/.test(fullPlan) && await planPage.innerText('#startBtn') !== fullPlan);
    await planPage.click('.bar-title');
    await planPage.click('#clearAll');
    check('清空后不能开始', await planPage.isDisabled('#startBtn'));
    await planPage.click('[data-mode="custom"]');
    check('换学习方式后面板收起', (await planPage.innerText('.bar-title')).includes('自选词组') && await planPage.isHidden('#planSheet'));
    await planPage.locator('.card-check').first().check();
    await planPage.click('#startBtn');
    await planPage.waitForURL('**/index.html?plan=1');
    check('自选一张即可开始', await poll(async () => (await planPage.locator('#jumpTotal').textContent()) === '1', 8000));
    await planPage.close();

    const sourcePage = await context.newPage();
    watch(sourcePage, 'sources');
    await sourcePage.goto(base + 'sources.html', { waitUntil: 'load' });
    if (await sourcePage.locator('#versionOk').count()) await sourcePage.click('#versionOk');
    check('没查之前不铺结果', await sourcePage.locator('.source-result').count() === 0);
    await sourcePage.fill('#sourceSearch', 'длинная');
    check('来源页词形还原', await poll(async () => (await sourcePage.locator('.source-result').count()) > 0, 8000));
    await sourcePage.fill('#sourceSearch', '长发');
    check('来源页中文搜索高亮', await poll(async () => (await sourcePage.locator('.source-result-zh .source-hl').count()) > 0, 8000));

    // 挖空训练：标记两个词后应出现挖空
    await page.goto(base + 'index.html?deck=lesson6', { waitUntil: 'load' });
    if (await page.locator('#versionOk').count()) await page.click('#versionOk');
    await page.waitForSelector('.card .word', { timeout: 15000 });
    await page.fill('#jumpInput', '9');
    await page.press('#jumpInput', 'Enter');
    await page.waitForTimeout(300);
    if (await page.locator('#studyFilters').isHidden()) await page.click('#filterToggle');
    await page.click('#gapBtn');
    const chipCount = await page.locator('[data-gap-toggle]').count();
    if (chipCount >= 2) {
      await page.locator('[data-gap-toggle]').nth(0).click();
      await page.locator('[data-gap-toggle]').nth(2).click();
    }
    await page.click('#filterToggle');
    await page.click('#gapBtn');
    const blanks = await page.locator('.gap-blank').count();
    check('挖空训练可标记并挖空', chipCount >= 2 && blanks >= 2, 'chips=' + chipCount + ' blanks=' + blanks);
    if (blanks > 0) {
      await page.locator('[data-gap-reveal]').first().click();
      check('挖空可点击显示', await page.locator('.gap-blank').count() === blanks - 1);
    }

    const book = await context.newPage();
    watch(book, 'book');
    await book.goto(base + 'book.html?book=b3', { waitUntil: 'load' });
    check('书页直开重定向到模块页', book.url().includes('modules.html') && book.url().includes('book=b3'));
    await book.goto(base + 'unit.html?deck=lesson6', { waitUntil: 'load' });
    if (await book.locator('#versionOk').count()) await book.click('#versionOk');
    const gridTexts = await book.locator('#unitGrid .unit-ru .unit-word').allTextContents();
    check('课内卡片无方括号残留', gridTexts.length > 0 && gridTexts.every(function (t) { return t.indexOf('[') === -1; }),
      String(gridTexts.filter(function (t) { return t.indexOf('[') !== -1; }).slice(0, 2).join(' / ')));

    await book.click('.bar-title');
    await book.click('#deckSheet [data-deck="lesson7"]');
    check('标题里换课', book.url().includes('deck=lesson7') && (await book.getAttribute('#startStudy', 'href')).includes('lesson7'));
    await book.goto(base + 'unit.html?deck=b2-1', { waitUntil: 'load' });
    if (await book.locator('#versionOk').count()) await book.click('#versionOk');
    await book.click('#moreBtn');
    await book.fill('#filterInput', 'zzzz');
    check('本课筛选', await book.locator('.unit-card').count() === 0 && await book.locator('#empty').evaluate(el => !el.hidden));
    await book.fill('#filterInput', '');
    check('整课切换后进入对应词组', (await book.getAttribute('[data-mod="phrase"]', 'href')).endsWith('deck=b2-1'));

    const single = await context.newPage();
    watch(single, 'single');
    await single.goto(base + 'single.html', { waitUntil: 'load' });
    check('单文件版可打开', await poll(async () => (await single.locator('.card .word').count()) > 0, 10000));

    const quiz = await context.newPage();
    watch(quiz, 'quiz');
    await quiz.goto(base + 'index.html?quiz=1&n=3&dir=ru&scope=all', { waitUntil: 'load' });
    await quiz.waitForSelector('#quizHud', { timeout: 15000 });
    check('抽查页显示题号', (await quiz.textContent('#quizStep')).includes('/ 3'));
    check('抽查模式隐藏翻页', await quiz.locator('.pager').evaluate(el => getComputedStyle(el).display === 'none'));
    const beforeReview = await quiz.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('yaka-progress-v0.2') || '{}');
      return Object.keys(p).filter(k => p[k] === 'review').length;
    });
    await quiz.keyboard.press('Space');
    check('抽查空格显示答案', await poll(async () => (await quiz.locator('.zh-wrap').count()) > 0, 5000));
    await quiz.keyboard.press('1');
    const afterReview = await quiz.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('yaka-progress-v0.2') || '{}');
      return Object.keys(p).filter(k => p[k] === 'review').length;
    });
    check('抽查答错自动进错题本', afterReview === beforeReview + 1, beforeReview + '->' + afterReview);
    await quiz.keyboard.press('Space');
    await quiz.keyboard.press('2');
    await quiz.keyboard.press('Space');
    await quiz.keyboard.press('2');
    check('抽查结束显示结果', (await quiz.textContent('#cardBody')).includes('正确率'));
    check('抽查结果可再来一组', await quiz.locator('#quizFooter [data-quiz="again"]').count() === 1);

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mp = await mobile.newPage();
    watch(mp, 'mobile');
    await mp.goto(base + 'index.html?deck=lesson1', { waitUntil: 'load' });
    await mp.waitForSelector('.card .word', { timeout: 15000 });
    const overflow = await mp.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
    check('390px 无横向溢出', overflow.scroll <= overflow.inner + 1, overflow.scroll + '>' + overflow.inner);
    await mp.click('#filterToggle');
    await mp.click('#focusToggle');
    check('手机专注模式保留退出入口', await mp.isVisible('#focusToggle') && (await mp.innerText('#focusToggle')).includes('退出'));
    await mp.click('#focusToggle', { timeout: 3000 });
    check('手机退出专注模式', !(await mp.locator('body.mode-focus').count()));
    await mp.goto(base + 'words.html?book=b1');
    await mp.waitForSelector('.wrow.active', { state: 'attached' });
    await mp.click('#revealBtn');
    check('默认只显示例句', await mp.isVisible('#exBox') && !await mp.isVisible('#wordList'));
    const recording = await mp.evaluate(() => {
      const button = document.querySelector('#cardBody .tts-btn');
      const audio = button.getAttribute('data-audio') || '';
      const original = window.tangoSpeak;
      const calls = [];
      window.tangoSpeak = (url, text, lang) => { calls.push([url, text, lang]); return true; };
      const engineReady = typeof original === 'function' && typeof window.tangoAudioSeq === 'number';
      button.click();
      window.tangoSpeak = original;
      return { audio, engineReady, calls };
    });
    check('单词朗读优先使用上行录音', recording.engineReady && /^https:\/\/upload\.wikimedia\.org\//.test(recording.audio) &&
      recording.calls.length === 1 && recording.calls[0][0] === recording.audio && recording.calls[0][1] === 'мама' && recording.calls[0][2] === 'ru-RU', JSON.stringify(recording));
    const playback = await mp.evaluate(() => {
      const spoken = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        cancel() {}, getVoices() { return []; }, speak(utterance) { spoken.push(utterance); }
      } });
      const button = document.querySelector('#cardBody .tts-btn');
      button.removeAttribute('data-audio');
      const icon = button.querySelector('[data-icon]');
      const loaded = getComputedStyle(icon).maskImage.includes('data:image/svg+xml');
      button.click();
      spoken[0].onstart();
      button.click();
      spoken[1].onstart();
      spoken[0].onend();
      const playing = icon.dataset.icon === 'audio-lines';
      spoken[1].onend();
      delete window.speechSynthesis;
      return loaded && playing && icon.dataset.icon === 'volume-2';
    });
    check('朗读图标与连续播放状态同步', playback);
    await mp.click('[aria-controls="formSection"]');
    check('切换到词形', await mp.isVisible('#formBox') && !await mp.isVisible('#exBox'));
    await mp.click('.reference-picker button:last-child');
    check('切换本课列表', await mp.isVisible('.wrow.active'));
    await mp.click('#filterToggle');
    check('第一册语法入口', await mp.isVisible('[data-mod="grammar"]') && (await mp.getAttribute('[data-mod="grammar"]', 'href')).endsWith('book=b1'));
    await mp.check('#shuffleChk');
    await mp.keyboard.press('Escape');
    check('收起后显示随机状态', (await mp.innerText('#filterToggle')).includes('随机'));
    const first = await mp.getAttribute('.wrow.active', 'data-id');
    await mp.click('#nextBtn');
    await mp.click('#prevBtn');
    check('乱序前后切换保持顺序', first === await mp.getAttribute('.wrow.active', 'data-id'));
    await mp.click('#filterToggle');
    await mp.click('[data-global-search]');
    await mp.fill('#searchInput', 'вне́шность');
    const target = mp.locator('.global-result[href*="words.html?book=b3"]').first();
    await target.waitFor({ timeout: 8000 });
    const targetId = new URL(await target.getAttribute('href'), base).searchParams.get('word');
    check('全书搜索保留当前卡片', first === await mp.getAttribute('.wrow.active', 'data-id'));
    await target.click();
    await mp.waitForURL('**/words.html?book=b3&word=*');
    check('带重音搜索后跳转到乱序中的目标单词', targetId === await mp.getAttribute('.wrow.active', 'data-id'));
    await mp.goto(base + 'grammar.html?book=b3&lesson=2&idx=3');
    check('乱序下语法链接定位到指定题目', await mp.getAttribute('.grow.active', 'data-i') === '3');
    /* 回归：旧键迁移、删除课程跨页、嵌套弹窗 Esc、模块链接与下载链接 */
    {
      const qaSeed = async (ctx) => ctx.addInitScript(() => { try { if (!localStorage.getItem('yaka-version-seen-v1')) localStorage.setItem('yaka-version-seen-v1', '2.19.1'); } catch (e) {} });
      const qa = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await qaSeed(qa);
      const qp = await qa.newPage(); watch(qp, 'qa');
      await qp.goto(base + 'index.html?deck=lesson1&study=1', { waitUntil: 'load' }); await qp.waitForTimeout(500);
      if (!(await qp.isVisible('#studySheet'))) await qp.click('#filterToggle');
      await qp.click('#importBtn'); await qp.waitForTimeout(180);
      await qp.click('#renameDeckBtn'); await qp.waitForTimeout(150);
      await qp.keyboard.press('Escape'); await qp.waitForTimeout(200);
      check('取消嵌套弹窗不关闭底层导入窗', await qp.locator('.ui-dialog').count() === 0 && await qp.isVisible('#importModal'));
      await qp.click('#closeModal'); await qp.waitForTimeout(150);

      await qp.goto(base + 'index.html?deck=lesson2&study=1', { waitUntil: 'load' }); await qp.waitForTimeout(450);
      if (!(await qp.isVisible('#studySheet'))) await qp.click('#filterToggle');
      await qp.click('#importBtn'); await qp.waitForTimeout(180);
      await qp.click('#deleteDeckBtn'); await qp.waitForTimeout(180);
      if (await qp.locator('.ui-dialog-panel [data-ui-ok]').count()) { await qp.click('.ui-dialog-panel [data-ui-ok]'); await qp.waitForTimeout(250); }
      await qp.reload(); await qp.waitForTimeout(450);
      check('删除内置课后刷新不复活', await qp.locator('#railList [data-deck="lesson2"]').count() === 0);
      await qp.goto(base + 'unit.html?deck=lesson2', { waitUntil: 'load' }); await qp.waitForTimeout(400);
      check('删除内置课后本课全部不再显示该课', !(await qp.innerText('.bar-title')).includes('第 2 课'), await qp.innerText('.bar-title'));

      await qp.goto(base + 'grammar.html?book=b3', { waitUntil: 'load' }); await qp.waitForTimeout(400);
      const nav = await qp.evaluate(() => [...document.querySelectorAll('.module-switch a')].map(a => ({ mod: a.dataset.mod, href: a.getAttribute('href') })));
      check('语法页 b3 模块链接带 book', nav.find(x => x.mod === 'words')?.href === 'words.html?book=b3' && nav.find(x => x.mod === 'grammar')?.href === 'grammar.html?book=b3', JSON.stringify(nav));
      await qp.goto(base + 'grammar.html?book=b2', { waitUntil: 'load' }); await qp.waitForTimeout(400);
      check('语法页 b2 隐藏翻译入口', await qp.locator('.module-switch [data-mod="trans"]').evaluate(el => !el.checkVisibility()));

      await qp.goto(base + 'download.html', { waitUntil: 'load' }); await qp.waitForTimeout(250);
      const dl = await qp.evaluate(() => ['winDownloadBtn', 'macDownloadBtn', 'macZipBtn'].map(id => document.getElementById(id)?.getAttribute('href') || ''));
      check('下载页资源名与 Yaka 发布一致', dl[0].includes('Yaka-Setup.exe') && dl[1].includes('Yaka-mac.dmg') && dl[2].includes('Yaka-mac-intel.zip'), dl.join(' | '));

      await qa.close();
      {
        const qa3 = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await qaSeed(qa3);
        const qp3 = await qa3.newPage(); watch(qp3, 'qa-lemma');
        await qp3.goto(base + 'index.html?deck=lesson2&card=23&mode=both', { waitUntil: 'load' }); await qp3.waitForTimeout(650);
        await qp3.locator('.reference-picker button').filter({ hasText: '词形原型' }).click(); await qp3.waitForTimeout(180);
        const lemmaText = await qp3.locator('#lemmaList').innerText();
        check('词组侧栏显示词形原型', /скро́мный/.test(lemmaText) && /засте́нчивость/.test(lemmaText) && /страда́ть/.test(lemmaText), lemmaText.slice(0, 120));
        check('词组侧栏动词显示未完成体与完成体', /未完成体/.test(lemmaText) && /完成体/.test(lemmaText) && /пострада́ть/.test(lemmaText), lemmaText.slice(0, 180));
        await qp3.goto(base + 'index.html?deck=lesson2&card=23&mode=zh', { waitUntil: 'load' }); await qp3.waitForTimeout(550);
        await qp3.locator('.reference-picker button').filter({ hasText: '词形原型' }).click(); await qp3.waitForTimeout(150);
        check('词组侧栏未显示答案前不泄露原型', (await qp3.locator('#lemmaList').innerText()).includes('显示答案后'));
        await qp3.click('#revealBtn'); await qp3.waitForTimeout(300);
        check('词组侧栏显示答案后出现原型与体对', await qp3.locator('#lemmaList .lemma-item').count() >= 4 && /未完成体/.test(await qp3.locator('#lemmaList').innerText()));
        await qa3.close();
      }

      const qa2 = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      await qa2.addInitScript(() => {
        try {
          if (!localStorage.getItem('__qa_seed')) {
            localStorage.setItem('ru-zh-unified-progress-v1', JSON.stringify({ 'w:dx3-01-001': { g: 3, due: Date.now() + 86400000, seen: 1, last: Date.now() } }));
            localStorage.setItem('__qa_seed', '1');
          }
          if (!localStorage.getItem('yaka-version-seen-v1')) localStorage.setItem('yaka-version-seen-v1', '2.19.1');
        } catch (e) {}
      });
      const qp2 = await qa2.newPage(); watch(qp2, 'qa-migrate');
      await qp2.goto(base + 'words.html?book=b3', { waitUntil: 'load' }); await qp2.waitForTimeout(550);
      const mig = await qp2.evaluate(() => ({ y: localStorage.getItem('yaka-unified-progress-v1') || '', m: localStorage.getItem('yaka-migrated-v1') || '' }));
      check('直接打开学习页也会迁移旧进度键', mig.y.includes('dx3-01-001') && mig.m === '1', JSON.stringify(mig));
      await qa2.close();
    }
    await mobile.close();
    await context.close();
  } finally {
    await browser.close();
    server.close();
  }

  console.log(results.join('\n'));
  const failed = results.filter(line => line.startsWith('FAIL'));
  if (failed.length) {
    console.log('\n--- 失败诊断 ---');
    console.log(failed.join('\n'));
    if (diagnostics.length) console.log(diagnostics.slice(0, 40).join('\n'));
    process.exit(1);
  }
})().catch(err => { console.error(err); process.exit(1); });
