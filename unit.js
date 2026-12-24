(function () {
  'use strict';

  var VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';
  var CASE_RE = /(主格|宾格|与格|属格|工具格|前置格|第一格|第二格|第三格|第四格|第五格|第六格)/g;
  // 格名双写：显示时同时给出「中文本名」与「第X格」，如 属格（第二格）。只影响显示。
  var CASE_NAME = {
    '主格': '主格', '属格': '属格', '与格': '与格', '宾格': '宾格', '工具格': '工具格', '前置格': '前置格',
    '第一格': '主格', '第二格': '属格', '第三格': '与格', '第四格': '宾格', '第五格': '工具格', '第六格': '前置格'
  };
  var CASE_ORDINAL = { '主格': '第一格', '属格': '第二格', '与格': '第三格', '宾格': '第四格', '工具格': '第五格', '前置格': '第六格' };
  var WORD_RE = /(?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+(?:[-–—](?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+)*/g;

  var DECKS = window.RU_ZH_DECKS_SOURCE ? window.RU_ZH_DECKS_SOURCE.load() : [];

  var deckSheet = document.getElementById('deckSheet');
  var bar = window.pageBar({ back: 'modules.html', titleSheet: deckSheet, action: { id: 'moreBtn', label: '更多', icon: 'more', sheet: document.getElementById('unitSheet') } });
  var grid = document.getElementById('unitGrid');
  var empty = document.getElementById('empty');
  var filterInput = document.getElementById('filterInput');
  var printBtn = document.getElementById('printBtn');
  var backLevelLink = bar.element.querySelector('.bar-back');
  var startStudy = document.getElementById('startStudy');

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]);
    });
  }

  function countVowels(text) {
    var n = 0;
    for (var i = 0; i < text.length; i++) {
      if (VOWELS.indexOf(text[i]) !== -1) n++;
    }
    return n;
  }

  function extractStress(raw) {
    var text = String(raw == null ? '' : raw);
    var stress = null;
    var m = text.match(/\[([А-Яа-яЁё])\]/);
    if (m) {
      stress = m.index;
      text = text.slice(0, m.index) + m[1] + text.slice(m.index + m[0].length);
      text = text.replace(/\[([А-Яа-яЁё])\]/g, '$1');
    }
    if (stress === null) {
      var yo = text.toLowerCase().indexOf('ё');
      if (yo >= 0) {
        stress = yo;
      } else {
        var vowels = [];
        for (var i = 0; i < text.length; i++) {
          if (VOWELS.indexOf(text[i]) !== -1) vowels.push(i);
        }
        if (vowels.length === 1) stress = vowels[0];
      }
    }
    return { text: text, stress: stress };
  }

  function tokenize(ru) {
    var tokens = [];
    var src = String(ru || '');
    var re = new RegExp('(' + WORD_RE.source + ')|([^\\s])', 'g');
    var m;
    while ((m = re.exec(src))) {
      if (m[1] && /[А-Яа-яЁёA-Za-z0-9]/.test(m[1].replace(/\[[^\]]*\]/g, ''))) {
        var parsed = extractStress(m[1]);
        var marks = [], kk = 0, tm = '', rr = m[1];
        while (kk < rr.length) {
          if (rr[kk] === '[' && rr[kk + 2] === ']') { marks.push(tm.length); tm += rr[kk + 1]; kk += 3; continue; }
          tm += rr[kk]; kk++;
        }
        tokens.push({ text: parsed.text, stress: parsed.stress, stresses: marks, grammar: [], punct: '', lead: '', punctOnly: false });
      } else {
        var p = m[2] || m[1] || '';
        if (tokens.length) tokens[tokens.length - 1].punct += p;
        else tokens.push({ text: p, grammar: [], punct: '', lead: '', punctOnly: true });
      }
    }
    return tokens;
  }

  function splitLabels(value) {
    if (Array.isArray(value)) {
      var out = [];
      value.forEach(function (v) { out = out.concat(splitLabels(v)); });
      return out;
    }
    if (typeof value !== 'string') return [];
    return value.split(/\s*[\/｜]\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function shouldMarkStress(word) {
    if (!Number.isInteger(word.stress) || word.stress < 0) return false;
    if (countVowels(word.text) <= 1) return false;
    if (word.stress === 0 && /[А-ЯЁ]/.test(word.text[0])) return false;
    return true;
  }

  function markStressAt(word, index) {
    var marks = Array.isArray(word.stresses) ? word.stresses : null;
    if (marks && marks.length) {
      if (marks.indexOf(index) === -1) return false;
      return !(index === 0 && /[А-ЯЁ]/.test(word.text[0]));
    }
    if (!Number.isInteger(word.stress) || word.stress < 0) return false;
    if (index !== word.stress) return false;
    if (countVowels(word.text) <= 1) return false;
    if (word.stress === 0 && /[А-ЯЁ]/.test(word.text[0])) return false;
    return true;
  }

  function wordHtml(word) {
    var out = '';
    for (var i = 0; i < word.text.length; i++) {
      var ch = word.text[i];
      if (markStressAt(word, i)) {
        out += '<span class="vowel">' + escapeHtml(ch) + (ch.toLowerCase() === 'ё' ? '' : '\u0301') + '</span>';
      } else {
        out += escapeHtml(ch);
      }
    }
    return out;
  }

  function gramHtml(word) {
    var labels = word.grammar || [];
    if (!labels.length) return '<span class="unit-grammar"></span>';
    var html = labels.map(function (label) {
      var parts = String(label).split(/\s*·\s*/).map(function (part) {
        var text = String(part);
        // 已带括号注释时合并成一个括号，避免套括号
        var trail = /^(.*?)（([^）]*)）$/.exec(text);
        var core = trail ? trail[1] : text;
        var tail = trail ? trail[2] : '';
        var ordinal = null;
        var safe = escapeHtml(core).replace(CASE_RE, function (hit) {
          var name = CASE_NAME[hit] || hit;
          ordinal = CASE_ORDINAL[name] || null;
          return '<span class="unit-g-case">' + escapeHtml(name) + '</span>';
        });
        if (ordinal) safe += '<span class="unit-g-case-alt">（' + escapeHtml(tail ? tail + '；' + ordinal : ordinal) + '）</span>';
        else if (tail) safe += '（' + escapeHtml(tail) + '）';
        return { html: safe, isCase: !!ordinal };
      });
      /* 词类、性数一行，格单独一行，各词的「格」才能横着对齐 */
      return [parts.filter(function (p) { return !p.isCase; }), parts.filter(function (p) { return p.isCase; })].map(function (group) {
        return group.length ? '<span class="unit-g-line">' + group.map(function (p) { return p.html; }).join(' ') + '</span>' : '';
      }).join('');
    }).join('');
    return '<span class="unit-grammar">' + html + '</span>';
  }

  function makeWords(card) {
    if (Array.isArray(card.words) && card.words.length) {
      return card.words.map(function (word) {
        return {
          text: word.text || '',
          stress: Number.isInteger(word.stress) ? word.stress : null,
          grammar: splitLabels(word.grammar),
          punct: word.punct || '',
          lead: word.lead || '',
          punctOnly: !!word.punctOnly
        };
      });
    }
    var words = tokenize(card.ru);
    var groups = Array.isArray(card.grammar) ? card.grammar : [];
    var gi = 0;
    words.forEach(function (word) {
      if (word.punctOnly) return;
      var group = groups[gi];
      word.grammar = splitLabels(group);
      gi++;
    });
    return words;
  }

  function cardHtml(card, index) {
    var words = makeWords(card);
    var ru = words.map(function (word) {
      if (word.punctOnly) return '<span class="unit-punct">' + escapeHtml(word.text) + '</span>';
      var noStress = !Number.isInteger(word.stress) || word.stress < 0 || countVowels(word.text) === 0;
      return '<span class="unit-token">' +
        '<span class="unit-word-line">' +
          '<span class="unit-word' + (noStress ? ' no-stress' : '') + '">' + wordHtml(word) + '</span>' +
          (word.punct ? '<span class="unit-punct">' + escapeHtml(word.punct) + '</span>' : '') +
        '</span>' +
        gramHtml(word) +
      '</span>';
    }).join('');
    return '<article class="unit-card" data-card-index="' + index + '" tabindex="0" role="link" aria-label="打开 ' + escapeHtml(String(card.ru || '').replace(/\[([А-Яа-яЁё])\]/g, '$1')) + '" data-search="' + escapeHtml((card.ru + ' ' + card.zh + ' ' + card.tag).toLowerCase()) + '">' +
      '<span class="unit-num">' + (index + 1) + '</span>' +
      '<div class="unit-ru">' + ru + '</div>' +
      (Array.isArray(card.ruVariants) && card.ruVariants.length ? '<div class="unit-variants">' + card.ruVariants.map(function (v) { return '<span>同义：' + escapeHtml(String(v.ru || '').replace(/\[([А-Яа-яЁё])\]/g, '$1')) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="unit-zh"><p class="unit-zh-text">' + escapeHtml(card.zh) + '</p>' +
      (card.note ? '<p class="unit-note">' + escapeHtml(card.note) + '</p>' : '') + '</div>' +
    '</article>';
  }

  function getDeckFromUrl() {
    var params = new URLSearchParams(location.search);
    var id = params.get('deck');
    for (var i = 0; i < DECKS.length; i++) if (DECKS[i].id === id) return DECKS[i];
    return DECKS[0];
  }


  function searchText(text) {
    return String(text || '').toLowerCase().replace(/[\[\]\u0301]/g, '').replace(/ё/g, 'е');
  }

  function render() {
    var deck = getDeckFromUrl();
    if (!deck) {
      bar.title('没有课程数据');
      return;
    }
    bar.title(deck.title || '未命名课程');
    fillDecks(deck);
    var q = searchText(filterInput.value).trim();
    var cards = deck.cards.map(function (card, i) { return { card: card, i: i }; }).filter(function (item) {
      if (!q) return true;
      return searchText([item.card.ru, item.card.zh, item.card.tag].join(' ')).indexOf(q) !== -1;
    });
    grid.innerHTML = cards.map(function (item) { return cardHtml(item.card, item.i); }).join('');
    empty.hidden = cards.length > 0;
    var from = new URLSearchParams(location.search).get('from');
    var book = deck.id.startsWith('b2-') ? 'b2' : 'b3';
    document.querySelectorAll('.module-switch [data-mod]').forEach(function (a) {
      var mod = a.dataset.mod;
      if (mod === 'phrase') a.href = 'index.html?deck=' + encodeURIComponent(deck.id);
      if (mod === 'words' || mod === 'grammar' || mod === 'trans') {
        a.href = (mod === 'trans' ? 'translations' : mod) + '.html?book=' + book;
      }
    });
    if (backLevelLink) {
      backLevelLink.href = from === 'card'
        ? 'index.html?deck=' + encodeURIComponent(deck.id)
        : 'modules.html?book=' + book;
    }
    if (startStudy) startStudy.href = 'index.html?deck=' + encodeURIComponent(deck.id) + '&from=unit';
    history.replaceState(null, '', '?deck=' + encodeURIComponent(deck.id) + (from ? '&from=' + encodeURIComponent(from) : ''));
  }

  /* 只列同一册的课 */
  function fillDecks(current) {
    var book = current.id.startsWith('b2-') ? 'b2' : 'b3';
    deckSheet.innerHTML = DECKS.filter(function (deck) { return (deck.id.startsWith('b2-') ? 'b2' : 'b3') === book; }).map(function (deck) {
      return '<button type="button" data-deck="' + escapeHtml(deck.id) + '"' + (deck === current ? ' aria-current="page"' : '') + '>' + escapeHtml(deck.title) + '</button>';
    }).join('');
  }
  deckSheet.addEventListener('click', function (event) {
    var button = event.target.closest('[data-deck]');
    if (!button) return;
    var url = new URL(location.href);
    url.searchParams.set('deck', button.dataset.deck);
    history.replaceState(null, '', url);
    filterInput.value = '';
    bar.close();
    render();
    scrollTo(0, 0);
    window.dispatchEvent(new Event('deckchange'));
  });
  window.addEventListener('load', function () {
    var found = document.getElementById('globalSearchResults');
    if (found) document.querySelector('#unitSheet .study-tools').after(found);
  });
  filterInput.addEventListener('input', render);
  grid.addEventListener('click', function (event) {
    var card = event.target.closest('.unit-card');
    if (!card) return;
    var deck = getDeckFromUrl();
    if (!deck) return;
    location.href = 'index.html?deck=' + encodeURIComponent(deck.id) + '&card=' + (Number(card.getAttribute('data-card-index')) + 1);
  });
  grid.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var card = event.target.closest('.unit-card');
    if (!card) return;
    event.preventDefault();
    card.click();
  });
  printBtn.addEventListener('click', function () { bar.close(); window.print(); });
  render();
})();
