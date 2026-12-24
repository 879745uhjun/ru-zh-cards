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

  function routeLabel(source) {
    var lessonNo = (String(source.unit || '').match(/(\d+)/) || [])[1] || '';
    var itemNo = (String(source.number || '').match(/(\d+)/) || [])[1] || '';
    return source.kind === '对话'
      ? 'Урок ' + lessonNo + ' · Диалог ' + itemNo
      : 'Урок ' + lessonNo + ' · Текст ' + itemNo;
  }

  function itemHtml(source) {
    return '<details class="text-item">' +
      '<summary>' +
        '<span class="text-item-copy">' +
          '<span class="text-item-route">' + escapeHtml(routeLabel(source)) + '</span>' +
          '<span class="text-item-title">' + escapeHtml(itemTitle(source)) + '</span>' +
          '<span class="text-item-meta">' + (source.page ? '第 ' + escapeHtml(source.page) + ' 页' : '') + ' · 点击展开全文</span>' +
        '</span>' +
        '<span class="text-item-arrow" aria-hidden="true">⌄</span>' +
      '</summary>' +
      '<div class="text-body">' + bodyHtml(source) +
        (source.pdf ? '<div class="text-pdf-row"><a class="unit-btn" target="_blank" rel="noopener" href="' + escapeHtml(pdfHref(source.pdf, source.pdfPage)) + '">查看原 PDF · 第 ' + escapeHtml(source.pdfPage || '1') + ' 页</a></div>' : '') +
      '</div>' +
    '</details>';
  }

  var groups = {};
  sections.forEach(function (source) {
    var key = source.unit || '未分课';
    (groups[key] = groups[key] || []).push(source);
  });
  var list = document.getElementById('textsList');
  if (!BOOK) {
    var _sw = document.querySelector('.text-search');
    if (_sw) _sw.style.display = 'none';
    var _counts = { b1: (window.RU_ZH_TEXTS_B1_SECTIONS || []).length, b2: (window.RU_ZH_TEXTS_B2_SECTIONS || []).length, b3: sections.length };
    var _card = function (b, num, sub) {
      return '<a class="texts-bookcard" href="texts.html?book=' + b + '"><span class="texts-bookcard-num">' + num + '</span>' +
        '<span class="texts-bookcard-body"><span class="texts-bookcard-name">大学俄语 ' + num + '</span>' +
        '<span class="texts-bookcard-sub">' + sub + '</span>' +
        '<span class="texts-bookcard-meta">' + _counts[b] + ' 篇对话与课文</span></span><span class="texts-bookcard-arrow">→</span></a>';
    };
    list.innerHTML = '<div class="texts-bookpick">' + _card('b3', '3', '新东方大学俄语 · 第三册') + _card('b2', '2', '新东方大学俄语 · 第二册') + _card('b1', '1', '新东方大学俄语 · 第一册') + '</div>';
    var _php = document.querySelector('.texts-hero p');
    if (_php) _php.textContent = '先选一本书，再看对应课本的对话与课文。';
    var _peb = document.querySelector('.texts-hero .unit-eyebrow');
    if (_peb) _peb.textContent = 'ТЕКСТЫ · 3 КНИГИ';
    return;
  }
  (function () {
    var _units = {};
    sections.forEach(function (s) { _units[s.unit] = 1; });
    var _uc = Object.keys(_units).length;
    var _pt = document.querySelector('.page-title-block p');
    if (_pt) _pt.textContent = _uc + ' 课 · ' + sections.length + ' 篇对话与课文';
    var _hp = document.querySelector('.texts-hero p');
    if (_hp && BOOK !== 'b3') _hp.textContent = '按课次整理 ' + _uc + ' 课 ' + sections.length + ' 篇对话与课文（俄语原文）。展开查看全文。';
    var _eb = document.querySelector('.texts-hero .unit-eyebrow');
    if (_eb) _eb.textContent = 'ТЕКСТЫ · ' + _uc + ' УРОКОВ';
    var _bs = document.getElementById('bookSwitch');
    if (_bs) { _bs.hidden = false; _bs.querySelectorAll('a').forEach(function (a) { a.classList.toggle('on', a.dataset.b === BOOK); }); }
  })();
  list.innerHTML = Object.keys(groups).sort(function (a, b) {
    var ma = String(a).match(/(\d+)/), mb = String(b).match(/(\d+)/);
    return (ma ? Number(ma[1]) : 99) - (mb ? Number(mb[1]) : 99);
  }).map(function (unit) {
    var items = groups[unit];
    var dialogues = items.filter(function (s) { return s.kind === '对话'; }).length;
    var texts = items.filter(function (s) { return s.kind !== '对话'; }).length;
    var number = String(unit).match(/(\d+)/);
    return '<section class="text-unit">' +
      '<div class="text-unit-head">' +
        '<span class="text-unit-number">' + (number ? String(number[1]).padStart(2, '0') : '—') + '</span>' +
        '<div class="text-unit-title"><h3>' + escapeHtml(unit) + (UNIT_TITLES[unit] ? ' · ' + escapeHtml(UNIT_TITLES[unit]) : '') + '</h3>' +
          '<p>' + items.length + ' 篇 · ' + (dialogues ? '对话 ' + dialogues : '') + (dialogues && texts ? ' · ' : '') + (texts ? '课文 ' + texts : '') + '</p></div>' +
      '</div>' +
      '<div class="text-unit-items">' + items.map(itemHtml).join('') + '</div>' +
    '</section>';
  }).join('');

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
    return '<article class="text-result">' +
      '<div class="text-result-head">' +
        '<span class="text-result-kind">' + escapeHtml(hit.kind) + '</span>' +
        '<span class="text-result-route">' + escapeHtml(source.unit) + ' · ' + escapeHtml(source.kind) + ' ' + escapeHtml(String(source.number || '').replace(/^(课文|对话)\s*/, '')) + (source.page ? ' · 第 ' + escapeHtml(source.page) + ' 页' : '') + '</span>' +
      '</div>' +
      '<p class="text-result-title">' + escapeHtml(itemTitle(source)) + '</p>' +
      '<p class="text-result-snippet">' + escapeHtml(hit.before) + '<mark class="search-hl">' + escapeHtml(hit.match) + '</mark>' + escapeHtml(hit.after) + '</p>' +
      '<button type="button" class="text-result-toggle" aria-expanded="false">展开全文</button>' +
      '<div class="text-result-body" hidden>' + bodyHtml(source) + '</div>' +
    '</article>';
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
    hint.textContent = '找到 ' + hits.length + ' 篇；俄语按词形还原匹配，中文按词组和生词释义匹配';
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
    hint.textContent = BOOK && BOOK !== 'b3' ? '支持俄语词形变化：输入 длинная 也能找到 длинные（仅搜索当前书）' : '支持俄语词形变化：输入 длинная 也能找到 длинные';
  }

  results.addEventListener('click', function (event) {
    var btn = event.target.closest('.text-result-toggle');
    if (!btn) return;
    var body = btn.parentNode.querySelector('.text-result-body');
    if (!body) return;
    var open = body.hidden;
    body.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.textContent = open ? '收起全文' : '展开全文';
  });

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
})();
