(function () {
  'use strict';

  var button = document.querySelector('[data-global-search]');
  var input = document.getElementById('searchInput') || document.getElementById('filterInput');
  if (!button || !input) return;

  var panel = document.createElement('section');
  panel.className = 'global-search-results';
  panel.hidden = true;

  var anchor = document.querySelector('.toolbar') || document.querySelector('.unit-meta');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor.nextSibling);
  else (document.querySelector('main') || document.body).appendChild(panel);

  var records = null;
  var recordsPromise = null;
  function loadScript(src) {
    return new Promise(function (res) {
      var s = document.createElement('script');
      s.src = src; s.onload = function () { res(); }; s.onerror = function () { res(); };
      document.head.appendChild(s);
    });
  }
  function textOfCard(card, deck) {
    var variants = Array.isArray(card.ruVariants) ? card.ruVariants.map(function (v) { return (v.ru || '') + ' ' + (v.zh || ''); }).join(' ') : '';
    return [card.ru, card.zh, card.tag, card.note, variants, deck.title].join(' ').toLowerCase();
  }
  function buildRecords() {
    var out = [];
    try {
      var decks = window.RU_ZH_DECKS_SOURCE ? window.RU_ZH_DECKS_SOURCE.load() : [];
      decks.filter(function (d) { return d.id !== 'plan'; }).forEach(function (deck) {
        deck.cards.forEach(function (card, index) {
          out.push({ type: '词组', label: deck.title, ru: cleanRu(card.ru), zh: card.zh || '', source: sourceLabel(card), text: textOfCard(card, deck), href: 'index.html?deck=' + encodeURIComponent(deck.id) + '&card=' + (index + 1) });
        });
      });
    } catch (e) {}
    [['b3', window.RU_WORDS_BOOK], ['b1', window.RU_WORDS_B1_BOOK], ['b2', window.RU_WORDS_B2_BOOK]].forEach(function (p) {
      var B = p[1]; if (!B || !B.items) return;
      var bn = { b1: '大学俄语1', b2: '大学俄语2', b3: '大学俄语3' }[p[0]];
      B.items.forEach(function (it) {
        out.push({ type: '单词', label: bn + ' · 第' + it.l + '课', ru: cleanRu(it.ru), zh: it.zh || '', source: '', text: (cleanRu(it.ru) + ' ' + (it.zh || '')).toLowerCase(), href: 'words.html?book=' + p[0] + '&word=' + encodeURIComponent(it.id) });
      });
    });
    [['b3', window.GRAMMAR_BOOK], ['b1', window.GRAMMAR_B1_BOOK], ['b2', window.GRAMMAR_B2_BOOK]].forEach(function (p) {
      var B = p[1]; var units = B && (B.units || B);
      if (!units || !units.length) return;
      var bn = { b1: '大学俄语1', b2: '大学俄语2', b3: '大学俄语3' }[p[0]];
      units.forEach(function (g) {
        (g.cards || []).forEach(function (card, idx) {
          var disp = card.full || card.q || '';
          out.push({ type: '语法', label: bn + ' · ' + (g.title || ''), ru: disp, zh: card.zh || '', source: '', text: ((card.q || '') + ' ' + (card.a || '') + ' ' + disp + ' ' + (card.zh || '') + ' ' + (card.rule || '') + ' ' + (card.hint || '') + ' ' + (g.title || '')).toLowerCase(), href: 'grammar.html?book=' + p[0] + '&lesson=' + g.lesson + '&idx=' + idx });
        });
      });
    });
    return out;
  }
  function ensureRecords() {
    if (records) return Promise.resolve(records);
    if (!recordsPromise) {
      var jobs = [];
      if (!window.RU_WORDS_BOOK) jobs.push(loadScript('data/words-data.js'));
      if (!window.RU_WORDS_B1_BOOK) jobs.push(loadScript('data/words-b1-data.js'));
      if (!window.RU_WORDS_B2_BOOK) jobs.push(loadScript('data/words-b2-data.js'));
      if (!window.GRAMMAR_BOOK) jobs.push(loadScript('data/grammar-data.js'));
      if (!window.GRAMMAR_B1_BOOK) jobs.push(loadScript('data/grammar-b1-data.js'));
      if (!window.GRAMMAR_B2_BOOK) jobs.push(loadScript('data/grammar-b2-data.js'));
      recordsPromise = Promise.all(jobs).then(function () { records = buildRecords(); return records; });
    }
    return recordsPromise;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]);
    });
  }

  function cleanRu(text) {
    return String(text || '').replace(/\[([А-Яа-яЁё])\]/g, '$1');
  }

  function sourceLabel(card) {
    var map = window.RU_ZH_SOURCES || {};
    var list = map[cleanRu(card.ru).toLowerCase()] || card.sources || [];
    if (!list.length) return '暂无来源';
    var source = list[0];
    var number = String(source.number || '').replace(/^(课文|对话)\s*/, '');
    return (source.unit || '') + ' · ' + (source.kind || '课文') + (number ? ' ' + number : '');
  }


  function render(query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) {
      panel.innerHTML = '<div class="global-search-empty">输入俄语或中文，搜索全书。</div>';
      return;
    }
    var found = records.filter(function (record) { return record.text.indexOf(q) !== -1; });
    var caps = { '单词': 30, '语法': 30, '词组': 80 };
    var groups = ['单词', '语法', '词组'].map(function (tp) { return { type: tp, items: found.filter(function (r) { return r.type === tp; }) }; }).filter(function (g) { return g.items.length; });
    function itemHtml(record) {
      return '<a class="global-result" href="' + record.href + '">' +
        '<span class="global-result-lesson">' + escapeHtml(record.type + ' · ' + record.label) + '</span>' +
        '<span class="global-result-ru">' + escapeHtml(record.ru) + '</span>' +
        '<span class="global-result-zh">' + escapeHtml(record.zh) + '</span>' +
        (record.source ? '<span class="global-result-source">' + escapeHtml(record.source) + '</span>' : '') +
      '</a>';
    }
    panel.innerHTML = '<div class="global-search-count">全书结果 · ' + found.length + ' 条</div>' +
      (found.length ? groups.map(function (g) {
        return '<div class="global-search-count">' + g.type + ' · ' + g.items.length + ' 条</div>' + g.items.slice(0, caps[g.type]).map(itemHtml).join('');
      }).join('') : '<div class="global-search-empty">没有找到，换一个关键词试试。</div>');
  }

  var active = false;
  function setActive(next) {
    active = next;
    window.__globalSearchActive = active;
    document.body.classList.toggle('global-search-active', active);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
    panel.hidden = !active;
    if (active) {
      input.placeholder = '搜索全书：俄语 / 中文 / 分类';
      ensureRecords().then(function () { render(input.value); });
      input.focus();
    } else {
      input.placeholder = '搜索俄语 / 中文';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  button.addEventListener('click', function () { setActive(!active); });
  input.addEventListener('input', function () {
    if (!active || !records) return;
    render(input.value);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && active) setActive(false);
  });

  var params = new URLSearchParams(location.search);
  if (params.get('q')) input.value = params.get('q');
  if (params.get('global') === '1') setActive(true);
})();
