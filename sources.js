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


  window.pageBar({ back: 'home.html?pick=1' }).title('查出处');
  var decks = window.RU_ZH_DECKS_SOURCE ? window.RU_ZH_DECKS_SOURCE.load() : [];
  var search = document.getElementById('sourceSearch');
  var results = document.getElementById('sourceResults');
  var total = document.getElementById('sourceTotal');
  var printBtn = document.getElementById('printBtn');
  var records = [];

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]);
    });
  }

  function cleanRu(text) {
    return String(text || '').replace(/\[([А-Яа-яЁё])\]/g, '$1');
  }

  function sourceText(source) {
    if (!source) return '';
    if (source.text) return source.text;
    var store = window.RU_ZH_SOURCE_TEXTS || {};
    return source.textKey ? (store[source.textKey] || '') : '';
  }

  function normalizeSource(item) {
    if (!item || typeof item !== 'object') return null;
    var kind = String(item.kind || item.type || '').indexOf('对话') !== -1 ? '对话' : '课文';
    return {
      book: String(item.book || '新东方大学俄语（3）').trim(),
      unit: String(item.unit || item.lesson || '').trim(),
      kind: kind,
      number: String(item.number || item.part || '').trim(),
      title: String(item.title || '').trim(),
      page: item.page == null ? '' : String(item.page).trim(),
      pdf: String(item.pdf || '').trim(),
      pdfPage: item.pdfPage == null ? '' : String(item.pdfPage).trim(),
      text: String(item.text || item.quote || '').trim(),
      quote: String(item.quote || '').trim()
    };
  }

  function sourcesFor(card) {
    var own = Array.isArray(card.sources) ? card.sources : [];
    var map = window.RU_ZH_SOURCES || {};
    var key = cleanRu(card.ru).toLowerCase();
    var extra = map[key] || [];
    var all = own.concat(Array.isArray(extra) ? extra : [extra]);
    return all.map(normalizeSource).filter(Boolean);
  }

  function route(source) {
    var parts = [];
    if (source.book) parts.push(source.book);
    if (source.unit) parts.push(source.unit);
    return parts.join(' · ');
  }

  function typeLabel(source) {
    var number = String(source.number || '').replace(/^(课文|对话)\s*/, '');
    return source.kind + (number ? ' ' + number : '');
  }

  function highlight(text, needle) {
    var raw = String(text || '');
    var key = String(needle || '').trim();
    if (!key) return escapeHtml(raw);
    var ranges = [];
    var lower = raw.toLowerCase();
    var search = key.toLowerCase();
    var pos = lower.indexOf(search);
    while (pos !== -1) {
      ranges.push([pos, pos + search.length]);
      pos = lower.indexOf(search, pos + search.length);
    }
    if (!ranges.length) {
      var stop = ['и', 'в', 'во', 'не', 'на', 'с', 'со', 'к', 'о', 'об', 'от', 'до', 'по', 'за', 'из', 'у', 'что', 'как', 'это', 'же', 'ли', 'бы'];
      var words = (key.toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z0-9]+/g) || []).filter(function (w) {
        return w.length > 2 && stop.indexOf(w) === -1;
      });
      if (words.length) {
        var pattern = words.map(function (w) {
          return (w.length > 4 ? w.slice(0, 4) : w) + '[а-яё]*';
        }).join('\\s+(?:[а-яё]+\\s+){0,3}');
        try {
          var re = new RegExp(pattern, 'gi');
          var match;
          while ((match = re.exec(raw))) {
            ranges.push([match.index, match.index + match[0].length]);
            if (match.index === re.lastIndex) re.lastIndex++;
          }
        } catch (err) { /* ignore */ }
      }
    }
    if (!ranges.length) return escapeHtml(raw);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ranges.forEach(function (range) {
      var last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
      else merged.push(range.slice());
    });
    var out = '';
    var cursor = 0;
    merged.forEach(function (range) {
      out += escapeHtml(raw.slice(cursor, range[0])) +
        '<mark class="source-hl">' + escapeHtml(raw.slice(range[0], range[1])) + '</mark>';
      cursor = range[1];
    });
    return out + escapeHtml(raw.slice(cursor));
  }

  function build() {
    var seen = {};
    decks.forEach(function (deck) {
      deck.cards.forEach(function (card, index) {
        sourcesFor(card).forEach(function (source) {
          var passage = source.quote || sourceText(source) || '';
          var key = cleanRu(card.ru) + '|' + route(source) + '|' + passage.slice(0, 120);
          if (seen[key]) return;
          seen[key] = true;
          records.push({ deck: deck, card: card, index: index, source: source, passage: passage });
        });
      });
    });
    render();
  }

  var RU_LEMMAS = window.RU_ZH_LEMMAS || {};
  var RU_SUFFIXES = ['иями', 'ями', 'ами', 'ией', 'иях', 'ях', 'ах', 'ов', 'ев', 'ий', 'ый', 'ой', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ую', 'юю', 'ем', 'ом', 'ам', 'ям', 'ия', 'ию', 'ии', 'ей', 'а', 'я', 'о', 'е', 'ы', 'и', 'у', 'ю'];
  function russianWords(value) {
    return String(value || '').match(/[А-Яа-яЁё-]+/g) || [];
  }
  function stemRu(word) {
    var w = String(word || '').toLowerCase().replace(/[^а-яё-]/g, '');
    for (var i = 0; i < RU_SUFFIXES.length; i++) {
      var suffix = RU_SUFFIXES[i];
      if (w.length - suffix.length >= 3 && w.slice(-suffix.length) === suffix) return w.slice(0, -suffix.length);
    }
    return w;
  }
  function lemmaFor(word) {
    var lower = String(word || '').toLowerCase();
    return stemRu(RU_LEMMAS[lower] || lower);
  }
  function normalizeZh(value) {
    return String(value || '').toLowerCase().replace(/[\s，。！？；：、“”‘’（）()《》【】·,.!?;:'"\-—]/g, '');
  }
  function isChineseQuery(value) {
    return /[\u3400-\u9fff]/.test(value);
  }
  function queryLemmas(query) {
    var out = {};
    russianWords(query).forEach(function (word) { out[lemmaFor(word)] = true; });
    return Object.keys(out);
  }

  function matches(record, query) {
    if (!query) return true;
    var haystack = [
      record.card.ru,
      record.card.zh,
      record.source.book,
      record.source.unit,
      record.source.kind,
      record.source.number,
      record.source.title,
      sourceText(record.source),
      record.source.quote
    ].join(' ').toLowerCase();
    if (haystack.indexOf(query) !== -1) return true;
    if (isChineseQuery(query) && normalizeZh(haystack).indexOf(normalizeZh(query)) !== -1) return true;
    var lemmas = queryLemmas(query);
    if (lemmas.length) {
      var available = {};
      russianWords(haystack).forEach(function (word) { available[lemmaFor(word)] = true; });
      for (var i = 0; i < lemmas.length; i++) {
        if (!available[lemmas[i]]) return false;
      }
      return true;
    }
    return false;
  }

  function paragraphs(text, needle) {
    var raw = String(text || '').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!raw) return '';
    var sentences = raw.split(/(?<=[.!?])\s+/);
    var groups = [];
    for (var i = 0; i < sentences.length; i += 2) groups.push(sentences.slice(i, i + 2).join(' '));
    return groups.map(function (group) { return '<p class="source-paragraph">' + highlight(group, needle) + '</p>'; }).join('');
  }

  function render() {
    var query = (search.value || '').trim().toLowerCase();
    /* 没输入就什么都不列，等着查 */
    var filtered = query ? records.filter(function (record) { return matches(record, query); }) : [];
    total.textContent = !query ? '' : filtered.length ? '找到 ' + filtered.length + ' 处' : '没有找到，换个词试试';
    printBtn.hidden = !filtered.length;
    results.innerHTML = filtered.map(function (record) {
      var source = record.source;
      var needle = cleanRu(record.card.ru);
      var full = sourceText(source);
      var quote = source.quote || full || '';
      var href = 'index.html?deck=' + encodeURIComponent(record.deck.id) + '&card=' + (record.index + 1);
      var place = (source.unit ? source.unit + ' · ' : '') + typeLabel(source);
      return '<article class="source-result">' +
        '<a class="source-result-ru" href="' + href + '">' + highlight(cleanRu(record.card.ru), query) + '</a>' +
        '<div class="source-result-zh">' + highlight(record.card.zh, query) + '</div>' +
        '<blockquote class="source-quote" lang="ru">' + highlight(quote, needle) + '</blockquote>' +
        '<p class="source-place">' + (source.pdf
          ? '<a target="_blank" rel="noopener" href="' + escapeHtml(pdfHref(source.pdf, source.pdfPage)) + '">' + escapeHtml(place) + '，原书' + (source.page ? '第 ' + escapeHtml(source.page) + ' 页' : '') + '</a>'
          : escapeHtml(place)) + '</p>' +
        (full && full !== quote ? '<details class="source-more"><summary>看全文</summary><blockquote class="source-quote full" lang="ru">' + paragraphs(full, needle) + '</blockquote></details>' : '') +
      '</article>';
    }).join('');
  }

  search.addEventListener('input', render);
  printBtn.addEventListener('click', function () { window.print(); });
  results.addEventListener('toggle', function (event) {
    if (!event.target.classList.contains('source-more') || !event.target.open) return;
    var mark = event.target.querySelector('.source-hl');
    var box = event.target.querySelector('.source-quote.full');
    if (mark && box) box.scrollTop = Math.max(0, mark.offsetTop - box.offsetTop - 16);
  }, true);
  build();
  if (matchMedia('(hover: hover)').matches) search.focus();
})();
