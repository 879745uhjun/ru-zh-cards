(function () {
  'use strict';

  try {
    if (!localStorage.getItem('yaka-migrated-v1')) {
      Object.keys(localStorage).forEach(function (k) {
        var nk = k.indexOf('ru-zh-cards-') === 0 ? 'yaka-' + k.slice(12)
          : (k.indexOf('ru-zh-') === 0 ? 'yaka-' + k.slice(6) : null);
        if (nk && localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k));
      });
      localStorage.setItem('yaka-migrated-v1', '1');
    }
  } catch (e) {}

  var STORAGE_KEY = 'yaka-beta-v0.1';
  var DECKS_KEY = 'yaka-decks-v0.3';
  var UI_KEY = 'yaka-ui-v0.2';
  var PROGRESS_KEY = 'yaka-progress-v0.2';
  var SCHEDULE_KEY = 'yaka-schedule-v0.3';
  var GAP_KEY = 'yaka-gap-v1';
  var PLAN_KEY = 'yaka-plan-v1';
  var QUIZ_KEY = 'yaka-quiz-v1';
  var DELETED_KEY = 'yaka-deleted-v1';
  var UNIFIED_KEY = 'yaka-unified-progress-v1';
  var GSET_KEY = 'yaka-settings-v1';
  function loadGSet() { try { return JSON.parse(localStorage.getItem(GSET_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveGSet(patch) { try { var s = loadGSet(); Object.keys(patch).forEach(function (k) { s[k] = patch[k]; }); localStorage.setItem(GSET_KEY, JSON.stringify(s)); } catch (e) {} }
  var BUILTIN_DECK = window.RU_ZH_DECK;
  var BUILTIN_LESSON1 = window.RU_ZH_LESSON1;
  var BUILTIN_LESSON2 = window.RU_ZH_LESSON2;
  var BUILTIN_LESSON3 = window.RU_ZH_LESSON3;
  var BUILTIN_LESSON5 = window.RU_ZH_LESSON5;
  var BUILTIN_LESSON6 = window.RU_ZH_LESSON6;
  var BUILTIN_LESSON7 = window.RU_ZH_LESSON7;
  var BUILTIN_LESSON8 = window.RU_ZH_LESSON8;
  var BUILTIN_LESSON9 = window.RU_ZH_LESSON9;
  var BUILTIN_LESSON10 = window.RU_ZH_LESSON10;
  /* 大学俄语 2（11 课）*/
  var BUILTIN_B2_1 = window.RU_ZH_B2_LESSON1;
  var BUILTIN_B2_2 = window.RU_ZH_B2_LESSON2;
  var BUILTIN_B2_3 = window.RU_ZH_B2_LESSON3;
  var BUILTIN_B2_4 = window.RU_ZH_B2_LESSON4;
  var BUILTIN_B2_5 = window.RU_ZH_B2_LESSON5;
  var BUILTIN_B2_6 = window.RU_ZH_B2_LESSON6;
  var BUILTIN_B2_7 = window.RU_ZH_B2_LESSON7;
  var BUILTIN_B2_8 = window.RU_ZH_B2_LESSON8;
  var BUILTIN_B2_9 = window.RU_ZH_B2_LESSON9;
  var BUILTIN_B2_10 = window.RU_ZH_B2_LESSON10;
  var BUILTIN_B2_11 = window.RU_ZH_B2_LESSON11;
  var BUILTIN_B2_12 = window.RU_ZH_B2_LESSON12;
  // 桌面应用（WebView2 里的 app.local）才启用 v3 界面；浏览器端保持原来的版式。
  // 调试：任意地址后加 ?ui=v3 也能强制启用。
  var IS_APP = (location.hostname === 'app.local') || (location.hostname === 'ruzh') ||
    document.documentElement.className.indexOf('app-ui') !== -1 ||
    location.search.indexOf('ui=v3') !== -1;
  // ---------- 全屏（由桌面端宿主执行，页面只负责发指令与同步状态） ----------
  var hostFullscreen = false;

  function hostBridge() {
    return (window.chrome && window.chrome.webview) ? window.chrome.webview : null;
  }

  function postToHost(payload) {
    var bridge = hostBridge();
    if (!bridge) return false;
    try { bridge.postMessage(payload); return true; } catch (err) { return false; }
  }

  function updateFullscreenButton() {
    var btn = $('#fullscreenToggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', hostFullscreen ? 'true' : 'false');
    btn.title = hostFullscreen ? '退出全屏（F11 或 Esc）' : '全屏（F11）：隐藏菜单栏、铺满屏幕';
    var label = btn.querySelector('.fs-label');
    if (label) label.textContent = hostFullscreen ? '退出全屏' : '全屏';
  }

  function toggleFullscreen() {
    if (!IS_APP) {
      if (document.fullscreenElement) { document.exitFullscreen && document.exitFullscreen(); }
      else if (document.documentElement.requestFullscreen) { document.documentElement.requestFullscreen().catch(function () {}); }
      return;
    }
    if (!hostBridge()) {
      showToast('全屏只在桌面版可用');
      return;
    }
    postToHost({ type: 'fullscreen', on: !hostFullscreen });
  }

  function initHostBridge() {
    if (!IS_APP) return;
    var bridge = hostBridge();
    if (!bridge || !bridge.addEventListener) return;
    bridge.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || data.type !== 'fullscreen') return;
      hostFullscreen = !!data.on;
      document.body.classList.toggle('host-fullscreen', hostFullscreen);
      updateFullscreenButton();
    });
    // 调试：?fs=1 启动即请求全屏
    if (/[?&]fs=1/.test(location.search)) {
      setTimeout(function () { postToHost({ type: 'fullscreen', on: true }); }, 400);
    }
  }

  // ---------- 应用端弹窗（浏览器端继续用原生 confirm / prompt，保持原样） ----------
  function uiDialog(opts) {
    opts = opts || {};
    // 已有弹窗时不再叠加第二个（避免重复点击“下一课”出现多个弹窗）
    if (document.querySelector('.ui-dialog')) return Promise.resolve(false);
    var text = opts.text || '';
    var kind = opts.kind || 'confirm';

    return new Promise(function (resolve) {
      var wrap = document.createElement('div');
      wrap.className = 'ui-dialog' + (opts.danger ? ' is-danger' : '');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');

      var inputHtml = kind === 'prompt'
        ? '<input class="ui-dialog-input" type="text" value="' + escapeHtml(opts.value || '') + '">'
        : '';
      var cancelHtml = kind === 'alert' ? '' :
        '<button type="button" class="ui-dialog-btn ghost" data-ui-cancel>' + escapeHtml(opts.cancelText || '取消') + '</button>';

      wrap.innerHTML =
        '<div class="ui-dialog-backdrop" data-ui-cancel></div>' +
        '<section class="ui-dialog-panel">' +
          (opts.title ? '<h3 class="ui-dialog-title">' + escapeHtml(opts.title) + '</h3>' : '') +
          '<p class="ui-dialog-text">' + escapeHtml(text) + '</p>' +
          inputHtml +
          '<footer class="ui-dialog-foot">' +
            cancelHtml +
            '<button type="button" class="ui-dialog-btn primary" data-ui-ok>' + escapeHtml(opts.okText || '确定') + '</button>' +
          '</footer>' +
        '</section>';

      document.body.appendChild(wrap);
      var input = wrap.querySelector('.ui-dialog-input');
      var okBtn = wrap.querySelector('[data-ui-ok]');
      var closed = false;

      function close(result) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        wrap.classList.add('is-closing');
        setTimeout(function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }, 120);
        resolve(result);
      }
      function onKey(event) {
        if (event.key === 'Escape') {
          event.preventDefault(); event.stopImmediatePropagation();
          close(kind === 'prompt' ? null : false); return;
        }
        if (event.key === 'Enter') {
          event.preventDefault(); event.stopImmediatePropagation();
          close(kind === 'prompt' ? (input ? input.value : '') : true);
        }
      }

      wrap.addEventListener('click', function (event) {
        if (event.target.closest('[data-ui-ok]')) {
          close(kind === 'prompt' ? (input ? input.value : '') : true);
          return;
        }
        if (event.target.closest('[data-ui-cancel]')) {
          close(kind === 'prompt' ? null : false);
        }
      });
      document.addEventListener('keydown', onKey, true);
      setTimeout(function () { (input || okBtn).focus(); if (input) input.select(); }, 30);
    });
  }

  function uiConfirm(text, opts) {
    var options = opts || {};
    options.text = text;
    options.kind = 'confirm';
    return uiDialog(options);
  }

  function uiAlert(text, opts) {
    var options = opts || {};
    options.text = text;
    options.kind = 'alert';
    return uiDialog(options);
  }

  function uiPrompt(text, value, opts) {
    var options = opts || {};
    options.text = text;
    options.value = value;
    options.kind = 'prompt';
    return uiDialog(options);
  }

  var VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';
  var WORD_RE = /(?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+(?:[-–—](?:[А-Яа-яЁёA-Za-z0-9]|\[[А-Яа-яЁё]\])+)*/g;
  var CASE_RE = /(主格|宾格|与格|属格|工具格|前置格|第一格|第二格|第三格|第四格|第五格|第六格)/g;
  // 格名双写：显示时把「中文本名」和「第X格」同时给出，如 属格（第二格）。
  // 注意：只影响显示，卡片数据与编辑框仍用原始写法。
  var CASE_NAME = {
    '主格': '主格', '属格': '属格', '与格': '与格', '宾格': '宾格', '工具格': '工具格', '前置格': '前置格',
    '第一格': '主格', '第二格': '属格', '第三格': '与格', '第四格': '宾格', '第五格': '工具格', '第六格': '前置格'
  };
  var CASE_ORDINAL = { '主格': '第一格', '属格': '第二格', '与格': '第三格', '宾格': '第四格', '工具格': '第五格', '前置格': '第六格' };

  var state = {
    decks: [],
    deckId: '',
    deck: null,
    lastCards: {},
    visible: [],
    index: 0,
    mode: 'both',
    revealed: false,
    study: false,
    editEnabled: false,
    gap: {},
    gapMode: false,
    gapShown: {},
    query: '',
    random: false,
    randomOrder: null,
    randomSig: '',
    onlyReview: false,
    dueOnly: false,
    progress: {},
    schedule: {},
    importTab: 'table',
    fileText: '',
    fileName: '',
    fileType: 'auto',
    quiz: null,
    rail: true,
    focus: false,
    focusPrevMode: 'both',
    quizSettings: { n: 20, dir: 'ru', scope: 'all', deck: '' }
  };

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var cardBody = $('#cardBody');
  var toastEl = $('#toast');
  var modal = $('#importModal');
  var editModal = $('#editModal');
  var sourceModal = $('#sourceModal');
  var modeButtons = $$('.mode-switch button');
  var toastTimer = null;
  var lastFocus = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function hasVowel(text) {
    for (var i = 0; i < text.length; i++) {
      if (VOWELS.indexOf(text[i]) !== -1) return true;
    }
    return false;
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
    var acute = text.indexOf('\u0301');
    if (acute > 0) {
      stress = acute - 1;
      text = text.replace(/\u0301/g, '');
    }
    if (stress === null) {
      var lower = text.toLowerCase();
      var yo = lower.indexOf('ё');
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

  function cleanRu(raw) {
    return String(raw == null ? '' : raw)
      .replace(/\[([А-Яа-яЁё])\]/g, '$1')
      .replace(/\u0301/g, '')
      .trim();
  }

  function normalizeSources(raw) {
    var list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    var out = [];
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var _kraw = String(item.kind || item.type || '');
      var kind = _kraw.indexOf('替换') !== -1 ? '替换练习' : (_kraw.indexOf('对话') !== -1 ? '对话' : (_kraw.indexOf('课件') !== -1 ? '课件' : '课文'));
      var source = {
        book: String(item.book || '新东方大学俄语（3）').trim(),
        unit: String(item.unit || item.lesson || '').trim(),
        kind: kind,
        number: String(item.number || item.part || '').trim(),
        title: String(item.title || '').trim(),
        page: item.page == null ? '' : String(item.page).trim(),
        pdf: String(item.pdf || '').trim(),
        pdfPage: item.pdfPage == null ? '' : String(item.pdfPage).trim(),
        text: String(item.text || '').trim(),
        textKey: String(item.textKey || '').trim(),
        quote: String(item.quote || '').trim(),
        tier: String(item.tier || 'exact').trim()
      };
      if (!source.unit && !source.title && !source.text && !source.textKey) return;
      out.push(source);
    });
    return out;
  }

  function sourceText(source) {
    if (!source) return '';
    if (source.text) return source.text;
    var store = window.RU_ZH_SOURCE_TEXTS || {};
    return source.textKey ? (store[source.textKey] || '') : '';
  }

  function sourcesForRu(ru) {
    var map = window.RU_ZH_SOURCES || {};
    var extra = window.RU_PHRASE_SOURCES_EXTRA || {};
    var key = cleanRu(ru).toLowerCase();
    var found = (extra[key] || []).concat(map[key] || map[cleanRu(ru)] || []);
    return normalizeSources(found);
  }

  function splitWordPunct(text) {
    var lead = '';
    var punct = '';
    var rest = String(text == null ? '' : text).trim();
    var mLead = rest.match(/^([«„“"'(\[]+)/);
    if (mLead) {
      lead = mLead[1];
      rest = rest.slice(lead.length);
    }
    var mPunct = rest.match(/([.,!?;:…»”"')\]]+)$/);
    if (mPunct) {
      punct = mPunct[1];
      rest = rest.slice(0, rest.length - punct.length);
    }
    return { lead: lead, text: rest, punct: punct };
  }

  function stressMarkers(raw) {
    var text = '', positions = [], k = 0;
    while (k < raw.length) {
      if (raw[k] === '[' && raw[k + 2] === ']') {
        positions.push(text.length);
        text += raw[k + 1];
        k += 3;
        continue;
      }
      text += raw[k];
      k++;
    }
    return { text: text, positions: positions };
  }

  function tokenizeRu(ru) {
    var src = String(ru == null ? '' : ru);
    var tokens = [];
    var re = new RegExp('(' + WORD_RE.source + ')|([^\\s])', 'g');
    var match;
    while ((match = re.exec(src))) {
      if (match[1]) {
        var raw = match[1];
        var bare = raw.replace(/\[[^\]]*\]/g, '');
        if (/[А-Яа-яЁёA-Za-z0-9]/.test(bare)) {
          var marks = stressMarkers(raw);
          var parsed = extractStress(raw);
          tokens.push({
            text: parsed.text,
            stress: parsed.stress,
            stresses: marks.positions,
            grammar: [],
            punct: '',
            lead: ''
          });
          continue;
        }
      }
      var punct = match[2] || match[1] || '';
      if (tokens.length) tokens[tokens.length - 1].punct += punct;
      else tokens.push({ punctOnly: true, text: punct, grammar: [] });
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

  function normalizeGrammar(value) {
    if (Array.isArray(value)) {
      return value.map(function (group) { return splitLabels(group); });
    }
    if (typeof value === 'string') {
      return value.split('|').map(function (group) { return splitLabels(group); });
    }
    return [];
  }

  function normalizeWord(raw, fallbackGrammar) {
    if (typeof raw === 'string') {
      var parsedString = extractStress(raw);
      var splitString = splitWordPunct(parsedString.text);
      return {
        text: splitString.text,
        stress: parsedString.stress,
        grammar: splitLabels(fallbackGrammar),
        punct: splitString.punct,
        lead: splitString.lead
      };
    }
    var text = String((raw && (raw.text || raw.word)) || '');
    var parsed = extractStress(text);
    var stress = raw && Number.isInteger(raw.stress) ? raw.stress : parsed.stress;
    var split = splitWordPunct(parsed.text);
    var grammar = raw && raw.grammar != null ? splitLabels(raw.grammar) : splitLabels(fallbackGrammar);
    if (raw && raw.stress === null) stress = null;
    return {
      text: split.text,
      stress: stress,
      grammar: grammar,
      punct: raw && raw.punct ? String(raw.punct) : split.punct,
      lead: raw && raw.lead ? String(raw.lead) : split.lead
    };
  }

  function normalizeVariant(raw) {
    if (typeof raw === 'string') raw = { ru: raw };
    if (!raw || typeof raw !== 'object') return null;
    var text = String(raw.ru || raw.text || '').trim();
    if (!text) return null;
    var groups = normalizeGrammar(raw.grammar);
    var words = Array.isArray(raw.words) && raw.words.length
      ? raw.words.map(function (w, i) { return normalizeWord(w, groups[i] || []); })
      : tokenizeRu(text);
    var gi = 0;
    words.forEach(function (word) {
      if (word.punctOnly) return;
      if (!Array.isArray(raw.words)) word.grammar = groups[gi] || [];
      gi++;
    });
    return {
      ru: cleanRu(text),
      zh: String(raw.zh || '').trim(),
      note: String(raw.note || '').trim(),
      grammar: groups,
      words: words
    };
  }

  function normalizeCard(raw, index) {
    if (!raw || typeof raw !== 'object') throw new Error('卡片不是对象');
    var ruRaw = raw.ru || raw.russian || '';
    var zh = raw.zh || raw.chinese || raw.cn || '';
    var groups = normalizeGrammar(raw.grammar);
    var words = [];

    if (Array.isArray(raw.words) && raw.words.length) {
      words = raw.words.map(function (w, i) {
        return normalizeWord(w, groups[i] || []);
      });
      if (!ruRaw) {
        ruRaw = words.map(function (w) {
          return (w.lead || '') + w.text + (w.punct || '');
        }).join(' ');
      }
    } else {
      if (!ruRaw) throw new Error('缺少俄语原文');
      words = tokenizeRu(ruRaw);
      var gi = 0;
      words.forEach(function (word) {
        if (word.punctOnly) return;
        word.grammar = groups[gi] || [];
        gi++;
      });
    }

    if (!zh) throw new Error('缺少中文译文');
    var cleaned = cleanRu(ruRaw);
    if (!cleaned) throw new Error('俄语原文为空');

    var sources = normalizeSources(raw.sources || raw.source);
    if (!sources.length) sources = sourcesForRu(cleaned);
    var variantRaw = raw.ruVariants || raw.variants || [];
    if (typeof variantRaw === 'string') variantRaw = variantRaw.split(/\r?\n/);
    var variants = (Array.isArray(variantRaw) ? variantRaw : []).map(normalizeVariant).filter(function (v) {
      return v && v.ru && v.ru.toLowerCase() !== cleaned.toLowerCase();
    });
    return {
      id: raw.id || ('c' + (index + 1)),
      ru: cleaned,
      zh: String(zh).trim(),
      tag: String(raw.tag || '未分类').trim(),
      note: String(raw.note || '').trim(),
      sources: sources,
      ruVariants: variants,
      words: words
    };
  }

  function normalizeDeck(input) {
    if (!input) throw new Error('没有卡片数据');
    var rawCards = Array.isArray(input) ? input : input.cards;
    if (!Array.isArray(rawCards) || !rawCards.length) throw new Error('没有识别到卡片');
    var title = (!Array.isArray(input) && input.title) ? String(input.title) : '我的俄汉卡片';
    var subtitle = (!Array.isArray(input) && input.subtitle) ? String(input.subtitle) : '导入内容';
    var tag = (!Array.isArray(input) && input.tag) ? String(input.tag) : '自定义';
    var deckId = (!Array.isArray(input) && input.id) ? String(input.id) : ('deck-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7));
    if (deckId === 'lesson4' && title === '旅游与城市') {
      title = '第 4 课 · 旅游与城市';
      if (subtitle === 'Урок 4 · 第 4 课词汇') subtitle = 'Урок 4 · 词汇 + 句子';
    }
    var cards = [];
    var warnings = [];

    rawCards.forEach(function (raw, i) {
      try {
        var card = normalizeCard(raw, i);
        cards.push(card);
        var missing = card.words.filter(function (w) {
          return !w.punctOnly && (!w.grammar || !w.grammar.length);
        }).length;
        if (missing) warnings.push('第 ' + (i + 1) + ' 张有 ' + missing + ' 个词未标语法');
      } catch (err) {
        warnings.push('第 ' + (i + 1) + ' 张：' + err.message);
      }
    });

    if (!cards.length) {
      throw new Error('没有有效卡片。' + warnings.slice(0, 3).join('；'));
    }
    // 去重：同一张卡（俄语 + 中文相同）只保留第一次出现的，避免历史导入/追加留下的重复条目
    var seenCards = {};
    var uniqueCards = [];
    cards.forEach(function (card) {
      var key = cardKey(card);
      if (seenCards[key]) return;
      seenCards[key] = true;
      uniqueCards.push(card);
    });
    if (uniqueCards.length !== cards.length) {
      warnings.push('已合并 ' + (cards.length - uniqueCards.length) + ' 张重复卡片');
      cards = uniqueCards;
    }
    return { id: deckId, title: title, subtitle: subtitle, tag: tag, cards: cards, warnings: warnings };
  }

  function deckPayload(deck) {
    return {
      id: deck.id,
      title: deck.title,
      subtitle: deck.subtitle,
      tag: deck.tag,
      cards: deck.cards.map(function (card) {
        return {
          ru: card.ru,
          zh: card.zh,
          tag: card.tag,
          note: card.note,
          sources: card.sources || [],
          ruVariants: card.ruVariants || [],
          words: card.words.map(function (w) {
            return { text: w.text, stress: w.stress, grammar: w.grammar, punct: w.punct, lead: w.lead };
          })
        };
      })
    };
  }

  function saveDecks() {
    try {
      localStorage.setItem(DECKS_KEY, JSON.stringify(state.decks.filter(function (deck) { return deck.id !== 'plan'; }).map(deckPayload)));
    } catch (err) {
      // localStorage 不可用时，程序仍可继续使用当前会话。
    }
  }

  function saveDeck() {
    saveDecks();
  }

  function builtinDecks() {
    var list = [];
    if (BUILTIN_LESSON1) {
      var lesson1 = Object.assign({}, BUILTIN_LESSON1);
      lesson1.id = 'lesson1';
      list.push(lesson1);
    }
    if (BUILTIN_LESSON2) {
      var lesson2 = Object.assign({}, BUILTIN_LESSON2);
      lesson2.id = 'lesson2';
      list.push(lesson2);
    }
    if (BUILTIN_LESSON3) {
      var lesson3 = Object.assign({}, BUILTIN_LESSON3);
      lesson3.id = 'lesson3';
      list.push(lesson3);
    }
    if (BUILTIN_DECK) {
      var lesson4 = Object.assign({}, BUILTIN_DECK);
      lesson4.id = 'lesson4';
      list.push(lesson4);
    }
    if (BUILTIN_LESSON5) {
      var lesson5 = Object.assign({}, BUILTIN_LESSON5);
      lesson5.id = 'lesson5';
      list.push(lesson5);
    }
    if (BUILTIN_LESSON6) {
      var lesson6 = Object.assign({}, BUILTIN_LESSON6);
      lesson6.id = 'lesson6';
      list.push(lesson6);
    }
    if (BUILTIN_LESSON7) {
      var lesson7 = Object.assign({}, BUILTIN_LESSON7);
      lesson7.id = 'lesson7';
      list.push(lesson7);
    }
    if (BUILTIN_LESSON8) {
      var lesson8 = Object.assign({}, BUILTIN_LESSON8);
      lesson8.id = 'lesson8';
      list.push(lesson8);
    }
    if (BUILTIN_LESSON9) {
      var lesson9 = Object.assign({}, BUILTIN_LESSON9);
      lesson9.id = 'lesson9';
      list.push(lesson9);
    }
    if (BUILTIN_LESSON10) {
      var lesson10 = Object.assign({}, BUILTIN_LESSON10);
      lesson10.id = 'lesson10';
      list.push(lesson10);
    }
    if (BUILTIN_B2_1) {
      var b2_1 = Object.assign({}, BUILTIN_B2_1);
      b2_1.id = 'b2-1';
      list.push(b2_1);
    }
    if (BUILTIN_B2_2) {
      var b2_2 = Object.assign({}, BUILTIN_B2_2);
      b2_2.id = 'b2-2';
      list.push(b2_2);
    }
    if (BUILTIN_B2_3) {
      var b2_3 = Object.assign({}, BUILTIN_B2_3);
      b2_3.id = 'b2-3';
      list.push(b2_3);
    }
    if (BUILTIN_B2_4) {
      var b2_4 = Object.assign({}, BUILTIN_B2_4);
      b2_4.id = 'b2-4';
      list.push(b2_4);
    }
    if (BUILTIN_B2_5) {
      var b2_5 = Object.assign({}, BUILTIN_B2_5);
      b2_5.id = 'b2-5';
      list.push(b2_5);
    }
    if (BUILTIN_B2_6) {
      var b2_6 = Object.assign({}, BUILTIN_B2_6);
      b2_6.id = 'b2-6';
      list.push(b2_6);
    }
    if (BUILTIN_B2_7) {
      var b2_7 = Object.assign({}, BUILTIN_B2_7);
      b2_7.id = 'b2-7';
      list.push(b2_7);
    }
    if (BUILTIN_B2_8) {
      var b2_8 = Object.assign({}, BUILTIN_B2_8);
      b2_8.id = 'b2-8';
      list.push(b2_8);
    }
    if (BUILTIN_B2_9) {
      var b2_9 = Object.assign({}, BUILTIN_B2_9);
      b2_9.id = 'b2-9';
      list.push(b2_9);
    }
    if (BUILTIN_B2_10) {
      var b2_10 = Object.assign({}, BUILTIN_B2_10);
      b2_10.id = 'b2-10';
      list.push(b2_10);
    }
    if (BUILTIN_B2_11) {
      var b2_11 = Object.assign({}, BUILTIN_B2_11);
      b2_11.id = 'b2-11';
      list.push(b2_11);
    }
    if (BUILTIN_B2_12) {
      var b2_12 = Object.assign({}, BUILTIN_B2_12);
      b2_12.id = 'b2-12';
      list.push(b2_12);
    }
    return list;
  }

  function loadDeleted() {
    try {
      var raw = localStorage.getItem(DELETED_KEY);
      var data = raw ? JSON.parse(raw) : {};
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (err) { return {}; }
  }

  function rememberDeleted(id) {
    try {
      var data = loadDeleted();
      data[id] = true;
      localStorage.setItem(DELETED_KEY, JSON.stringify(data));
    } catch (err) { /* ignore */ }
  }

  function mergeBuiltinDecks(loaded) {
    var builtins = builtinDecks();
    var deleted = loadDeleted();
    loaded = loaded.filter(function (deck) { return !deleted[deck.id]; });
    builtins.forEach(function (builtin) {
      if (deleted[builtin.id]) return;
      var exists = loaded.some(function (deck) { return deck.id === builtin.id; });
      if (!exists) loaded.push(normalizeDeck(builtin));
    });
    return loaded;
  }

  function loadDecks() {
    try {
      var saved = localStorage.getItem(DECKS_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length) {
          var loaded = parsed.map(function (deck) { return normalizeDeck(deck); }).filter(function (deck) { return deck.id !== 'plan'; });
          if (loaded.length) return mergeBuiltinDecks(loaded);
        }
      }
    } catch (err) {
      // 忽略损坏的多课程数据。
    }

    try {
      var legacy = localStorage.getItem(STORAGE_KEY);
      if (legacy) {
        var oldDeck = normalizeDeck(JSON.parse(legacy));
        oldDeck.id = 'lesson4';
        var migrated = mergeBuiltinDecks([oldDeck]);
        localStorage.setItem(DECKS_KEY, JSON.stringify(migrated.map(deckPayload)));
        return migrated;
      }
    } catch (err) {
      // 忽略旧版单课程数据。
    }

    var builtins = builtinDecks();
    if (!builtins.length) throw new Error('未找到内置词表 data/deck.js');
    return mergeBuiltinDecks([]);
  }

  function loadPlanDeck() {
    try {
      var raw = localStorage.getItem(PLAN_KEY);
      if (!raw) return null;
      var plan = JSON.parse(raw);
      var keys = plan && Array.isArray(plan.keys) ? plan.keys : [];
      if (!keys.length) return null;
      var byKey = {};
      state.decks.forEach(function (deck) {
        if (deck.id === 'plan') return;
        deck.cards.forEach(function (card) {
          var key = cardKey(card);
          if (!byKey[key]) byKey[key] = card;
        });
      });
      var cards = [];
      keys.forEach(function (key) {
        if (byKey[key]) cards.push(byKey[key]);
      });
      if (!cards.length) return null;
      var labels = { sequential: '顺序学习', custom: '自定义学习', review: '复习模式' };
      return {
        id: 'plan',
        title: '学习计划 · ' + (labels[plan.mode] || '自定义'),
        subtitle: '按计划生成的临时课程',
        tag: '学习计划',
        cards: cards
      };
    } catch (err) {
      return null;
    }
  }

  function buildReviewDeck() {
    var cards = [];
    var seenKey = {};
    state.decks.forEach(function (deck) {
      if (deck.id === 'plan' || deck.id === 'review') return;
      deck.cards.forEach(function (card) {
        var key = cardKey(card);
        if (seenKey[key]) return;
        if (state.progress[key] === 'review') { seenKey[key] = true; cards.push(card); }
      });
    });
    if (!cards.length) return null;
    return {
      id: 'review',
      title: '错题本 · 需复习',
      subtitle: '所有课程里标记为需复习的卡片',
      tag: '错题本',
      cards: cards
    };
  }

  /* 当前课本：学习页的课程下拉与左栏只列这一本书的课，避免书 3/书 2 混编 01–21 */
  function deckBook(id) { return String(id || '').indexOf('b2-') === 0 ? 'b2' : 'b3'; }
  function currentBookKey() {
    if (state.deckId && state.deckId !== 'plan' && state.deckId !== 'review') return deckBook(state.deckId);
    try {
      var v = localStorage.getItem('yaka-book-default-v1');
      if (v === 'b1' || v === 'b2' || v === 'b3') return v;
    } catch (e) {}
    return 'b3';
  }
  function bookDecks() {
    var bk = currentBookKey();
    return state.decks.filter(function (deck) {
      return deck.id !== 'plan' && deck.id !== 'review' && deckBook(deck.id) === bk;
    });
  }

  function renderDeckOptions() {
    var planActive = state.deckId === 'plan' || state.deckId === 'review';
    var badge = $('#planModeBadge');
    if (badge) {
      badge.hidden = !planActive;
      badge.textContent = state.deckId === 'review' ? '错题本' : '学习计划';
    }
  }

  function switchDeck(id) {
    if (!id || id === state.deckId) return;
    var next = null;
    for (var i = 0; i < state.decks.length; i++) {
      if (state.decks[i].id === id) { next = state.decks[i]; break; }
    }
    if (!next) return;
    saveUI();
    state.deckId = id;
    state.deck = next;
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    state.revealed = false;
    var search = $('#searchInput');
    if (search) search.value = '';
    refreshVisible({ preferredKey: state.lastCards[id] || '', fallbackIndex: 0 });
    render();
  }

  function builtinDeckById(id) {
    var list = builtinDecks();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return normalizeDeck(list[i]);
    }
    return null;
  }
  function cardKey(card) {
    return card.ru + '\u0001' + card.zh;
  }


  function currentCard() {
    return state.visible && state.visible.length ? state.visible[state.index] : null;
  }

  function statusOf(card) {
    var rec = card ? loadUnifiedMap()['p:' + cardKey(card)] : null;
    if (rec && rec.g) return rec.g >= 3 ? 'mastered' : 'review';
    return (card && state.progress[cardKey(card)]) || 'new';
  }

  function loadGap() {
    try {
      var raw = localStorage.getItem(GAP_KEY);
      var data = raw ? JSON.parse(raw) : {};
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (err) { return {}; }
  }

  function saveGap() {
    try { localStorage.setItem(GAP_KEY, JSON.stringify(state.gap)); } catch (err) { /* ignore */ }
  }

  function gapMarks(card) {
    if (!card) return [];
    var list = state.gap[cardKey(card)];
    return Array.isArray(list) ? list : [];
  }

  function isGapMarked(card, index) {
    return gapMarks(card).indexOf(index) !== -1;
  }

  function toggleGapMark(card, index) {
    if (!card) return;
    var key = cardKey(card);
    var list = gapMarks(card).slice();
    var at = list.indexOf(index);
    if (at === -1) list.push(index); else list.splice(at, 1);
    list.sort(function (a, b) { return a - b; });
    if (list.length) state.gap[key] = list; else delete state.gap[key];
    var shown = state.gapShown[key];
    if (shown) { delete shown[index]; }
    saveGap();
  }

  function isGapShown(card, index) {
    if (!card) return false;
    var shown = state.gapShown[cardKey(card)];
    return Array.isArray(shown) && shown.indexOf(index) !== -1;
  }

  function showGap(card, index) {
    if (!card) return;
    var key = cardKey(card);
    var shown = Array.isArray(state.gapShown[key]) ? state.gapShown[key].slice() : [];
    if (shown.indexOf(index) === -1) shown.push(index);
    state.gapShown[key] = shown;
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return {};
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      var clean = {};
      Object.keys(data).forEach(function (key) {
        if (data[key] === 'mastered' || data[key] === 'review') clean[key] = data[key];
      });
      return clean;
    } catch (err) {
      return {};
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(state.progress));
    } catch (err) {
      // 忽略本地存储失败。
    }
    syncUnifiedPhraseProgress();
  }

  /* 词组旧进度（mastered/review）镜像到统一进度键（前缀 p:），供首页统计与单词/语法共用。
     mastered -> g3 记得（到期日取 schedule，无则 +3 天）；review -> g1（到期即现在）；取消标记同步删除。 */
  function syncUnifiedPhraseProgress() {
    try {
      var uni = {};
      try { uni = JSON.parse(localStorage.getItem(UNIFIED_KEY) || '{}') || {}; } catch (e) { uni = {}; }
      var changed = false;
      Object.keys(uni).forEach(function (k) {
        if (k.indexOf('p:') === 0 && !state.progress[k.slice(2)]) { delete uni[k]; changed = true; }
      });
      Object.keys(state.progress).forEach(function (key) {
        var status = state.progress[key];
        if (status !== 'mastered' && status !== 'review') return;
        var due = Date.now();
        if (status === 'mastered') {
          due = Date.now() + 3 * 86400000;
          var sch = state.schedule && state.schedule[key];
          if (sch && sch.due) {
            var parts = String(sch.due).split('-');
            if (parts.length === 3) due = new Date(+parts[0], +parts[1] - 1, +parts[2], 12).getTime();
          }
        }
        var prev = uni['p:' + key] || {};
        if (prev.g && prev.due && ((status === 'mastered' && prev.g >= 3) || (status === 'review' && prev.g <= 2))) return;
        uni['p:' + key] = { g: status === 'mastered' ? 3 : 1, due: due, seen: prev.seen || 1, last: Date.now(), from: 'phrase-v0.2' };
        changed = true;
      });
      if (changed) localStorage.setItem(UNIFIED_KEY, JSON.stringify(uni));
    } catch (err) {}
  }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayKey() {
    return dateKey(new Date());
  }

  function addDaysKey(days) {
    var date = new Date();
    date.setDate(date.getDate() + days);
    return dateKey(date);
  }

  function loadSchedule() {
    try {
      var raw = localStorage.getItem(SCHEDULE_KEY);
      if (!raw) return {};
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
      var clean = {};
      Object.keys(data).forEach(function (key) {
        var item = data[key];
        if (item && typeof item.due === 'string') {
          clean[key] = {
            due: item.due,
            interval: Number(item.interval) || 1,
            lapses: Number(item.lapses) || 0
          };
        }
      });
      return clean;
    } catch (err) {
      return {};
    }
  }

  function saveSchedule() {
    try {
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(state.schedule));
    } catch (err) {
      // 忽略本地存储失败。
    }
  }

  function scheduleOf(card) {
    return (card && state.schedule[cardKey(card)]) || null;
  }

  function isDue(card) {
    var item = scheduleOf(card);
    return !!(item && item.due && item.due <= todayKey());
  }

  function dueLabel(card) {
    var item = scheduleOf(card);
    if (!item || !item.due) return '';
    return item.due <= todayKey() ? '今天复习' : '下次 ' + item.due;
  }

  function loadUI() {
    try {
      var raw = localStorage.getItem(UI_KEY);
      if (!raw) return {};
      var data = JSON.parse(raw);
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (err) {
      return {};
    }
  }

  function saveUI() {
    try {
      var card = currentCard();
      if (card && state.deckId) state.lastCards[state.deckId] = cardKey(card);
      localStorage.setItem(UI_KEY, JSON.stringify({
        mode: state.mode,
        study: state.study,
        editEnabled: state.editEnabled,
        random: state.random,
        onlyReview: state.onlyReview,
        dueOnly: state.dueOnly,
        deckId: state.deckId,
        rail: state.rail,
        lastCards: state.lastCards,
        lastCard: card ? cardKey(card) : ''
      }));
    } catch (err) {
      // 忽略本地存储失败。
    }
  }

  var RU_LEMMAS = window.RU_ZH_LEMMAS || {};
  var USAGE_FORMS = (window.RU_ZH_USAGE_FORMS && window.RU_ZH_USAGE_FORMS.forms) || {};
  var USAGE_POS_LABEL = { NOUN: '名词', ADJ: '形容词', VERB: '动词', PRON: '代词', NUM: '数词', PROPN: '专有名词', DET: '限定词' };
  var USAGE_POS_HINT = { '名词': 'NOUN', '形容词': 'ADJ', '动词': 'VERB', '代词': 'PRON', '数词': 'NUM', '专有名词': 'PROPN' };

  function usageKey(text) {
    return String(text == null ? '' : text)
      .replace(/\[([^\]]+)\]/g, '$1')
      .replace(/[\u0300\u0301]/g, '')
      .toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function accentedRu(text) {
    return escapeHtml(String(text || '')).replace(/([А-Яа-яЁёA-Za-z])\u0301/g, '<span class="lemma-accent">$1\u0301</span>');
  }
  function usagePosHint(word) {
    var gs = (word && word.grammar) || [];
    for (var i = 0; i < gs.length; i++) {
      var first = String(gs[i] || '').split('·')[0].trim();
      if (first.indexOf('代词') !== -1) return 'PRON';
      if (first.indexOf('数词') !== -1) return 'NUM';
      if (first.indexOf('形容词') !== -1) return 'ADJ';
      if (first.indexOf('名词') !== -1) return 'NOUN';
      if (first.indexOf('动词') !== -1 || first.indexOf('分词') !== -1) return 'VERB';
    }
    return '';
  }
  function isInflectableWord(word) {
    if (!word || word.punctOnly) return false;
    if (!/[А-Яа-яЁё]/.test(word.text || '') || /^\d+$/.test(String(word.text).trim())) return false;
    var gs = word.grammar || [];
    for (var i = 0; i < gs.length; i++) {
      if (/(名词|形容词|动词|代词|数词|形动词|分词)/.test(String(gs[i] || '').trim())) return true;
    }
    return false;
  }
  function usageEntryFor(word) {
    var key = usageKey(word.text);
    var list = key && USAGE_FORMS[key];
    if (!list || !list.length) return null;
    var hint = usagePosHint(word);
    if (hint) {
      for (var i = 0; i < list.length; i++) if (list[i].pos === hint) return list[i];
      if (hint === 'PROPN') for (i = 0; i < list.length; i++) if (list[i].pos === 'NOUN') return list[i];
    }
    return list[0];
  }
  function renderLemmaPanel(card) {
    var box = document.getElementById('lemmaList');
    if (!box) return;
    var visible = !!card && (state.mode === 'both' || state.revealed || (state.quiz && state.quiz.revealed));
    if (!visible) {
      box.innerHTML = '<p class="lemma-empty">显示答案后查看本词组会变形的词的原型。</p>';
      return;
    }
    var words = Array.isArray(card.words) ? card.words : [];
    var seen = {};
    var rows = [];
    words.forEach(function (word) {
      if (!isInflectableWord(word)) return;
      var key = usageKey(word.text);
      if (!key || seen[key]) return;
      seen[key] = true;
      var entry = usageEntryFor(word) || { lemma: word.text, pos: usagePosHint(word) || 'NOUN' };
      rows.push({ token: word.text, entry: entry, labels: (word.grammar || []).join(' ') });
    });
    if (!rows.length) {
      box.innerHTML = '<p class="lemma-empty">本词组没有会变形的词。</p>';
      return;
    }
    box.innerHTML = '<div class="lemma-list">' + rows.map(function (row) {
      var e = row.entry;
      var pos = USAGE_POS_LABEL[e.pos] || '';
      var html = '<div class="lemma-item">' +
        '<div class="lemma-top">' +
          '<span class="lemma-form" lang="ru">' + escapeHtml(row.token) + '</span>' +
          '<span class="lemma-arrow" aria-hidden="true">→</span>' +
          '<span class="lemma-lemma" lang="ru">' + accentedRu(e.lemma) + '</span>' +
          (pos ? '<span class="lemma-pos">' + escapeHtml(pos) + '</span>' : '') +
        '</div>' +
        (e.zh ? '<div class="lemma-zh">' + escapeHtml(e.zh) + '</div>' : '');
      if (e.pos === 'VERB') {
        var aspect = e.aspect || '';
        if (!aspect) {
          if (/完成体/.test(row.labels) && !/未完成体/.test(row.labels)) aspect = 'pf';
          else if (/未完成体/.test(row.labels)) aspect = 'ipf';
        }
        var ipf = aspect === 'ipf' ? e.lemma : (aspect === 'pf' ? e.partner : '');
        var pf = aspect === 'pf' ? e.lemma : (aspect === 'ipf' ? e.partner : '');
        var none = '<span class="lemma-none" title="词典未收录对应体">—</span>';
        html += '<div class="lemma-aspects">' +
          '<span class="lemma-aspect' + (aspect === 'ipf' ? ' is-current' : '') + '"><b>未完成体</b><span class="ru" lang="ru">' + (ipf ? accentedRu(ipf) : none) + '</span></span>' +
          '<span class="lemma-aspect' + (aspect === 'pf' ? ' is-current' : '') + '"><b>完成体</b><span class="ru" lang="ru">' + (pf ? accentedRu(pf) : none) + '</span></span>' +
        '</div>';
      }
      return html + '</div>';
    }).join('') + '</div>';
  }
  var RU_SUFFIXES = ['иями', 'ями', 'ами', 'ией', 'иях', 'ях', 'ах', 'ов', 'ев', 'ий', 'ый', 'ой', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ую', 'юю', 'ем', 'ом', 'ам', 'ям', 'ия', 'ию', 'ии', 'ей', 'а', 'я', 'о', 'е', 'ы', 'и', 'у', 'ю'];
  function russianWords(value) {
    return String(value || '').match(/[А-Яа-яЁё-]+/g) || [];
  }
  function stemRu(word) {
    var w = String(word || '').toLowerCase().replace(/[^а-яё-]/g, '');
    for (var i = 0; i < RU_SUFFIXES.length; i++) {
      var suffix = RU_SUFFIXES[i];
      if (w.length - suffix.length >= 3 && w.slice(-suffix.length) === suffix) {
        return w.slice(0, -suffix.length);
      }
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
  function queryLemmas() {
    var out = {};
    russianWords(state.query).forEach(function (word) { out[lemmaFor(word)] = true; });
    return Object.keys(out);
  }
  function cardLemmas(card) {
    var out = {};
    var text = card.ru + '\n' + (card.ruVariants || []).map(function (v) { return v.ru || ''; }).join('\n');
    russianWords(text).forEach(function (word) { out[lemmaFor(word)] = true; });
    return out;
  }
  function isRussianQuery() {
    return /[А-Яа-яЁё]/.test(state.query);
  }
  function isChineseQuery() {
    return /[\u3400-\u9fff]/.test(state.query);
  }
  function wordMatchesQuery(word) {
    if (!isRussianQuery()) return false;
    var needle = state.query.toLowerCase();
    var text = String(word.text || '').toLowerCase();
    if (text.indexOf(needle) !== -1) return true;
    var lemmas = queryLemmas();
    for (var i = 0; i < lemmas.length; i++) {
      if (lemmaFor(word.text) === lemmas[i]) return true;
    }
    return false;
  }
  function highlightZh(value) {
    var raw = String(value || '');
    var query = state.query.trim();
    if (!query || !isChineseQuery()) return escapeHtml(raw);
    var lower = raw.toLowerCase();
    var needle = query.toLowerCase();
    var pos = lower.indexOf(needle);
    if (pos === -1) return escapeHtml(raw);
    var out = '';
    var start = 0;
    while (pos !== -1) {
      out += escapeHtml(raw.slice(start, pos)) + '<mark class="search-hl">' + escapeHtml(raw.slice(pos, pos + needle.length)) + '</mark>';
      start = pos + needle.length;
      pos = lower.indexOf(needle, start);
    }
    return out + escapeHtml(raw.slice(start));
  }

  function matchesFilter(card) {
    if (state.onlyReview && statusOf(card) !== 'review') return false;
    if (state.dueOnly && !isDue(card)) return false;
    if (state.newOnly && statusOf(card) !== 'new') return false;
    var q = state.query.trim().toLowerCase();
    if (q) {
      var variantText = (card.ruVariants || []).map(function (v) { return v.ru + '\n' + v.zh; }).join('\n');
      var haystack = (card.ru + '\n' + card.zh + '\n' + card.tag + '\n' + variantText).toLowerCase();
      if (haystack.indexOf(q) !== -1) return true;
      if (isChineseQuery() && normalizeZh(card.zh + '\n' + variantText).indexOf(normalizeZh(q)) !== -1) return true;
      var lemmas = queryLemmas();
      if (lemmas.length) {
        var available = cardLemmas(card);
        for (var i = 0; i < lemmas.length; i++) {
          if (!available[lemmas[i]]) return false;
        }
        return true;
      }
      return false;
    }
    return true;
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  // 随机顺序的“签名”：换课 / 换筛选 / 改搜索 / 词数变化时才重新抽一次
  function randomSignature(count) {
    return [
      state.deckId,
      state.query,
      state.onlyReview ? 1 : 0,
      state.dueOnly ? 1 : 0,
      state.newOnly ? 1 : 0,
      count
    ].join('|');
  }

  // 按缓存的随机顺序排列；还没有缓存（或条件变了）就抽一次并记住
  function applyRandomOrder(cards) {
    var sig = randomSignature(cards.length);
    var order = state.randomOrder;
    if (!Array.isArray(order) || state.randomSig !== sig || !order.length) {
      var keys = cards.map(cardKey);
      shuffle(keys);
      state.randomOrder = keys;
      state.randomSig = sig;
      order = keys;
    }
    var rank = {};
    order.forEach(function (key, i) { rank[key] = i; });
    return cards.slice().sort(function (a, b) {
      var ra = rank[cardKey(a)];
      var rb = rank[cardKey(b)];
      if (ra == null) ra = Number.MAX_SAFE_INTEGER;
      if (rb == null) rb = Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }

  function resetRandomOrder() {
    state.randomOrder = null;
    state.randomSig = '';
  }

  function refreshVisible(options) {
    options = options || {};
    var previous = currentCard();
    var preferred = options.preferredKey != null ? options.preferredKey : (previous ? cardKey(previous) : '');
    var fallback = typeof options.fallbackIndex === 'number' ? options.fallbackIndex : state.index;
    var cards = state.deck.cards.filter(matchesFilter);
    // 同一张卡只保留一次（文件里的重复 / 历史导入的重复）
    var seenVisible = {};
    cards = cards.filter(function (card) {
      var key = cardKey(card);
      if (seenVisible[key]) return false;
      seenVisible[key] = true;
      return true;
    });
    if (state.random) cards = applyRandomOrder(cards);
    state.visible = cards;
    if (!cards.length) {
      state.index = 0;
      return;
    }
    var found = -1;
    if (preferred) {
      for (var i = 0; i < cards.length; i++) {
        if (cardKey(cards[i]) === preferred) { found = i; break; }
      }
    }
    if (found >= 0) state.index = found;
    else state.index = Math.max(0, Math.min(fallback, cards.length - 1));
  }

  function renderFilterUI() {
    var randomBtn = $('#randomBtn');
    var reviewBtn = $('#reviewBtn');
    var dueBtn = $('#dueBtn');
    if (randomBtn) randomBtn.setAttribute('aria-pressed', state.random ? 'true' : 'false');
    if (reviewBtn) reviewBtn.setAttribute('aria-pressed', state.onlyReview ? 'true' : 'false');
    if (dueBtn) dueBtn.setAttribute('aria-pressed', state.dueOnly ? 'true' : 'false');
    var scopeSel = $('#scopeSel');
    if (scopeSel) scopeSel.value = state.scope || 'lesson';

    var scopedCards = state.deck.cards;
    var mastered = 0;
    var review = 0;
    var due = 0;
    scopedCards.forEach(function (card) {
      var status = statusOf(card);
      if (status === 'mastered') mastered++;
      else if (status === 'review') review++;
      if (isDue(card)) due++;
    });
    if ($('#reviewCount')) $('#reviewCount').textContent = review;
    if ($('#dueCount')) $('#dueCount').textContent = due;
    if ($('#progressSummary')) {
      $('#progressSummary').textContent = '已掌握 ' + mastered + ' / ' + scopedCards.length + ' · 需复习 ' + review;
    }
  }

  function emptyStateHtml() {
    var message = state.onlyReview
      ? '还没有标记为“需复习”的卡片。先退出“只练复习”，或在卡片底部标记“需复习”。'
      : '没有符合当前筛选条件的卡片。可以清空搜索，或恢复全部卡片。';
    return '<div class="empty-state">' +
      '<div class="empty-icon" aria-hidden="true">Я</div>' +
      '<h3>没有找到卡片</h3>' +
      '<p>' + message + '</p>' +
      '<button type="button" class="btn ghost" data-clear-filters>清除筛选，显示全部</button>' +
    '</div>';
  }

  function masteredIn(cards) {
    var n = 0;
    (cards || []).forEach(function (card) {
      if (state.progress[cardKey(card)] === 'mastered') n++;
    });
    return n;
  }

  function shortDeckTitle(title) {
    var text = String(title || '').trim();
    var cut = text.lastIndexOf('\u00b7');
    return cut >= 0 ? text.slice(cut + 1).trim() : text;
  }

  // 左栏课程列表（方案 A）：只在宽窗口显示，窄屏幕全靠 #deckSelect
  function renderRail() {
    var list = $('#railList');
    if (!list) return;
    var decks = bookDecks();
    list.innerHTML = decks.map(function (deck, i) {
      var active = deck.id === state.deckId;
      return '<button type="button" class="rail-item' + (active ? ' active' : '') + '"' +
        ' data-deck="' + escapeHtml(deck.id) + '" aria-current="' + (active ? 'true' : 'false') + '"' +
        ' title="' + escapeHtml(deck.title) + ' · ' + deck.cards.length + ' 张">' +
        '<span class="rail-num">' + (i + 1) + '</span>' +
        '<span class="rail-text"><span class="rail-name">第 ' + (i + 1) + ' 课 · ' + escapeHtml(shortDeckTitle(deck.title)) + '</span>' +
        '<span class="rail-sub">' + masteredIn(deck.cards) + ' / ' + deck.cards.length + ' 张</span></span>' +
        '</button>';
    }).join('');
    var _rh = document.querySelector('.rail-hint'); if (_rh) _rh.textContent = decks.length + ' 课';
  }

  // 右侧进度 + 学习进度按钮（方案 C 的右栏，专注模式下变成底部一排）
  function renderSourcePanel(card) {
    var panel = $('#sourcePanel');
    var body = $('#sourceBody');
    if (!panel || !body) return;
    var showIt = !!card && (state.mode === 'both' || state.revealed || (state.quiz && state.quiz.revealed));
    if (!showIt) {
      body.textContent = card ? '显示答案后可查看原文。' : '选中词组后可查看原文。';
      return;
    }
    var sources = card.sources || [];
    if (!sources.length) {
      body.innerHTML = '<p class="src-empty">暂无来源</p>';
      return;
    }
    body.innerHTML = sources.map(function (source) {
      var passage = source.quote || sourceText(source) || '';
      var tierLabel = source.tier === 'similar' ? '相近来源' : '来源';
      return '<div class="src-item"><div class="src-kind">' + escapeHtml(tierLabel + ' · ' + sourceTypeLabel(source)) + '</div>' +
        (passage ? '<p class="src-text">' + highlightSource(passage, card.ru) + '</p>' : '') +
        '<div class="src-meta">' + escapeHtml(sourceKicker(source)) + '</div></div>';
    }).join('');
  }
  function renderCardSide(card) {
    var stats = $('#sideStats');
    var actions = $('#cardActions');
    var side = $('#cardSide');
    if (side) side.classList.toggle('is-hidden', !!state.quiz);
    if (stats) {
      var cards = (state.deck && state.deck.cards) || [];
      stats.innerHTML =
        '<div class="side-stat"><b>' + cards.length + '</b><span>本课词条</span></div>' +
        '<div class="side-stat"><b>' + masteredIn(cards) + '</b><span>已掌握</span></div>';
    }
    var _pt = $('#pStatTotal'), _pd = $('#pStatDue'), _pdn = $('#pStatDone'), _pn = $('#pStatNew');
    if (_pt) {
      var _all = [];
      bookDecks().forEach(function (d) { _all = _all.concat(d.cards || []); });
      var _due = 0, _doneN = 0, _fresh = 0;
      var unified = loadUnifiedMap();
      _all.forEach(function (c) {
        var rec = unified['p:' + cardKey(c)];
        var done = rec && rec.g ? rec.g >= 3 : state.progress[cardKey(c)] === 'mastered';
        if (done) _doneN++;
        else if (isDue(c) || (rec && rec.g === 1)) _due++;
        if (!rec && !state.progress[cardKey(c)]) _fresh++;
      });
      _pt.textContent = _all.length;
      if (_pd) _pd.textContent = _due;
      if (_pdn) _pdn.textContent = _doneN;
      if (_pn) _pn.textContent = _fresh;
    }
    renderPhraseList(card);
    renderLemmaPanel(card);
    if (actions) actions.innerHTML = '';
  }

  function renderPhraseList(card) {
    var box = $('#phraseList');
    if (!box) return;
    var cards = (state.deck && state.deck.cards) || [];
    var cnt = $('#phraseListCount');
    if (cnt) cnt.textContent = cards.length + ' 张';
    var curKey = card ? cardKey(card) : '';
    var sig = (state.deckId || '') + '|' + curKey + '|' + cards.length;
    if (box._sig === sig) return;
    box._sig = sig;
    box.innerHTML = cards.map(function (c) {
      var plainRu = String(c.ru || '').replace(/\[([^\]])\]/g, '$1').replace(/[\[\]]/g, '').replace(/\u0301/g, '');
      return '<button type="button" class="ph-item' + (cardKey(c) === curKey ? ' active' : '') + '" data-card-key="' + escapeHtml(cardKey(c)) + '"><span class="ph-ru">' + escapeHtml(plainRu) + '</span><span class="ph-zh">' + escapeHtml(c.zh || '') + '</span></button>';
    }).join('');
  }

  function applyRailState() {
    document.body.classList.remove('rail-hidden');
    document.body.classList.remove('hide-lesson-rail');
    var btn = $('#railToggle');
    if (btn) btn.setAttribute('aria-pressed', state.rail ? 'true' : 'false');
  }

  function setRail(on) {
    saveGSet({ showRail: !!on });
    state.rail = !!on;
    applyRailState();
    saveUI();
  }

  // 专注模式（方案 B）：深色满屏 + 只看俄语，空格看中文；退出时恢复原来的对照模式
  function setFocus(on) {
    on = !!on;
    if (on === state.focus) return;
    if (on) {
      state.focusPrevMode = state.mode;
      state.mode = 'ru';
      state.revealed = false;
      state.focus = true;
    } else {
      state.mode = state.focusPrevMode || 'both';
      state.focus = false;
    }
    document.body.classList.toggle('mode-focus', state.focus);
    var btn = $('#focusToggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(state.focus));
      btn.querySelector('[data-icon]').dataset.icon = state.focus ? 'shrink' : 'expand';
      btn.lastChild.textContent = state.focus ? '退出专注' : '专注';
      btn.title = state.focus ? '退出专注（F）' : '专注背词（F）';
    }
    render();
  }

  function loadUnifiedMap() {
    try { return JSON.parse(localStorage.getItem(UNIFIED_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function unifiedRecOf(card) {
    if (!card) return null;
    return loadUnifiedMap()['p:' + cardKey(card)] || null;
  }
  function cardActionsHtml(card) {
    var rec = card ? unifiedRecOf(card) : null;
    var cur = rec ? rec.g : 0;
    var labels = ['忘了', '模糊', '记得', '轻松'];
    var btns = labels.map(function (l, i) {
      var g = i + 1;
      return '<button type="button" class="grade4 g' + g + (cur === g ? ' active' : '') + '" data-grade="' + g + '">' + l + '<kbd>' + g + '</kbd></button>';
    }).join('');
    return '<div class="grades4" role="group" aria-label="学习进度四档评分">' + btns + '</div>';
  }
  function gradePhrase(g) {
    var card = currentCard();
    if (!card) return;
    var key = cardKey(card);
    var uni = loadUnifiedMap();
    var uk = 'p:' + key;
    var prev = uni[uk] || {};
    if (prev.g === g) {
      delete uni[uk];
      delete state.progress[key];
      delete state.schedule[key];
      try { localStorage.setItem(UNIFIED_KEY, JSON.stringify(uni)); } catch (e) {}
      saveProgress(); saveSchedule();
      showToast('已取消评分标记');
    } else {
      var add = [0, 10 / 1440, 1, 3, 14][g] || 1;
      var due = Date.now() + add * 86400000;
      uni[uk] = { g: g, due: due, seen: (prev.seen || 0) + 1, last: Date.now(), from: 'phrase-v0.2' };
      try { localStorage.setItem(UNIFIED_KEY, JSON.stringify(uni)); } catch (e) {}
      state.progress[key] = g >= 3 ? 'mastered' : 'review';
      var d = new Date(due);
      state.schedule[key] = { due: dateKey(d), interval: Math.max(1, Math.round(add)), lapses: g <= 2 ? ((state.schedule[key] && state.schedule[key].lapses) || 0) + 1 : ((state.schedule[key] && state.schedule[key].lapses) || 0) };
      saveProgress(); saveSchedule();
      showToast('已评分：' + ['', '忘了', '模糊', '记得', '轻松'][g]);
    }
    if (state.mode !== 'both') state.revealed = true;
    refreshVisible({ preferredKey: key, fallbackIndex: state.index });
    render();
  }
  function markCard(status) { gradePhrase(status === 'mastered' ? 3 : 1); }

  function clearFilters() {
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    var search = $('#searchInput');
    if (search) search.value = '';
    refreshVisible({ fallbackIndex: 0 });
    render();
    showToast('已清除筛选，显示全部卡片');
  }

  function markStressAt(word, index) {
    var marks = Array.isArray(word.stresses) ? word.stresses : null;
    if (marks && marks.length) {
      if (marks.indexOf(index) === -1) return false;
      // 显式标记的单词（含单音节）都显示重音，句首大写除外
      if (index === 0 && /[А-ЯЁ]/.test(word.text[0])) return false;
      return true;
    }
    if (!Number.isInteger(word.stress) || word.stress < 0) return false;
    if (index !== word.stress) return false;
    if (countVowels(word.text) <= 1) return false;
    if (word.stress === 0 && /[А-ЯЁ]/.test(word.text[0])) return false;
    return true;
  }

  function wordBody(word) {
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

  function grammarHtml(word) {
    var labels = word.grammar || [];
    if (!labels.length) {
      // 没有语法注释的词不再显示占位横线
      return '';
    }
    var inner = labels.map(function (label) {
      var safe = String(label).split(/\s*·\s*/).map(function (part) {
        // 格名同时显示两种叫法：属格（第二格）／主格（第一格）
        // 若原文已带括号注释（如「主格（专有名词）」），合并成一个括号，避免套括号
        var text = String(part);
        var trail = /^(.*?)（([^）]*)）$/.exec(text);
        var core = trail ? trail[1] : text;
        var tail = trail ? trail[2] : '';
        var ordinal = null;
        var chunk = escapeHtml(core).replace(CASE_RE, function (hit) {
          var name = CASE_NAME[hit] || hit;
          ordinal = CASE_ORDINAL[name] || null;
          return '<span class="g-case">' + escapeHtml(name) + '</span>';
        });
        if (ordinal) chunk += '<span class="g-case-alt">（' + escapeHtml(tail ? tail + '；' + ordinal : ordinal) + '）</span>';
        else if (tail) chunk += '<span class="g-tail">（' + escapeHtml(tail) + '）</span>';
        // 带格名的段允许换行（否则「…属格（第二格）」比原来长，会撑出 166px 列宽）
        return '<span class="g-seg' + (ordinal ? ' g-seg-case' : '') + '">' + chunk + '</span>';
      }).join(' ');
      return '<span class="g-label">' + safe + '</span>';
    }).join('');
    return '<span class="grammar-wrap"><span class="grammar">' + inner + '</span><span class="grammar-hint">点击</span></span>';
  }

  function repeatDots(text) {
    var n = Math.max(3, String(text || '').replace(/[^А-Яа-яЁё]/gi, '').length);
    return new Array(n + 1).join('·');
  }

  function ruHtml(card, first, interactive) {
    var tokens = card.words.map(function (word, i) {
      if (word.punctOnly) {
        return '<span class="punct-only">' + escapeHtml(word.text) + '</span>';
      }
      var hasGrammar = !!(word.grammar && word.grammar.length);
      var noStress = !Number.isInteger(word.stress) || word.stress < 0 || !hasVowel(word.text);
      var title = !hasVowel(word.text) ? ' title="单辅音前置词，无独立重音"' : '';
      var role = interactive !== false && hasGrammar && state.study
        ? ' role="button" tabindex="0" data-word-index="' + i + '" aria-expanded="false" aria-label="查看 ' + escapeHtml(word.text) + ' 的语法"'
        : '';
      var cls = 'token' + (hasGrammar ? ' has-grammar' : '');
      var lead = word.lead ? '<span class="lead">' + escapeHtml(word.lead) + '</span>' : '';
      var punct = word.punct ? '<span class="punct">' + escapeHtml(word.punct) + '</span>' : '';
      var body = wordBody(word);
      if (isRussianQuery() && wordMatchesQuery(word)) body = '<mark class="search-hl">' + body + '</mark>';
      if (interactive !== false && card && card.ru) {
        var marked = isGapMarked(card, i);
        if (state.gapMode) {
          cls += ' gap-chip' + (marked ? ' gap-on' : '');
          role = ' role="button" tabindex="0" data-gap-toggle="' + i + '" aria-pressed="' + (marked ? 'true' : 'false') + '" aria-label="' + (marked ? '取消挖空 ' : '挖空 ') + escapeHtml(word.text) + '"';
        } else if (marked && !isGapShown(card, i)) {
          cls += ' gap-blank';
          role = ' role="button" tabindex="0" data-gap-reveal="' + i + '" aria-label="显示被挖空的单词"';
          body = '<span class="gap-dots">' + repeatDots(word.text) + '</span>';
        }
      }
      return '<span class="' + cls + '" style="--i:' + i + '"' + role + '>' +
        '<span class="word-line">' + lead +
          '<span class="word' + (noStress ? ' no-stress' : '') + '"' + title + '>' + body + '</span>' + punct +
        '</span>' +
        grammarHtml(word) +
      '</span>';
    }).join('');
    var block = '<div class="ru-block' + (first ? ' first' : '') + '">' + tokens + '</div>';
    if (Array.isArray(card.ruVariants) && card.ruVariants.length) {
      block += '<div class="ru-variants">' + card.ruVariants.map(function (variant) {
        return '<div class="ru-variant"><span class="ru-variant-label">同义</span>' +
          ruHtml({ words: variant.words }, false, true) +
          (variant.zh && variant.zh !== card.zh ? '<span class="ru-variant-zh">' + escapeHtml(variant.zh) + '</span>' : '') +
        '</div>';
      }).join('') + '</div>';
    }
    return block;
  }

  function zhHtml(card, first) {
    return '<div class="zh-wrap' + (first ? ' first' : '') + '">' +
      '<span class="zh-label" aria-hidden="true"><span>中</span><span>文</span></span>' +
      '<p class="zh-text">' + highlightZh(card.zh) + '</p>' +
    '</div>';
  }

  function hideHtml(kind, card) {
    var isRu = kind === 'ru';
    var count = card.words.filter(function (w) { return !w.punctOnly; }).length;
    var title = isRu ? '俄语原句已隐藏' : '中文译文已隐藏';
    var sub = isRu
      ? '根据中文回忆俄语表达 · 共 ' + count + ' 个词'
      : '先在心里翻译，再显示对照译文';
    var btn = isRu ? '显示俄语' : '显示中文';
    var icon = isRu ? '<span data-icon="eye-off" aria-hidden="true"></span>' : '<span data-icon="align-left" aria-hidden="true"></span>';
    return '<div class="hide-slot ' + (isRu ? 'ru-hidden' : 'zh-hidden') + '">' +
      '<span class="hide-icon">' + icon + '</span>' +
      '<div class="hide-copy"><strong class="hide-title">' + title + '</strong><p class="hide-sub">' + sub + '</p></div>' +
      '<button type="button" class="reveal-btn" data-reveal="' + kind + '">' + btn + ' <kbd class="kbd-hint">空格</kbd></button>' +
    '</div>';
  }

  function noteHtml(card) {
    if (!card.note) return '';
    return '<div class="note"><span class="note-label">语法提示</span><p>' + escapeHtml(card.note) + '</p></div>';
  }

  // 当前卡片的正文 HTML（render 与「测量探针」共用，保证测量结果一致）
  function buildCardBodyHtml(card) {
    var body = '';
    var ruVisible = state.mode !== 'zh' || state.revealed;
    if (state.mode === 'zh') {
      body += zhHtml(card, true);
      if (state.revealed) body += ruHtml(card, false);
      else body += hideHtml('ru', card);
    } else {
      body += ruHtml(card, true);
      if (state.mode === 'ru' && !state.revealed) body += hideHtml('zh', card);
      else body += zhHtml(card, false);
    }
    if ((state.mode === 'both' || state.revealed) && !state.study) {
      body += noteHtml(card);
    }
    body += '<p style="margin-top:14px">' + window.speechButton(card.ru, '朗读词组', '朗读') + '</p>';
    // 评分行由 gradeRow 单独渲染（见 render）
    return body;
  }

  // ---------- 整课统一字号：同一课里所有卡片用同一个缩放比例，长短句不会一大一小 ----------
  var _fitCache = { sig: '', scale: 1 };

  function fitSignature() {
    var body = $('#cardBody');
    var width = body ? Math.round(body.clientWidth) : 0;
    var height = body ? Math.round(body.clientHeight) : 0;
    return [
      state.deckId, state.query,
      state.onlyReview ? 1 : 0, state.dueOnly ? 1 : 0,
      state.visible.length, width + 'x' + height
    ].join('|');
  }

  function ensureFitProbe(width, height) {
    var probe = $('#fitProbe');
    if (!probe) {
      probe = document.createElement('div');
      probe.id = 'fitProbe';
      probe.className = 'card-body fit-probe';
      probe.setAttribute('aria-hidden', 'true');
      var host = $('#card') || document.body;
      host.appendChild(probe);
    }
    probe.style.width = width + 'px';
    probe.style.height = height + 'px';
    return probe;
  }

  function scaleNeededFor(probe, card, availHeight) {
    // 用最占空间的显示状态（对照 + 学习模式横幅 + 答案展开）测量，切换显示方式/学习模式时不跳动
    var _sm = state.mode, _ss = state.study, _sr = state.revealed, _sg = state.gapMode;
    state.mode = 'both'; state.study = true; state.revealed = true; state.gapMode = false;
    probe.innerHTML = buildCardBodyHtml(card);
    state.mode = _sm; state.study = _ss; state.revealed = _sr; state.gapMode = _sg;
    // 整课基准缩放不低于 0.78（字号不至于过小）；个别超长卡片再由 fitCard 单独缩小到能完整显示
    var low = 0.78;
    var high = 1;
    var best = 0.78;
    for (var i = 0; i < 7; i++) {
      var mid = (low + high) / 2;
      probe.style.setProperty('--fit', mid.toFixed(2));
      if (probe.scrollHeight <= availHeight + 2) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    probe.innerHTML = '';
    return best;
  }

  // 等到卡片主体真的有尺寸再测量（刚渲染时 clientHeight 可能是 0，会得出错误比例）
  function whenMeasurable(callback, tries) {
    var attempt = tries || 0;
    var body = $('#cardBody');
    if (body && body.clientWidth > 120 && body.clientHeight > 120) {
      callback();
      return;
    }
    if (attempt > 60) return;
    window.requestAnimationFrame(function () { whenMeasurable(callback, attempt + 1); });
  }

  // 取整课里「最长几张」来量，得到能容纳它们的最小比例，所有卡片共用这个比例
  function deckFitScale() {
    // 双端一致：浏览器端也按卡长缩放
    var body = $('#cardBody');
    if (!body || !body.clientWidth || !body.clientHeight) return 1;
    if (houseFullscreenSkip()) return 1;

    var sig = fitSignature();
    if (_fitCache.sig === sig) return _fitCache.scale;

    var cards = state.visible.slice(0).sort(function (a, b) {
      var la = (a.ru || '').length + (a.zh || '').length;
      var lb = (b.ru || '').length + (b.zh || '').length;
      return lb - la;
    });
    var probe = ensureFitProbe(body.clientWidth, body.clientHeight);
    var scale = 1;
    var _fitNeeded = [];
    var sample = cards.slice(0, 8);
    for (var i = 0; i < sample.length; i++) {
      var need = scaleNeededFor(probe, sample[i], body.clientHeight);
      _fitNeeded.push({ ru: (sample[i].ru || '').slice(0, 12), need: Math.round(need * 100) / 100 });
      if (need < scale) scale = need;
    }
    probe.innerHTML = '';
    _fitCache = { sig: sig, scale: scale };
    window.__fitInfo = { scale: scale, sig: sig, sample: sample.length, bodyH: body.clientHeight, bodyW: body.clientWidth, needed: _fitNeeded };
    return scale;
  }

  function houseFullscreenSkip() {
    return document.body.classList.contains('mode-focus');
  }

  function invalidateFit() {
    _fitCache = { sig: '', scale: 1 };
  }

  // 应用整课统一的缩放；算不出来就先按 1 显示，等布局稳定后再算并套用
  var _deckFitTimer = null;

  function renderFit() {
    var card = $('#card');
    if (!card) return;
    if (houseFullscreenSkip()) {
      card.style.removeProperty('--fit');
      return;
    }
    if (_fitCache.sig === fitSignature()) {
      card.style.setProperty('--fit', _fitCache.scale.toFixed(2));
      // 同步把超长卡片再缩到能完整显示，避免先按大字号绘制、下一帧再缩小造成跳动
      fitCard();
      return;
    }
    card.style.setProperty('--fit', '1');
    whenMeasurable(function () {
      var scale = deckFitScale();
      var el = $('#card');
      if (el) el.style.setProperty('--fit', scale.toFixed(2));
      fitCard();
    });
  }

  // 应用端：内容放不下时按比例缩小字号与间距，做到一屏显示不用滚动
  var _fitTimer = null;
  function fitCard() {
    var card = $('#card');
    var body = $('#cardBody');
    if (!card || !body) return;
    if (document.body.classList.contains('mode-focus')) {
      card.style.removeProperty('--fit');
      return;
    }
    var scale = deckFitScale();
    card.style.setProperty('--fit', scale.toFixed(2));
    var guard = 0;
    while (body.scrollHeight > body.clientHeight + 2 && scale > 0.45 && guard < 24) {
      scale -= 0.02;
      card.style.setProperty('--fit', scale.toFixed(2));
      guard++;
    }
  }

  function scheduleFit() {
    if (_fitTimer) clearTimeout(_fitTimer);
    _fitTimer = setTimeout(fitCard, 30);
  }

  function render() {
    if (state.quiz) { renderRail(); renderCardSide(null); var _ql = state.quiz && state.quiz.items && state.quiz.items[state.quiz.index]; renderLemmaPanel(_ql ? _ql.card : null); renderQuiz(); var _qc = _ql; renderSourcePanel(_qc ? _qc.card : null); var _grQ = $('#gradeRow'); if (_grQ) _grQ.innerHTML = ''; return; }
    var deck = state.deck;
    var total = state.visible.length;
    var card = total ? state.visible[state.index] : null;

    var _deckHead = (deck.title || '').split('·')[0].trim();
    $('#deckTag').textContent = (_deckHead ? _deckHead + ' · ' : '') + shortDeckTitle(deck.title) + ' · 共 ' + deck.cards.length + ' 张' +
      (total !== deck.cards.length ? ' · 显示 ' + total + ' 张' : '');
    $('#deckTitle').textContent = deck.title;
    var deckSelect = $('#deckSelect');
    if (deckSelect) deckSelect.value = state.deckId;
    var from = new URLSearchParams(window.location.search).get('from');
    var backLink = $('#backLevelLink');
    if (backLink) {
      backLink.href = from === 'unit'
        ? 'unit.html?deck=' + encodeURIComponent(state.deckId)
        : 'modules.html?book=' + deckBook(state.deckId);
      backLink.title = from === 'unit' ? '返回当前单元' : '返回板块选择';
    }
    var overviewLink = $('#overviewLink');
    if (overviewLink) overviewLink.href = 'unit.html?deck=' + encodeURIComponent(state.deckId) + '&from=card';
    $('#jumpTotal').textContent = total;
    var jumpInput = $('#jumpInput');
    jumpInput.max = Math.max(1, total);
    jumpInput.value = total ? state.index + 1 : '';
    jumpInput.placeholder = total ? '' : '–';
    jumpInput.disabled = total === 0;
    var cardTag = $('#cardTag');
    if (cardTag) cardTag.textContent = (card && card.tag) || '未分类';
    $('#cardIndex').textContent = card ? 'NO.' + pad(state.index + 1) : '—';
    $('#progressBar').style.width = (total ? ((state.index + 1) / total * 100) : 0) + '%';

    Array.prototype.forEach.call(
      document.querySelectorAll('.mode-switch button, #focusModes button'),
      function (btn) {
        var active = btn.dataset.mode === state.mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });

    var _dirSel = $('#dirSel');
    if (_dirSel) _dirSel.value = state.mode;
    var studyBtn = $('#studyToggle');
    studyBtn.setAttribute('aria-pressed', state.study ? 'true' : 'false');
    studyBtn.title = state.study
      ? '关闭学习模式，恢复显示全部语法'
      : '开启学习模式：默认显示全部语法，开启后点击单词才显示';
    studyBtn.querySelector('.study-label').textContent = state.study ? '学习模式 · 开' : '学习模式';

    $('#editCardBtn').hidden = !card;
    var editToggle = $('#editToggle');
    if (editToggle) editToggle.setAttribute('aria-pressed', state.editEnabled ? 'true' : 'false');
    var _revealBtn = $('#revealBtn');
    if (_revealBtn) {
      _revealBtn.hidden = !(card && state.mode !== 'both');
      _revealBtn.innerHTML = state.revealed ? '隐藏答案 <kbd>空格</kbd>' : '显示答案 <kbd>空格</kbd>';
    }
    var gapBtn = $('#gapBtn');
    if (gapBtn) {
      gapBtn.setAttribute('aria-pressed', state.gapMode ? 'true' : 'false');
      gapBtn.innerHTML = (state.gapMode ? '挖空 · 标记中' : '挖空') + ' <kbd class="kbd-hint">G</kbd>';
      gapBtn.title = state.gapMode ? '退出标记模式' : '点击单词标记不记得的词，复习时挖空';
    }
    var cardEl = $('#card');
    if (cardEl) cardEl.classList.toggle('gap-editing', !!state.gapMode);
    var nextLesson = nextLessonDeck();
    var atLast = total > 0 && state.index === total - 1;
    $('#prevBtn').disabled = !total || state.index === 0;
    $('#nextBtn').disabled = !total || (atLast && !nextLesson);
    $('#nextBtn').title = atLast && nextLesson ? '本课结束，继续到：' + nextLesson.title : '';
    var nextLabel = $('#nextBtn .nav-label');
    if (nextLabel) nextLabel.textContent = '下一个';

    renderFilterUI();
    renderRail();
    renderCardSide(card);
    renderSourcePanel(card);

    if (!card) {
      var _grE = $('#gradeRow'); if (_grE) _grE.innerHTML = '';
      cardBody.innerHTML = emptyStateHtml();
      cardBody.classList.remove('study-mode');
      saveUI();
      return;
    }

    cardBody.innerHTML = buildCardBodyHtml(card);
    var _grEl = $('#gradeRow'); if (_grEl) _grEl.innerHTML = cardActionsHtml(card);
    cardBody.classList.toggle('study-mode', state.study);
    renderFit();
    saveUI();
  }

  function nextLessonDeck() {
    if (!state.deckId || state.deckId === 'plan') return null;
    var current = -1;
    for (var i = 0; i < state.decks.length; i++) {
      if (state.decks[i].id === state.deckId) { current = i; break; }
    }
    if (current < 0) return null;
    for (var j = current + 1; j < state.decks.length; j++) {
      if (state.decks[j].id !== 'plan') return state.decks[j];
    }
    return null;
  }

  function goNext() {
    var total = state.visible.length;
    if (!total) return;
    if (state.index < total - 1) {
      goTo(state.index + 1);
      return;
    }
    var next = nextLessonDeck();
    if (!next) {
      showToast('已经是最后一个单元');
      return;
    }
    var message = '「' + state.deck.title + '」已结束，要接着背「' + next.title + '」吗？';
    uiConfirm(message, {
      title: '下一课',
      okText: '继续到「' + shortDeckTitle(next.title) + '」',
      cancelText: '留在本课'
    }).then(function (ok) {
      if (!ok) return;
      switchDeck(next.id);
      state.index = 0;
      state.revealed = false;
      render();
    });
  }

  function goTo(index) {
    var total = state.visible.length;
    if (!total || index < 0 || index >= total || index === state.index) return;
    state.index = index;
    state.revealed = false;
    render();
  }

  function setMode(mode) {
    if (!['both', 'ru', 'zh'].includes(mode)) return;
    state.mode = mode;
    saveGSet({ displayMode: mode === 'ru' ? 'ru2zh' : (mode === 'zh' ? 'zh2ru' : 'both') });
    state.revealed = false;
    if (state.focus) state.focusPrevMode = mode;
    render();
  }

  function toggleReveal(force) {
    if (state.mode === 'both') return;
    state.revealed = typeof force === 'boolean' ? force : !state.revealed;
    render();
  }

  function toggleStudy() {
    state.study = !state.study;
    render();
    showToast(state.study ? '学习模式已开启：点击单词查看语法' : '学习模式已关闭：显示全部语法');
  }

  function toggleWord(token) {
    if (!state.study) return;
    var revealed = token.classList.toggle('is-revealed');
    token.setAttribute('aria-expanded', revealed ? 'true' : 'false');
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2800);
  }

  function jumpToInput() {
    var n = parseInt($('#jumpInput').value, 10);
    if (isNaN(n)) {
      $('#jumpInput').value = state.index + 1;
      return;
    }
    n = Math.max(1, Math.min(Math.max(1, state.visible.length), n));
    goTo(n - 1);
  }

  function openModal() {
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    $('#importError').hidden = true;
    hideImportValidation();
    setTimeout(function () { $('#closeModal').focus(); }, 30);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  var editLastFocus = null;

  function shouldMarkStress(word) {
    return !!(word && word.text && typeof word.stress === 'number' && word.stress >= 0 && word.stress < word.text.length);
  }

  function ruWithStress(card) {
    return card.words.map(function (word) {
      if (word.punctOnly) return word.text;
      var text = word.text;
      if (shouldMarkStress(word) && text[word.stress] && text[word.stress].toLowerCase() !== 'ё') {
        text = text.slice(0, word.stress) + '[' + text[word.stress] + ']' + text.slice(word.stress + 1);
      }
      return (word.lead || '') + text + (word.punct || '');
    }).join(' ');
  }

  function closeSourceModal() {
    if (!sourceModal) return;
    sourceModal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function highlightSource(text, needle) {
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

  function sourceParagraphs(text, needle) {
    var raw = String(text || '').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!raw) return '';
    var sentences = raw.split(/(?<=[.!?])\s+/);
    var groups = [];
    for (var i = 0; i < sentences.length; i += 2) {
      groups.push(sentences.slice(i, i + 2).join(' '));
    }
    return groups.map(function (group) {
      return '<p class="source-paragraph">' + highlightSource(group, needle) + '</p>';
    }).join('');
  }

  function sourceKicker(source) {
    var parts = [];
    if (source.book) parts.push(source.book);
    if (source.unit) parts.push(source.unit);
    return parts.join(' · ');
  }

  function sourceTypeLabel(source) {
    var number = String(source.number || '').replace(/^(课文|对话)\s*/, '');
    return source.kind + (number ? ' ' + number : '');
  }

  function openSourceModal() {
    var card = currentCard();
    if (!card || !sourceModal) return;
    var sources = card.sources || [];
    $('#sourceSub').textContent = card.ru + ' · ' + card.zh;
    var list = $('#sourceList');
    if (!sources.length) {
      list.innerHTML = '<div class="source-empty"><strong>暂无来源</strong>这张卡还没有录入原课文/对话出处。<br>等 PDF 原文整理后，这里会显示书名、课次、对话编号和原文。</div>';
    } else {
      list.innerHTML = sources.map(function (source) {
        var fullText = sourceText(source);
        var passage = source.quote || fullText || '';
        var full = fullText;
        var needle = card.ru;
        return '<article class="source-item">' +
          '<div class="source-kicker"><span class="source-kind">' + escapeHtml(sourceTypeLabel(source)) + '</span>' + escapeHtml(sourceKicker(source)) + '</div>' +
          (source.title ? '<h3 class="source-title">' + escapeHtml(source.title) + '</h3>' : '') +
          (source.page ? '<p class="source-meta">第 ' + escapeHtml(source.page) + ' 页</p>' : '') +
          (source.pdf ? '<a class="source-pdf" target="_blank" rel="noopener" href="' + escapeHtml(source.pdf) + '#page=' + encodeURIComponent(source.pdfPage || '1') + '">查看原 PDF · 第 ' + escapeHtml(source.pdfPage || '1') + ' 页</a>' : '') +
          '<blockquote class="source-text">' + highlightSource(passage, needle) + '</blockquote>' +
          (full && full !== passage ? '<details class="source-more" open><summary>对话 / 全文（OCR 初稿）</summary><blockquote class="source-text full">' + sourceParagraphs(full, needle) + '</blockquote></details>' : '') +
        '</article>';
      }).join('');
    }
    sourceModal.hidden = false;
    document.body.classList.add('modal-open');
    var firstHighlight = list.querySelector('.source-text.full .source-hl') || list.querySelector('.source-text .source-hl');
    if (firstHighlight) {
      var box = firstHighlight.closest('.source-text');
      if (box) box.scrollTop = Math.max(0, firstHighlight.offsetTop - box.offsetTop - 20);
    }
  }

  function openEditModal() {
    var card = currentCard();
    if (!card) return;
    if (!state.editEnabled) {
      state.editEnabled = true;
      saveUI();
      showToast('编辑权限已开启');
    }
    editLastFocus = document.activeElement;
    $('#editRu').value = ruWithStress(card);
    $('#editZh').value = card.zh;
    $('#editTag').value = card.tag || '';
    $('#editNote').value = card.note || '';
    $('#editGrammar').value = card.words.filter(function (w) { return !w.punctOnly; }).map(function (w) {
      return w.text + '=' + (w.grammar || []).join(' / ');
    }).join('\n');
    $('#editError').hidden = true;
    editModal.hidden = false;
    document.body.classList.add('modal-open');
    setTimeout(function () { $('#editRu').focus(); }, 30);
  }

  function closeEditModal() {
    editModal.hidden = true;
    document.body.classList.remove('modal-open');
    if (editLastFocus && typeof editLastFocus.focus === 'function') editLastFocus.focus();
  }

  function showEditError(message) {
    var box = $('#editError');
    box.textContent = message;
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function saveCardEdit() {
    var card = currentCard();
    if (!card) return;
    var ru = $('#editRu').value.trim();
    var zh = $('#editZh').value.trim();
    var tag = $('#editTag').value.trim() || '未分类';
    var note = $('#editNote').value.trim();
    var grammarLines = $('#editGrammar').value.split(/\r?\n/).map(function (line) {
      return line.trim();
    }).filter(Boolean);

    if (!ru || !zh) {
      showEditError('俄语和中文都不能为空。');
      return;
    }

    var tokens = tokenizeRu(ru).filter(function (w) { return !w.punctOnly; });
    if (grammarLines.length && grammarLines.length !== tokens.length) {
      showEditError('语法行数（' + grammarLines.length + '）与俄语单词数（' + tokens.length + '）不一致。请每个词一行。');
      return;
    }

    var groups = grammarLines.map(function (line) {
      var eq = line.indexOf('=');
      var labels = eq >= 0 ? line.slice(eq + 1) : line;
      return splitLabels(labels);
    });

    try {
      var newCard = normalizeCard({
        id: card.id,
        ru: ru,
        zh: zh,
        tag: tag,
        note: note,
        sources: card.sources || [],
        ruVariants: card.ruVariants || [],
        grammar: groups
      }, state.deck.cards.indexOf(card));

      var oldKey = cardKey(card);
      var newKey = cardKey(newCard);
      var index = state.deck.cards.indexOf(card);
      state.deck.cards[index] = newCard;

      if (oldKey !== newKey && state.progress[oldKey]) {
        state.progress[newKey] = state.progress[oldKey];
        delete state.progress[oldKey];
        saveProgress();
      }

      var missing = newCard.words.filter(function (w) {
        return !w.punctOnly && (!w.grammar || !w.grammar.length);
      }).length;

      saveDecks();
        refreshVisible({ preferredKey: newKey, fallbackIndex: state.index });
      closeEditModal();
      render();
      showToast(missing ? '卡片已保存；有 ' + missing + ' 个词未标语法' : '卡片已保存');
    } catch (err) {
      showEditError(err && err.message ? err.message : '保存失败，请检查内容。');
    }
  }

  function switchTab(tab) {
    state.importTab = tab;
    document.querySelectorAll('.tab').forEach(function (btn) {
      var active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.dataset.panel === tab);
    });
    $('#importError').hidden = true;
    hideImportValidation();
  }

  function showImportError(message) {
    var box = $('#importError');
    box.textContent = message;
    box.hidden = false;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function parseTable(text) {
    var cards = [];
    var errors = [];
    var lines = String(text).split(/\r?\n/);
    lines.forEach(function (line, i) {
      var raw = line.trim();
      if (!raw || raw.charAt(0) === '#') return;
      if (i === 0 && raw.indexOf('俄语') !== -1 && raw.indexOf('中文') !== -1) return;
      var parts = line.split('\t');
      if (parts.length < 2) {
        errors.push('第 ' + (i + 1) + ' 行：缺少 Tab 分隔');
        return;
      }
      var ru = parts[0].trim();
      var zh = parts[1].trim();
      var grammarRaw = (parts[2] || '').trim();
      if (!ru || !zh) {
        errors.push('第 ' + (i + 1) + ' 行：俄语或中文为空');
        return;
      }
      cards.push({
        ru: ru,
        zh: zh,
        tag: '导入',
        grammar: grammarRaw ? grammarRaw.split('|').map(function (g) { return g.trim(); }).filter(Boolean) : []
      });
    });
    if (!cards.length) {
      throw new Error('没有识别到有效卡片。' + (errors.length ? '\n' + errors.slice(0, 4).join('\n') : ''));
    }
    return { cards: cards, errors: errors };
  }

  function detectType(text) {
    var trimmed = String(text).trim();
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') return 'json';
    return 'table';
  }

  function countVowels(text) {
    var count = 0;
    for (var i = 0; i < text.length; i++) {
      if (VOWELS.indexOf(text[i]) !== -1) count++;
    }
    return count;
  }

  function hideImportValidation() {
    var box = $('#importValidation');
    if (box) box.hidden = true;
  }

  function showImportValidation(parsed, warnings) {
    var box = $('#importValidation');
    if (!box) return;
    var total = parsed.cards.length;
    var missingGrammar = 0;
    var missingStress = 0;
    var keyCounts = {};
    parsed.cards.forEach(function (card) {
      var key = cardKey(card);
      keyCounts[key] = (keyCounts[key] || 0) + 1;
      card.words.forEach(function (word) {
        if (word.punctOnly) return;
        if (!word.grammar || !word.grammar.length) missingGrammar++;
        if (countVowels(word.text) > 1 && !Number.isInteger(word.stress)) missingStress++;
      });
    });

    var modeEl = document.querySelector('input[name="importMode"]:checked');
    var mode = modeEl ? modeEl.value : 'append';
    var duplicates = 0;
    var existing = {};
    if (mode === 'append') {
      state.deck.cards.forEach(function (card) { existing[cardKey(card)] = 1; });
    }
    Object.keys(keyCounts).forEach(function (key) {
      if (keyCounts[key] > 1) duplicates += keyCounts[key] - 1;
      else if (mode === 'append' && existing[key]) duplicates++;
    });

    var items = [];
    if (missingGrammar) items.push('<li class="warn">' + missingGrammar + ' 个词没有语法标注</li>');
    if (missingStress) items.push('<li class="warn">' + missingStress + ' 个多音节词没有标重音</li>');
    if (duplicates) items.push('<li class="warn">' + duplicates + ' 张卡片与现有课程或本批内容重复</li>');
    if (warnings && warnings.length) {
      warnings.slice(0, 4).forEach(function (message) {
        items.push('<li class="warn">' + escapeHtml(message) + '</li>');
      });
      if (warnings.length > 4) items.push('<li class="warn">还有 ' + (warnings.length - 4) + ' 条提示未显示</li>');
    }
    if (!items.length) items.push('<li class="ok"><span data-icon="check" aria-hidden="true"></span> 校验通过，可以导入。</li>');

    box.innerHTML = '<strong>校验结果：' + total + ' 张</strong>' +
      '<ul>' + items.join('') + '</ul>';
    box.hidden = false;
    $('#importError').hidden = true;
  }

  function readImportPayload() {
    var text = '';
    if (state.importTab === 'table') text = $('#tableInput').value.trim();
    else if (state.importTab === 'json') text = $('#jsonInput').value.trim();
    else text = state.fileText.trim();

    if (!text) {
      throw new Error(state.importTab === 'file' ? '请先选择文件。' : '请先粘贴内容。');
    }

    var type = state.importTab === 'file' ? (state.fileType === 'json' ? 'json' : detectType(text)) : state.importTab;
    var parsed;
    var warnings = [];

    if (type === 'json') {
      parsed = normalizeDeck(JSON.parse(text));
      warnings = parsed.warnings || [];
    } else {
      var table = parseTable(text);
      warnings = table.errors || [];
      parsed = normalizeDeck({
        title: '我的俄汉卡片',
        subtitle: '导入内容',
        tag: '导入',
        cards: table.cards
      });
      warnings = warnings.concat(parsed.warnings || []);
    }
    return { parsed: parsed, warnings: warnings, type: type };
  }

  function validateImport() {
    try {
      var payload = readImportPayload();
      showImportValidation(payload.parsed, payload.warnings);
    } catch (err) {
      showImportError(err && err.message ? err.message : '校验失败，请检查格式。');
    }
  }

  function importCurrent() {
    try {
      var payload = readImportPayload();
      var parsed = payload.parsed;
      var warnings = payload.warnings;

      var modeEl = document.querySelector('input[name="importMode"]:checked');
      var mode = modeEl ? modeEl.value : 'append';
      var targetKey = parsed.cards.length ? cardKey(parsed.cards[0]) : '';

      if (mode === 'new') {
        var newTitle = $('#newDeckTitle').value.trim() || parsed.title || '新课程';
        parsed.id = 'deck-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
        parsed.title = newTitle;
        parsed.tag = parsed.tag || '自定义';
        state.decks.push(parsed);
        state.deckId = parsed.id;
        state.deck = parsed;
      } else if (mode === 'replace') {
        parsed.id = state.deck.id;
        for (var di = 0; di < state.decks.length; di++) {
          if (state.decks[di].id === state.deckId) state.decks[di] = parsed;
        }
        state.deck = parsed;
      } else {
        state.deck.cards = state.deck.cards.concat(parsed.cards);
        state.deck.subtitle = state.deck.cards.length + ' 张卡片';
      }

        state.query = '';
      state.onlyReview = false;
      state.dueOnly = false;
    state.dueOnly = false;
      state.random = false;
      var search = $('#searchInput');
      if (search) search.value = '';
      renderDeckOptions();
        refreshVisible({ preferredKey: targetKey, fallbackIndex: 0 });
      state.revealed = false;
      saveDeck();
      closeModal();
      render();

      var message = '已导入 ' + parsed.cards.length + ' 张卡片';
      if (warnings.length) message += '；' + warnings.slice(0, 2).join('；');
      showToast(message);

      if (state.importTab === 'table') $('#tableInput').value = '';
      if (state.importTab === 'json') $('#jsonInput').value = '';
    } catch (err) {
      showImportError(err && err.message ? err.message : '导入失败，请检查格式。');
    }
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportDeck() {
    var data = {
      title: state.deck.title,
      subtitle: state.deck.subtitle,
      tag: state.deck.tag,
      cards: state.deck.cards.map(function (card) {
        return {
          ru: card.ru,
          zh: card.zh,
          tag: card.tag,
          note: card.note,
          sources: card.sources || [],
          ruVariants: card.ruVariants || [],
          words: card.words.map(function (w) {
            return { text: w.text, stress: w.stress, grammar: w.grammar, punct: w.punct, lead: w.lead };
          })
        };
      })
    };
    download('俄汉卡片-导出.json', JSON.stringify(data, null, 2), 'application/json');
    showToast('已导出当前 ' + state.deck.cards.length + ' 张卡片');
  }

  function exportBackup() {
    var data = {
      format: 'yaka-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      activeDeckId: state.deckId,
      decks: state.decks.map(deckPayload),
      progress: state.progress,
      schedule: state.schedule,
      deleted: loadDeleted()
    };
    download('俄汉卡片-完整备份.json', JSON.stringify(data, null, 2), 'application/json');
    showToast('已导出完整备份（含全部课程与进度）');
  }

  function restoreBackupData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('不是有效的备份文件：内容不是 JSON 对象。');
    }
    if (data.format && data.format !== 'yaka-backup' && data.format !== 'ru-zh-cards-backup') {
      throw new Error('不是有效的备份文件：format 不匹配。');
    }
    if (!Array.isArray(data.decks) || !data.decks.length) {
      throw new Error('不是有效的备份文件：缺少 decks 数组。');
    }
    if (data.deleted && typeof data.deleted === 'object' && !Array.isArray(data.deleted)) {
      try { localStorage.setItem(DELETED_KEY, JSON.stringify(data.deleted)); } catch (err) { /* ignore */ }
    }
    var decks = data.decks.map(function (deck) { return normalizeDeck(deck); }).filter(function (deck) { return deck.id !== 'plan'; });
    if (!decks.length) throw new Error('备份中没有有效课程。');

    var progress = {};
    if (data.progress && typeof data.progress === 'object' && !Array.isArray(data.progress)) {
      Object.keys(data.progress).forEach(function (key) {
        if (data.progress[key] === 'mastered' || data.progress[key] === 'review') progress[key] = data.progress[key];
      });
    }

    var schedule = {};
    if (data.schedule && typeof data.schedule === 'object' && !Array.isArray(data.schedule)) {
      Object.keys(data.schedule).forEach(function (key) {
        var item = data.schedule[key];
        if (item && typeof item.due === 'string') {
          schedule[key] = {
            due: item.due,
            interval: Number(item.interval) || 1,
            lapses: Number(item.lapses) || 0
          };
        }
      });
    }

    state.decks = decks;
    state.progress = progress;
    state.schedule = schedule;
    state.lastCards = {};
    var current = decks[0];
    for (var i = 0; i < decks.length; i++) {
      if (decks[i].id === data.activeDeckId) { current = decks[i]; break; }
    }
    state.deck = current;
    state.deckId = current.id;
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    state.revealed = false;
    var search = $('#searchInput');
    if (search) search.value = '';
    saveProgress();
    saveSchedule();
    saveDecks();
    renderDeckOptions();
    refreshVisible({ fallbackIndex: 0 });
    state.index = 0;
    render();
    showToast('备份已恢复：' + decks.length + ' 个课程');
  }

  function restoreBackupFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ''));
        uiConfirm('恢复备份会覆盖当前全部课程和学习进度，继续？', {
          title: '恢复备份',
          okText: '覆盖并恢复',
          cancelText: '取消',
          danger: true
        }).then(function (ok) {
          if (!ok) {
            var cancelInput = $('#backupFileInput');
            if (cancelInput) cancelInput.value = '';
            return;
          }
          restoreBackupData(data);
          var restoredInput = $('#backupFileInput');
          if (restoredInput) restoredInput.value = '';
          closeModal();
        });
      } catch (err) {
        showImportError(err && err.message ? err.message : '备份文件读取失败。');
      }
    };
    reader.onerror = function () { showImportError('备份文件读取失败。'); };
    reader.readAsText(file, 'utf-8');
  }

  function downloadTemplate() {
    var rows = [
      '# 每行一张卡片：俄语<TAB>中文<TAB>逐词语法（可选）<TAB>类型（词组/句子，可留空）',
      '# 重音用方括号标出，例如 чит[а]ет；ё 自带重音。',
      '# 语法用 | 分隔不同单词，用 / 分隔同一个词的多个标签。',
      '# 俄语\t中文\t逐词语法',
      'высокоскоростн[о]й п[о]езд\t高铁\t形容词 · 阳性单数 · 主格|名词 · 阳性单数 · 主格',
      'сал[о]н красот[ы]\t美容院\t名词 · 阳性单数 · 主格|名词 · 阴性单数 · 属格',
      'мен[я] ук[а]чивает\t我晕车\t代词 · 第一人称 · 宾格|动词 · 未完成体 · 现在时 · 第三人称单数'
    ];
    download('俄汉卡片导入模板.tsv', '\uFEFF' + rows.join('\r\n'), 'text/tab-separated-values');
  }

  function resetDeck() {
    var builtin = builtinDeckById(state.deckId);
    if (!builtin) {
      showToast('当前课程是导入课程，没有内置版本可恢复');
      return;
    }
    uiConfirm('恢复当前课程的内置词表？导入的卡片会被替换。', {
      title: '恢复内置词表',
      okText: '恢复',
      cancelText: '取消',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      doResetDeck(builtin);
    });
  }

  function doResetDeck(builtin) {
    for (var i = 0; i < state.decks.length; i++) {
      if (state.decks[i].id === state.deckId) state.decks[i] = builtin;
    }
    state.deck = builtin;
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    var search = $('#searchInput');
    if (search) search.value = '';
    renderDeckOptions();
    refreshVisible({ fallbackIndex: 0 });
    state.index = 0;
    state.revealed = false;
    state.study = false;
    saveDeck();
    closeModal();
    render();
    showToast('已恢复当前课程的内置词表');
  }

  function renameDeck() {
    uiPrompt('新的课程名称', state.deck.title, {
      title: '重命名课程',
      okText: '保存',
      cancelText: '取消'
    }).then(function (name) {
      if (name === null) return;
      name = String(name).trim();
      if (!name) return;
      state.deck.title = name;
      saveDeck();
      renderDeckOptions();
      render();
      showToast('课程已重命名');
    });
  }

  function deleteDeck() {
    if (state.decks.length <= 1) {
      showToast('至少保留一个课程，不能删除');
      return;
    }
    uiConfirm('删除当前课程「' + state.deck.title + '」？学习进度记录会保留。', {
      title: '删除课程',
      okText: '删除',
      cancelText: '取消',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      doDeleteDeck();
    });
  }

  function doDeleteDeck() {
    if (builtinDeckById(state.deckId)) rememberDeleted(state.deckId);
    state.decks = state.decks.filter(function (deck) { return deck.id !== state.deckId; });
    state.deckId = state.decks[0].id;
    state.deck = state.decks[0];
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    var search = $('#searchInput');
    if (search) search.value = '';
    renderDeckOptions();
    refreshVisible({ preferredKey: state.lastCards[state.deckId] || '', fallbackIndex: 0 });
    state.revealed = false;
    saveDeck();
    closeModal();
    render();
    showToast('课程已删除，已切换到：' + state.deck.title);
  }

  function clearAllProgress() {
    uiConfirm('清除全部「已掌握 / 需复习」标记？此操作不可撤销。', {
      title: '清除学习进度',
      okText: '清除',
      cancelText: '取消',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      doClearAllProgress();
    });
  }

  function doClearAllProgress() {
    state.progress = {};
    state.schedule = {};
    saveProgress();
    saveSchedule();
    refreshVisible({ fallbackIndex: 0 });
    render();
    showToast('已清除全部学习进度');
  }

  // ---------- 随机抽查 ----------

  function loadQuizSettings() {
    var fallback = { n: 20, dir: 'ru', scope: 'all', deck: '' };
    try {
      var raw = localStorage.getItem(QUIZ_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (!data || typeof data !== 'object') return fallback;
      var n = parseInt(data.n, 10);
      return {
        n: isNaN(n) ? 20 : Math.max(1, Math.min(1000, n)),
        dir: data.dir === 'zh' ? 'zh' : 'ru',
        scope: data.scope === 'deck' ? 'deck' : 'all',
        deck: typeof data.deck === 'string' ? data.deck : ''
      };
    } catch (err) { return fallback; }
  }

  function saveQuizSettings() {
    try { localStorage.setItem(QUIZ_KEY, JSON.stringify(state.quizSettings)); } catch (err) { /* ignore */ }
  }

  function quizFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var n = parseInt(params.get('n'), 10);
    var scope = params.get('scope') === 'deck' ? 'deck' : 'all';
    var deck = params.get('deck') || '';
    var dir = params.get('dir') === 'zh' ? 'zh' : 'ru';
    return {
      n: isNaN(n) ? 20 : Math.max(1, n),
      scope: scope,
      deck: deck,
      dir: dir
    };
  }

  function quizPoolDecks(scope, deckId) {
    var list = state.decks.filter(function (d) {
      return d.id !== 'plan' && d.id !== 'review' && d.id !== 'quiz';
    });
    if (scope === 'deck' && deckId) {
      var hit = list.filter(function (d) { return d.id === deckId; });
      if (hit.length) return hit;
    }
    return list;
  }

  function quizDeckLabel(deck) {
    var title = String(deck.title || deck.id || '');
    return title.split(' · ')[0] || deck.id;
  }

  function startQuiz() {
    var opts = quizFromUrl();
    var decks = quizPoolDecks(opts.scope, opts.deck);
    var pool = [];
    decks.forEach(function (deck) {
      deck.cards.forEach(function (card) {
        pool.push({ card: card, deckId: deck.id, deckTag: deck.tag || '', deckName: quizDeckLabel(deck) });
      });
    });
    if (!pool.length) {
      showToast('题库为空，无法开始抽查');
      return;
    }
    shuffle(pool);
    var size = Math.max(1, Math.min(opts.n, pool.length));
    var items = pool.slice(0, size);
    state.quiz = {
      items: items,
      index: 0,
      revealed: false,
      correct: 0,
      wrong: 0,
      skipped: 0,
      answers: [],
      startedAt: Date.now(),
      dir: opts.dir,
      n: opts.n,
      scope: opts.scope,
      deck: opts.deck,
      finished: false
    };
    state.quizSettings = { n: opts.n, dir: opts.dir, scope: opts.scope, deck: opts.deck };
    saveQuizSettings();
    state.mode = opts.dir;
    state.study = false;
    state.gapMode = false;
    state.gapShown = {};
    state.query = '';
    state.onlyReview = false;
    state.dueOnly = false;
    state.random = false;
    state.deckId = 'quiz';
    state.deck = {
      id: 'quiz',
      title: '随机抽查 · ' + (opts.scope === 'deck' ? quizDeckLabel(decks[0]) : '全部课程'),
      subtitle: '',
      tag: '抽查',
      cards: items.map(function (item) { return item.card; })
    };
    state.visible = state.deck.cards;
    state.index = 0;
    state.revealed = false;
    document.body.classList.add('quiz-mode');
  }

  function markQuizReview(card) {
    var key = cardKey(card);
    var old = state.schedule[key];
    state.progress[key] = 'review';
    state.schedule[key] = {
      due: todayKey(),
      interval: 1,
      lapses: ((old && old.lapses) || 0) + 1
    };
    saveProgress();
    saveSchedule();
  }

  function quizAnswer(remembered) {
    var q = state.quiz;
    if (!q || q.finished) return;
    var item = q.items[q.index];
    if (!item) return;
    if (remembered) {
      q.correct++;
    } else {
      q.wrong++;
      markQuizReview(item.card);
    }
    q.answers.push({ card: item.card, correct: !!remembered, deckName: item.deckName, deckTag: item.deckTag });
    if (q.index + 1 >= q.items.length) {
      q.finished = true;
    } else {
      q.index++;
      q.revealed = false;
    }
    render();
    if (q.finished) showToast('抽查完成：答对 ' + q.correct + ' / ' + q.items.length);
  }

  function quizSkip() {
    var q = state.quiz;
    if (!q || q.finished) return;
    var item = q.items[q.index];
    if (!item) return;
    q.skipped++;
    q.answers.push({ card: item.card, correct: null, deckName: item.deckName, deckTag: item.deckTag });
    if (q.index + 1 >= q.items.length) {
      q.finished = true;
    } else {
      q.index++;
      q.revealed = false;
    }
    render();
    if (q.finished) showToast('抽查结束：答对 ' + q.correct + ' / ' + q.items.length);
  }

  function quizReveal() {
    var q = state.quiz;
    if (!q || q.finished || q.revealed) return;
    q.revealed = true;
    render();
  }

  function quizElapsedText(ms) {
    var sec = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  function quizResultHtml() {
    var q = state.quiz;
    var total = q.items.length;
    var answered = q.correct + q.wrong;
    var pct = answered ? Math.round(q.correct / answered * 100) : 0;
    var wrong = q.answers.filter(function (a) { return a.correct === false; });
    var skipped = q.answers.filter(function (a) { return a.correct === null; });
    var rows = wrong.map(function (a) {
      return '<li><span class="quiz-wrong-ru">' + escapeHtml(cleanRu(a.card.ru)) + '</span>' +
        '<span class="quiz-wrong-zh">' + escapeHtml(a.card.zh || '') + '</span>' +
        '<span class="quiz-wrong-src">' + escapeHtml((a.deckTag && a.deckTag !== a.deckName ? a.deckTag + ' · ' : '') + a.deckName) + '</span></li>';
    }).join('');
    return '<div class="quiz-result">' +
      '<div class="quiz-result-head">' +
        '<div class="quiz-ring" style="background:conic-gradient(var(--ok) 0 ' + pct + '%, #e8ddcb ' + pct + '% 100%)">' +
          '<div><b>' + pct + '%</b><span>正确率</span></div>' +
        '</div>' +
        '<div class="quiz-stats">' +
          '<div><b>' + q.correct + ' / ' + total + '</b><span>答对</span></div>' +
          '<div><b>' + q.wrong + '</b><span>答错</span></div>' +
          '<div><b>' + q.skipped + '</b><span>跳过</span></div>' +
          '<div><b>' + quizElapsedText(Date.now() - q.startedAt) + '</b><span>用时</span></div>' +
        '</div>' +
      '</div>' +
      (rows
        ? '<div class="quiz-wrong-box"><h4>错题已自动加入错题本（' + wrong.length + ' 张）</h4><ul>' + rows + '</ul></div>'
        : '<div class="quiz-wrong-box empty"><h4>全部答对，没有错题</h4><p>' + (skipped.length ? '有 ' + skipped.length + ' 题跳过，未加入错题本。' : '继续保持！') + '</p></div>') +
    '</div>';
  }

  function renderQuiz() {
    var q = state.quiz;
    var hud = $('#quizHud');
    var footer = $('#quizFooter');
    if (!q || !hud || !footer) return;
    document.body.classList.add('quiz-mode');
    hud.hidden = false;
    footer.hidden = false;
    var total = q.items.length;
    var answered = q.correct + q.wrong + q.skipped;
    $('#quizStep').textContent = q.finished ? '抽查完成' : '第 ' + (q.index + 1) + ' / ' + total + ' 题';
    $('#quizScore').textContent = '答对 ' + q.correct + ' · 答错 ' + q.wrong + (q.skipped ? ' · 跳过 ' + q.skipped : '');
    $('#quizFill').style.width = Math.round((q.finished ? total : answered) / total * 100) + '%';
    $('#deckTag').textContent = '随机抽查 · 共 ' + total + ' 题';
    $('#deckTitle').textContent = state.deck.title;

    if (q.finished) {
      var qTag = $('#cardTag');
      if (qTag) qTag.textContent = '抽查结果';
      $('#cardIndex').textContent = 'DONE';
      var srcEl = $('#cardSource');
      if (srcEl) srcEl.hidden = true;
      cardBody.innerHTML = quizResultHtml();
      cardBody.classList.remove('study-mode');
      footer.innerHTML =
        '<button type="button" class="quiz-btn primary" data-quiz="again">再来一组</button>' +
        '<button type="button" class="quiz-btn ghost" data-quiz="settings">换题量</button>' +
        '<a class="quiz-btn ghost" href="index.html?review=1">看错题本</a>' +
        '<a class="quiz-btn ghost" href="modules.html?book=' + deckBook(state.deckId) + '">返回板块选择</a>';
      return;
    }

    var item = q.items[q.index];
    var card = item.card;
    var qTag2 = $('#cardTag');
    if (qTag2) qTag2.textContent = (item.deckTag && item.deckTag !== item.deckName ? item.deckTag + ' · ' : '') + item.deckName;
    $('#cardIndex').textContent = 'Q ' + pad(q.index + 1);
    var srcEl2 = $('#cardSource');
    if (srcEl2) srcEl2.hidden = true;

    var body = '';
    if (q.dir === 'zh') {
      body += zhHtml(card, true);
      if (q.revealed) {
        body += ruHtml(card, false);
        body += noteHtml(card);
      } else {
        body += '<div class="quiz-ask">先在心里译成俄语，再显示答案</div>';
      }
    } else {
      body += ruHtml(card, true);
      if (q.revealed) {
        body += zhHtml(card, false);
        body += noteHtml(card);
      } else {
        body += '<div class="quiz-ask">先在心里译成中文，再显示答案</div>';
      }
    }
    cardBody.innerHTML = body;
    cardBody.classList.remove('study-mode');

    footer.innerHTML = q.revealed
      ? '<button type="button" class="quiz-btn forget" data-quiz="forget">不记得 <kbd>1</kbd></button>' +
        '<button type="button" class="quiz-btn remember" data-quiz="remember">记得 <kbd>2</kbd></button>'
      : '<button type="button" class="quiz-btn ghost" data-quiz="skip">跳过</button>' +
        '<button type="button" class="quiz-btn primary" data-quiz="reveal">显示答案 <kbd>空格</kbd></button>';
  }

  function handleQuizAction(action) {
    if (action === 'reveal') quizReveal();
    else if (action === 'remember') quizAnswer(true);
    else if (action === 'forget') quizAnswer(false);
    else if (action === 'skip') quizSkip();
    else if (action === 'again') window.location.reload();
    else if (action === 'settings') window.location.href = 'modules.html?book=' + currentBookKey();
  }

  function readFile(file) {
    if (!file) return;
    state.fileName = file.name;
    state.fileText = '';
    state.fileType = /\.json$/i.test(file.name) ? 'json' : 'auto';
    $('#fileName').textContent = file.name + ' · ' + Math.max(1, Math.round(file.size / 1024)) + ' KB';
    var reader = new FileReader();
    reader.onload = function () {
      state.fileText = String(reader.result || '');
      $('#importError').hidden = true;
      hideImportValidation();
    };
    reader.onerror = function () {
      showImportError('文件读取失败，请重试。');
    };
    reader.readAsText(file, 'utf-8');
  }

  document.addEventListener('click', function (event) {
    var hit = event.target.closest('[data-quiz]');
    if (!hit) return;
    event.preventDefault();
    handleQuizAction(hit.dataset.quiz);
  });

  document.querySelectorAll('.mode-switch button, #focusModes button').forEach(function (btn) {
    btn.addEventListener('click', function () { setMode(btn.dataset.mode); });
  });

  var dirSelEl = $('#dirSel');
  if (dirSelEl) dirSelEl.addEventListener('change', function () { setMode(this.value); });
  $('#studyToggle').addEventListener('click', toggleStudy);
  $('#importBtn').addEventListener('click', openModal);
  $('#closeModal').addEventListener('click', closeModal);
  var editToggle = $('#editToggle');
  if (editToggle) {
    editToggle.addEventListener('click', function () {
      state.editEnabled = !state.editEnabled;
      saveUI();
      render();
      showToast(state.editEnabled ? '编辑权限已开启' : '编辑权限已关闭');
    });
  }
  $('#editCardBtn').addEventListener('click', openEditModal);
  // 挖空按钮统一回到底部卡片顶栏（双端一致）
  {
    var webGap = $('#gapBtn');
    var topRight = document.querySelector('.card-top-right');
    if (webGap && topRight) {
      webGap.className = 'mini-btn';
      topRight.insertBefore(webGap, document.getElementById('editCardBtn'));
    }
  }
  var gapBtn = $('#gapBtn');
  if (gapBtn) {
    gapBtn.addEventListener('click', function () {
      state.gapMode = !state.gapMode;
      render();
      showToast(state.gapMode ? '标记模式：点击单词标记不记得的词' : '已退出标记模式，被标记的词会挖空显示');
    });
  }
  $('#closeSourceModal').addEventListener('click', closeSourceModal);
  document.querySelectorAll('[data-close-source]').forEach(function (el) {
    el.addEventListener('click', closeSourceModal);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && sourceModal && !sourceModal.hidden) {
      closeSourceModal();
    }
  });
  $('#closeEditModal').addEventListener('click', closeEditModal);
  $('#saveCardBtn').addEventListener('click', saveCardEdit);
  $('#importConfirm').addEventListener('click', importCurrent);  $('#validateImportBtn').addEventListener('click', validateImport);
  $('#templateBtn').addEventListener('click', downloadTemplate);
  $('#exportBtn').addEventListener('click', exportDeck);
  $('#resetBtn').addEventListener('click', resetDeck);
  $('#backupBtn').addEventListener('click', exportBackup);
  $('#restoreBackupBtn').addEventListener('click', function () { $('#backupFileInput').click(); });
  $('#backupFileInput').addEventListener('change', function (event) {
    restoreBackupFile(event.target.files && event.target.files[0]);
    event.target.value = '';
  });
  $('#clearProgressBtn').addEventListener('click', clearAllProgress);
  $('#renameDeckBtn').addEventListener('click', renameDeck);
  $('#deleteDeckBtn').addEventListener('click', deleteDeck);


  var railList = $('#railList');
  if (railList) {
    railList.addEventListener('click', function (event) {
      var item = event.target.closest('.rail-item');
      if (!item) return;
      switchDeck(item.dataset.deck);
    });
  }
  var phraseListEl = $('#phraseList');
  if (phraseListEl) {
    phraseListEl.addEventListener('click', function (event) {
      var btn = event.target.closest('.ph-item');
      if (!btn || !state.deck) return;
      var keyVal = btn.dataset.cardKey;
      var vi = state.visible.findIndex(function (c) { return cardKey(c) === keyVal; });
      if (vi >= 0) { goTo(vi); return; }
      applyScope('lesson');
      var ss = $('#scopeSel');
      if (ss) ss.value = 'lesson';
      refreshVisible({ fallbackIndex: 0 });
      render();
      var vi2 = state.visible.findIndex(function (c) { return cardKey(c) === keyVal; });
      if (vi2 >= 0) goTo(vi2);
    });
  }
  var railToggle = $('#railToggle');
  if (railToggle) railToggle.addEventListener('click', function () { setRail(!state.rail); });
  var focusToggle = $('#focusToggle');
  if (focusToggle) focusToggle.addEventListener('click', function () { setFocus(!state.focus); });
  var fullscreenToggle = $('#fullscreenToggle');
  if (fullscreenToggle) fullscreenToggle.addEventListener('click', toggleFullscreen);

  document.querySelectorAll('input[name="importMode"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      var field = $('#newDeckField');
      if (field) field.hidden = this.value !== 'new';
    });
  });
  var searchInput = $('#searchInput');
  var searchTimer = null;
  searchInput.addEventListener('input', function () {
    var value = this.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.query = value;
      refreshVisible({ fallbackIndex: 0 });
      render();
    }, 140);
  });

  $('#randomBtn').addEventListener('click', function () {
    var key = currentCard() ? cardKey(currentCard()) : '';
    state.random = !state.random;
    saveGSet({ shuffle: state.random });
    resetRandomOrder();
    refreshVisible({ preferredKey: key, fallbackIndex: state.index });
    render();
    showToast(state.random ? '已开启随机顺序' : '已恢复原有顺序');
  });

  function applyScope(scope, jump) {
    state.scope = scope;
    saveGSet({ scope: scope });
    if (scope === 'dueAll') {
      if (state.deckId !== 'review' && jump !== false) { window.location.href = 'index.html?review=1'; return; }
      state.onlyReview = false; state.dueOnly = false; state.newOnly = false;
    } else {
      state.onlyReview = false;
      state.dueOnly = scope === 'due';
      state.newOnly = scope === 'new';
    }
  }
  var scopeSelEl = $('#scopeSel');
  if (scopeSelEl) scopeSelEl.addEventListener('change', function () {
    applyScope(this.value);
    refreshVisible({ fallbackIndex: 0 });
    render();
  });

  document.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });

  $('#tableInput').addEventListener('input', hideImportValidation);
  $('#jsonInput').addEventListener('input', hideImportValidation);

  $('#fileInput').addEventListener('change', function (event) {
    readFile(event.target.files && event.target.files[0]);
  });

  var dropZone = $('#dropZone');
  ['dragenter', 'dragover'].forEach(function (type) {
    dropZone.addEventListener(type, function (event) {
      event.preventDefault();
      dropZone.classList.add('is-drag');
    });
  });
  ['dragleave', 'drop'].forEach(function (type) {
    dropZone.addEventListener(type, function (event) {
      event.preventDefault();
      dropZone.classList.remove('is-drag');
    });
  });
  dropZone.addEventListener('drop', function (event) {
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) readFile(file);
  });

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-close-modal]')) {
      closeModal();
      return;
    }
    if (event.target.closest('[data-close-edit]')) {
      closeEditModal();
      return;
    }
    if (event.target.closest('#revealBtn')) {
      toggleReveal();
      return;
    }
    if (event.target.closest('[data-reveal]')) {
      toggleReveal(true);
      return;
    }
    if (event.target.closest('[data-grade]') && !event.target.closest('#cardBody')) {
      gradePhrase(Number(event.target.closest('[data-grade]').dataset.grade));
      return;
    }
    if (event.target.closest('[data-clear-filters]')) {
      clearFilters();
      return;
    }
    if (event.target.closest('#prevBtn')) {
      goTo(state.index - 1);
      return;
    }
    if (event.target.closest('#nextBtn')) {
      goNext();
      return;
    }
  });

  cardBody.addEventListener('click', function (event) {
    var gapToggle = event.target.closest('[data-gap-toggle]');
    if (gapToggle) {
      var gapCard = currentCard();
      if (gapCard) {
        toggleGapMark(gapCard, Number(gapToggle.dataset.gapToggle));
        render();
      }
      return;
    }

    var gapReveal = event.target.closest('[data-gap-reveal]');
    if (gapReveal) {
      var revealCard = currentCard();
      if (revealCard) {
        showGap(revealCard, Number(gapReveal.dataset.gapReveal));
        render();
      }
      return;
    }

    var gr = event.target.closest('[data-grade]');
    if (gr) {
      event.preventDefault();
      gradePhrase(Number(gr.dataset.grade));
      return;
    }
    var mark = event.target.closest('[data-mark]');
    if (mark) {
      event.preventDefault();
      markCard(mark.dataset.mark);
      return;
    }
    var token = event.target.closest('.token[data-word-index]');
    if (!token) return;
    event.preventDefault();
    toggleWord(token);
  });

  cardBody.addEventListener('keydown', function (event) {
    var gapEl = event.target.closest('[data-gap-toggle], [data-gap-reveal]');
    if (gapEl && (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')) {
      event.preventDefault();
      event.stopPropagation();
      gapEl.click();
      return;
    }
    var token = event.target.closest('.token[data-word-index]');
    if (!token) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      event.stopPropagation();
      toggleWord(token);
    }
  });

  $('#jumpInput').addEventListener('change', jumpToInput);
  $('#jumpInput').addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      jumpToInput();
      $('#jumpInput').blur();
    }
  });

  document.addEventListener('keydown', function (event) {
    if (!modal.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key === 'Tab') {
        var focusable = Array.prototype.slice.call(modal.querySelectorAll(
          'button:not([disabled]), [href], input:not([hidden]), textarea, select, [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) { return el.offsetParent !== null; });
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (!editModal.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeEditModal();
        return;
      }
      if (event.key === 'Tab') {
        var editFocusable = Array.prototype.slice.call(editModal.querySelectorAll(
          'button:not([disabled]), [href], input:not([hidden]), textarea, select, [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) { return el.offsetParent !== null; });
        if (!editFocusable.length) return;
        var editFirst = editFocusable[0];
        var editLast = editFocusable[editFocusable.length - 1];
        if (event.shiftKey && document.activeElement === editFirst) {
          event.preventDefault();
          editLast.focus();
        } else if (!event.shiftKey && document.activeElement === editLast) {
          event.preventDefault();
          editFirst.focus();
        }
      }
      return;
    }

    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || window.__globalSearchActive) return;
    if (event.repeat && !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    var tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable) return;

    if (event.key === 'Escape') {
      if (state.focus) {
        event.preventDefault();
        setFocus(false);
        return;
      }
      if (hostFullscreen) {
        event.preventDefault();
        postToHost({ type: 'fullscreen', on: false });
        return;
      }
    }

    if (state.quiz) {
      var quiz = state.quiz;
      var quizKey = event.key;
      if (quizKey === ' ' || quizKey === 'Spacebar' || quizKey === 'Enter') {
        event.preventDefault();
        if (!quiz.finished && !quiz.revealed) quizReveal();
        return;
      }
      if (!quiz.finished && quiz.revealed && (quizKey === '1' || quizKey === '2')) {
        event.preventDefault();
        quizAnswer(quizKey === '2');
        return;
      }
      return;
    }
    // 学习进度快捷键：M 已掌握、R 需复习（输入框中除外）
    if (event.key === "m" || event.key === "M") {
      event.preventDefault();
      markCard("mastered");
      return;
    }
    if (event.key === "r" || event.key === "R") {
      event.preventDefault();
      markCard("review");
      return;
    }

    if (['1', '2', '3', '4'].indexOf(event.key) !== -1) { event.preventDefault(); gradePhrase(Number(event.key)); return; }
    if (event.target.closest('button, a, [role="button"]') && (event.key === ' ' || event.key === 'Spacebar')) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(state.index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    } else if (event.key === ' ' || event.key === 'Spacebar') {
      if (state.mode !== 'both') {
        event.preventDefault();
        toggleReveal();
      }
    } else if (event.key === 'g' || event.key === 'G') {
      event.preventDefault();
      state.gapMode = !state.gapMode;
      render();
    } else if (event.key === 's' || event.key === 'S') {
      event.preventDefault();
      toggleStudy();
    } else if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      setFocus(!state.focus);
    } else if (event.key === 'F11') {
      // WebView2 会把 F11 当浏览器全屏吃掉，宿主的 ProcessCmdKey 收不到，
      // 这里显式拦下来转给宿主
      event.preventDefault();
      toggleFullscreen();
    }
  });

  var touchStartX = null;
  var touchStartY = null;
  $('#card').addEventListener('touchstart', function (event) {
    if (!event.touches || !event.touches.length) return;
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
  }, { passive: true });
  $('#card').addEventListener('touchend', function (event) {
    if (touchStartX === null || !event.changedTouches || !event.changedTouches.length) return;
    var dx = event.changedTouches[0].clientX - touchStartX;
    var dy = event.changedTouches[0].clientY - touchStartY;
    touchStartX = null;
    touchStartY = null;
    if (Math.abs(dx) > 52 && Math.abs(dy) < 42) {
      if (dx < 0) goNext(); else goTo(state.index - 1);
    }
  }, { passive: true });

  function init() {
    try {
      state.decks = loadDecks();
      state.progress = loadProgress();
      state.schedule = loadSchedule();
      syncUnifiedPhraseProgress();
      state.gap = loadGap();
      var ui = loadUI();
      state.quizSettings = loadQuizSettings();
      state.lastCards = (ui.lastCards && typeof ui.lastCards === 'object') ? ui.lastCards : {};

      var params = new URLSearchParams(window.location.search);
      var deckParam = params.get('deck');
      var wantedDeck = state.decks[0];
      if (ui.deckId) {
        for (var di = 0; di < state.decks.length; di++) {
          if (state.decks[di].id === ui.deckId) { wantedDeck = state.decks[di]; break; }
        }
      }
      if (deckParam) {
        for (var dj = 0; dj < state.decks.length; dj++) {
          if (state.decks[dj].id === deckParam) { wantedDeck = state.decks[dj]; break; }
        }
      }
      state.deck = wantedDeck;
      state.deckId = wantedDeck.id;
      if (params.get('plan') === '1') {
        var planDeck = loadPlanDeck();
        if (planDeck) {
          state.deck = planDeck;
          state.deckId = 'plan';
        }
      }
      if (params.get('review') === '1') {
        var reviewDeck = buildReviewDeck();
        if (reviewDeck) {
          state.deck = reviewDeck;
          state.deckId = 'review';
        }
      }
      if (ui.lastCard && !state.lastCards[state.deckId]) state.lastCards[state.deckId] = ui.lastCard;

      if (['both', 'ru', 'zh'].includes(ui.mode)) state.mode = ui.mode;
      state.study = !!ui.study;
      state.editEnabled = !!ui.editEnabled;
      state.random = !!ui.random;
      state.onlyReview = !!ui.onlyReview;
      state.dueOnly = !!ui.dueOnly;
      if (typeof ui.rail === 'boolean') state.rail = ui.rail;
      applyRailState();

      var mode = params.get('mode');
      if (['both', 'ru', 'zh'].includes(mode)) state.mode = mode;
      if (params.has('study')) state.study = params.get('study') === '1';
      if (params.get('q')) state.query = params.get('q');
      if (params.get('review') === '1') state.onlyReview = true;
      if (params.get('edit') === '1' || params.get('editSave') === '1') state.editEnabled = true;
      if (params.get('due') === '1') state.dueOnly = true;
      if (params.get('random') === '1') state.random = true;
      (function applyGlobalSettings() {
        var gs = loadGSet();
        if (!params.has('mode') && gs.displayMode) state.mode = gs.displayMode === 'ru2zh' ? 'ru' : (gs.displayMode === 'zh2ru' ? 'zh' : 'both');
        if (!params.has('random') && typeof gs.shuffle === 'boolean') state.random = gs.shuffle;
        if (typeof gs.showRail === 'boolean') { state.rail = gs.showRail; applyRailState(); }
        if (!params.has('review') && !params.has('due') && gs.scope && gs.scope !== 'dueAll') applyScope(gs.scope, false);
        else if (!params.has('review') && !params.has('due') && gs.scope === 'dueAll' && !params.has('deck') && state.deckId !== 'review') { window.location.replace('index.html?review=1'); }
        else state.scope = state.onlyReview ? 'due' : (state.dueOnly ? 'due' : 'lesson');
      })();

      var cardParam = parseInt(params.get('card'), 10);
      if (!isNaN(cardParam)) {
        state.query = params.get('q') || '';
        state.onlyReview = params.get('review') === '1';
        state.random = params.get('random') === '1';
      }

      if (params.get('clearProgress') === '1') {
        state.progress = {};
        saveProgress();
      }

      var markParam = params.get('mark');
      if ((markParam === 'mastered' || markParam === 'review') && !isNaN(cardParam)) {
        var preCard = state.deck.cards[cardParam - 1];
        if (preCard) {
          var preKey = cardKey(preCard);
          state.progress[preKey] = markParam;
          if (markParam === 'review') {
            state.schedule[preKey] = { due: todayKey(), interval: 1, lapses: 1 };
          } else {
            state.schedule[preKey] = { due: addDaysKey(7), interval: 7, lapses: 0 };
          }
          saveProgress();
          saveSchedule();
        }
      }

      renderDeckOptions();
        if (params.get('quiz') === '1') startQuiz();
      var preferred = !isNaN(cardParam) ? '' : (state.lastCards[state.deckId] || ui.lastCard || '');
      refreshVisible({ preferredKey: preferred, fallbackIndex: 0 });
      if (!isNaN(cardParam)) {
        state.index = Math.max(0, Math.min(state.visible.length - 1, cardParam - 1));
      }

      state.revealed = params.get('reveal') === '1' && state.mode !== 'both';
      var search = $('#searchInput');
      if (search) search.value = state.query;
      render();

      if (params.get('word') !== null) {
        var wordIndex = parseInt(params.get('word'), 10);
        var token = cardBody.querySelector('.token[data-word-index="' + wordIndex + '"]');
        if (token) {
          token.classList.add('is-revealed');
          token.setAttribute('aria-expanded', 'true');
        }
      }
      if (params.get('focus') === '1') setFocus(true);
      if (params.get('import') === '1') openModal();
      if (params.get('edit') === '1') openEditModal();
      if (params.get('source') === '1') openSourceModal();
      if (params.get('editSave') === '1') {
        openEditModal();
        $('#editNote').value = '编辑测试';
        saveCardEdit();
      }
      if (params.get('validate') === '1') {
        openModal();
        switchTab('table');
        $('#tableInput').value = 'тест\t测试\t名词 · 阳性单数 · 主格\t词组\nтест\t测试\t名词 · 阳性单数 · 主格\t词组';
        validateImport();
      }
    } catch (err) {
      cardBody.innerHTML = '<div class="fatal-error"><strong>程序启动失败</strong><p>' +
        escapeHtml(err && err.message ? err.message : String(err)) +
        '</p><p>请确认 data/deck.js 与 app.js 在同一目录下。</p></div>';
      showToast('程序启动失败，请查看页面提示');
    }
  }

  window.addEventListener('resize', function () { invalidateFit(); scheduleFit(); });

  initHostBridge();
  init();
})();
