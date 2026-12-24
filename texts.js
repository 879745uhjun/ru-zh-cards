(function () {
  'use strict';

  // 桌面端不再打包 sources/ 里的 PDF：应用端把链接指向线上站点，
  // 点开由系统浏览器/PDF 阅读器打开（WebView2 的 NewWindowRequested 会转给系统）。
  function isAppShell() {
    return location.hostname === 'app.local' ||
      location.hostname === 'ruzh' ||
      document.documentElement.className.indexOf('app-ui') !== -1;
  }

  function pdfHref(pdf, page) {
    var href = String(pdf || '') + '#page=' + encodeURIComponent(String(page || '1'));
    if (isAppShell()) href = 'https://879745uhjun.github.io/ru-zh-cards/' + href;
    return href;
  }


  var BOOK = (function () { var b = new URLSearchParams(location.search).get('book'); return (b === 'b1' || b === 'b2' || b === 'b3') ? b : null; })();
  if (!BOOK) {
    /* 不再单独停一页选书：直接进上次用的那册，标题里可以换 */
    var recent = null;
    try { recent = localStorage.getItem('ru-zh-cards-home-book-v1'); } catch (e) {}
    location.replace('texts.html?book=' + (/^b[123]$/.test(recent) ? recent : 'b3') + location.hash);
    return;
  }
  var map = window.RU_ZH_SOURCES || {};
  var extra = !BOOK || BOOK === 'b3' ? (window.RU_ZH_EXTRA_TEXTS || {}) : {};
  var INDEX = BOOK === 'b2' ? (window.RU_ZH_TEXT_SEARCH_B2 || { sections: [], unitTitles: {} })
    : BOOK === 'b1' ? (window.RU_ZH_TEXT_SEARCH_B1 || { sections: [], unitTitles: {} })
    : (window.RU_ZH_TEXT_SEARCH || { sections: [], unitTitles: {} });
  var seen = {};
  var sections = BOOK === 'b2' ? (window.RU_ZH_TEXTS_B2_SECTIONS || []).slice() : BOOK === 'b1' ? (window.RU_ZH_TEXTS_B1_SECTIONS || []).slice() : (Array.isArray(window.RU_ZH_SOURCE_SECTIONS) ? window.RU_ZH_SOURCE_SECTIONS.slice() : []);
  (extra.sections || []).forEach(function (source) {
    if (!sections.some(function (item) { return item.id === source.id; })) sections.push(source);
  });
  if (!sections.length) {
    Object.keys(map).forEach(function (key) {
      (map[key] || []).forEach(function (source) {
        var id = [source.unit, source.kind, source.number].join('|');
        if (seen[id]) return;
        seen[id] = true;
        sections.push(source);
      });
    });
  }

  var byId = new Map(sections.map(function (s) { return [s.id, s]; }));

  function unitNumber(source) {
    var m = String(source.unit || '').match(/(\d+)/);
    return m ? Number(m[1]) : 99;
  }
  function kindOrder(source) { return source.kind === '对话' ? 0 : 1; }
  function numberOrder(source) {
    var m = String(source.number || '').match(/(\d+)/);
    return m ? Number(m[1]) : 99;
  }
  sections.sort(function (a, b) {
    return unitNumber(a) - unitNumber(b) || kindOrder(a) - kindOrder(b) || numberOrder(a) - numberOrder(b);
  });

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]);
    });
  }

  function sourceText(source) {
    if (!source) return '';
    if (source.text) return source.text;
    var store = window.RU_ZH_SOURCE_TEXTS || {};
    var extraStore = (window.RU_ZH_EXTRA_TEXTS || {}).texts || {};
    var key = source.textKey || source.id;
    return key ? (store[key] || extraStore[key] || '') : '';
  }

  function dialogueHtml(text) {
    var lines = String(text || '').replace(/\r/g, '').split(/\n+/).map(function (line) {
      return line.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    return lines.map(function (line) {
      return '<p class="source-paragraph dialogue-line">' + escapeHtml(line) + '</p>';
    }).join('');
  }

  function paragraphs(text) {
    var raw = String(text || '').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!raw) return '<p>暂无全文。</p>';
    var sentences = raw.split(/(?<=[.!?])\s+/);
    var groups = [];
    for (var i = 0; i < sentences.length; i += 2) groups.push(sentences.slice(i, i + 2).join(' '));
    return groups.map(function (group) { return '<p>' + escapeHtml(group) + '</p>'; }).join('');
  }

  function bodyHtml(source) {
    var text = sourceText(source);
    return source.kind === '对话' ? dialogueHtml(text) : paragraphs(text);
  }

  var UNIT_TITLES = INDEX.unitTitles || {};

  function itemTitle(source) {
    var itemNo = (String(source.number || '').match(/(\d+)/) || [])[1] || '';
    if (source.kind === '对话') return 'Диалог ' + itemNo;
    var textTitle = String(source.title || '').replace(/^Урок\s*\d+\s*·\s*/, '').trim() || 'Текст';
    return textTitle === 'Текст' ? 'Текст' : 'Текст · ' + textTitle;
  }

  function itemHtml(source) {
    return '<a class="text-item" href="#' + encodeURIComponent(source.id) + '">' + escapeHtml(itemTitle(source)) + '</a>';
  }

  var groups = {};
  sections.forEach(function (source) {
    var key = source.unit || '未分课';
    (groups[key] = groups[key] || []).push(source);
  });
  var list = document.getElementById('textsList');
  list.innerHTML = Object.keys(groups).sort(function (a, b) {
    var ma = String(a).match(/(\d+)/), mb = String(b).match(/(\d+)/);
    return (ma ? Number(ma[1]) : 99) - (mb ? Number(mb[1]) : 99);
  }).map(function (unit) {
    var items = groups[unit];
return '<section class="text-unit"><h2>' + escapeHtml(unit) + (UNIT_TITLES[unit] ? ' · ' + escapeHtml(UNIT_TITLES[unit]) : '') + '</h2>' + items.map(itemHtml).join('') + '</section>';
  }).join('');

  /* 顶栏：标题换课本，右边搜索；打开一篇后，标题是篇名，返回回到目录 */
  var names = { b1: '大学俄语 1', b2: '大学俄语 2', b3: '大学俄语 3' };
  var searchBox = document.getElementById('textSearchBox'), reader = document.getElementById('reader');
  var picker = document.getElementById('bookSwitch');
  picker.querySelector('[data-b="' + BOOK + '"]').setAttribute('aria-current', 'page');
  var bar = window.pageBar({ back: 'modules.html?book=' + BOOK, titleSheet: picker, action: { id: 'searchBtn', label: '搜索', icon: 'search', run: function () {
    searchBox.hidden = !searchBox.hidden;
    if (searchBox.hidden) { input.value = ''; reset(); } else input.focus();
  } } });
  var back = bar.element.querySelector('.bar-back'), readFrom = 0;
  function route() {
    var id = decodeURIComponent(location.hash.slice(1)), source = byId.get(id), at = sections.indexOf(source);
    var reading = !!source;
    if (reading && !document.body.classList.contains('reading')) readFrom = scrollY;
    document.body.classList.toggle('reading', reading);
    reader.hidden = !reading;
    back.href = reading ? 'texts.html?book=' + BOOK : 'modules.html?book=' + BOOK;
    bar.title(reading ? itemTitle(source) : names[BOOK]);
    if (!reading) { reader.innerHTML = ''; scrollTo(0, readFrom); return; }
    var next = sections[at + 1];
    reader.innerHTML = bodyHtml(source) +
      '<p class="reader-end" lang="zh-CN">' + (next ? '<a class="reader-next" href="#' + encodeURIComponent(next.id) + '">下一篇</a>' : '') +
      (source.pdf ? '<a target="_blank" rel="noopener" href="' + escapeHtml(pdfHref(source.pdf, source.pdfPage)) + '">原书第 ' + escapeHtml(source.page || source.pdfPage || '1') + ' 页</a>' : '') + '</p>';
    scrollTo(0, 0);
  }
  back.addEventListener('click', function (event) {
    if (!location.hash) return;
    event.preventDefault();
    history.pushState(null, '', 'texts.html?book=' + BOOK);
    route();
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', route);

  var input = document.getElementById('textSearch');
  var clearBtn = document.getElementById('textSearchClear');
  var results = document.getElementById('textSearchResults');
  var hint = document.getElementById('textSearchHint');
  if (!input || !results) return;

  // The module and book index are local assets, including in file:// builds.
  async function loadSearch() {
    var go = new Go();
    var bytes = Uint8Array.from(atob(window.KORPUS_WASM_GZIP), function (c) { return c.charCodeAt(0); });
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    var module = await WebAssembly.instantiate(await new Response(stream).arrayBuffer(), go.importObject);
    go.run(module.instance);
    var passages = INDEX.sections.map(function (item) {
      var source = byId.get(item.id);
      if (!source) throw new Error('找不到课文 ' + item.id);
      return Object.assign({}, item, { text: sourceText(source) });
    });
    if (passages.length !== sections.length || !korpusLoad(JSON.stringify({ sections: passages, forms: INDEX.forms }))) {
      throw new Error('课文索引和内容不一致');
    }
  }

  var ready = loadSearch().then(function () { return true; }, function (error) {
    console.error(error);
    return false;
  });

  function resultHtml(hit) {
    var source = byId.get(hit.id);
    return '<a class="text-result" href="#' + encodeURIComponent(source.id) + '">' +
      '<span class="text-result-title">' + escapeHtml(source.unit) + ' · ' + escapeHtml(itemTitle(source)) + '</span>' +
      '<span class="text-result-snippet">' + escapeHtml(hit.before) + '<mark class="search-hl">' + escapeHtml(hit.match) + '</mark>' + escapeHtml(hit.after) + '</span></a>';
  }

  async function render(query) {
    var loaded = await ready;
    if (input.value.trim() !== query) return;
    if (!loaded) {
      hint.textContent = '搜索索引加载失败，请重新打开课文页。';
      return;
    }
    var hits = JSON.parse(korpusSearch(query));
    results.hidden = false;
    list.hidden = true;
    clearBtn.hidden = false;
    hint.textContent = '找到 ' + hits.length + ' 篇';
    if (!hits.length) {
      results.innerHTML = '<p class="text-search-empty">没有找到包含“' + escapeHtml(query) + '”的对话或课文。</p>';
      return;
    }
    results.innerHTML = hits.map(resultHtml).join('');
  }

  function reset() {
    results.hidden = true;
    results.innerHTML = '';
    list.hidden = false;
    clearBtn.hidden = true;
    hint.textContent = '';
  }

  input.addEventListener('input', function () {
    var value = input.value.trim();
    if (!value) { reset(); return; }
    render(value);
  });
  clearBtn.addEventListener('click', function () {
    input.value = '';
    reset();
    input.focus();
  });

  reset();
  route();
})();
