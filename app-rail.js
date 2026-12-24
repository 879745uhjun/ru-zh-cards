/* 应用端左侧快捷栏：把「书首页 / 背卡片 / 本课全部 / 学习计划 / 来源查询 / 对话和课文 / 更新日志」
   和课程列表放到左边，页面主体（<main>）放到右边。
   只在 app.local（WebView2 应用）或 URL 带 ?ui=v3 时生效；浏览器端不加任何东西。 */
(function () {
  'use strict';

  // 注意：页面脚本可能会用 history.replaceState 改写地址栏（例如整课页切课程），
  // 那时 ?ui=v3 会被清掉，所以优先看 <head> 引导脚本已经打好的 app-ui 标记。
  var isApp = location.hostname === 'app.local' || location.hostname === 'ruzh' ||
    document.documentElement.className.indexOf('app-ui') !== -1 ||
    location.search.indexOf('ui=v3') !== -1;
  if (document.body) initGlobalSidebar();
  else document.addEventListener('DOMContentLoaded', initGlobalSidebar);
  if (!isApp) return;
  if (document.documentElement.className.indexOf('app-ui') === -1) {
    document.documentElement.className += ' app-ui';
  }
  // 学习页（index.html）自己就带课程栏，不重复加
  var page = (location.pathname.split('/').pop() || 'book.html').toLowerCase();
  // 学习页自己就带课程栏，不重复加；但顶部快捷条仍要融进头部
  var skipRail = page === 'index.html' || page === 'single.html';

  var params = new URLSearchParams(location.search);
  var currentDeck = params.get('deck') || '';

  var NAV = [
    ['home.html?pick=1', '首页'],
    ['index.html', '背卡片'],
    ['unit.html', '本课全部'],
    ['plan.html', '学习计划'],
    ['sources.html', '来源查询'],
    ['texts.html', '对话和课文'],
    ['changelog.html', '更新日志']
  ];

  function esc(text) {
    return String(text == null ? '' : text).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function shortTitle(title) {
    var text = String(title || '').trim();
    var cut = text.lastIndexOf('·');
    return cut >= 0 ? text.slice(cut + 1).trim() : text;
  }

  function decks() {
    var source = window.RU_ZH_DECKS_SOURCE;
    if (!source) return [];
    try {
      // 优先用轻量接口（只取标题与张数），没有就退回完整 load()
      if (typeof source.titles === 'function') {
        return source.titles().filter(function (deck) {
          return deck && deck.id !== 'plan' && deck.id !== 'review' && deck.id !== 'quiz';
        });
      }
      return source.load().filter(function (deck) {
        return deck && deck.id !== 'plan' && deck.id !== 'review' && deck.id !== 'quiz';
      });
    } catch (err) { return []; }
  }

  /* 当前课本：课程栏只列这本书的课，不能把书 3 和书 2 混在一起编号 */
  function bookOf(id) { return String(id || '').indexOf('b2-') === 0 ? 'b2' : 'b3'; }
  function currentBook() {
    var m = /[?&]book=(b\d)/.exec(location.search);
    if (m) return m[1];
    if (currentDeck) return bookOf(currentDeck);
    try {
      var v = localStorage.getItem('ru-zh-cards-book-default-v1');
      if (v === 'b1' || v === 'b2' || v === 'b3') return v;
    } catch (e) {}
    return 'b3';
  }

  window.addEventListener('deckchange', function () {
    currentDeck = new URLSearchParams(location.search).get('deck');
    var rail = document.getElementById('appRail');
    if (rail) delete rail.dataset.filled;
    build();
  });

  function build() {
    // 页面里已经写好了 .app-shell + <aside id="appRail">，这里只负责填内容，
    // 不再把 <main> 搬来搬去（之前每次切页都会先错位再跳一下）。
    var rail = document.getElementById('appRail');
    if (!rail) {
      var main = document.querySelector('main');
      if (!main) return;
      var shell = document.createElement('div');
      shell.className = 'app-shell';
      main.parentNode.insertBefore(shell, main);
      shell.appendChild(main);
      rail = document.createElement('aside');
      rail.className = 'app-rail';
      rail.id = 'appRail';
      rail.setAttribute('aria-label', '快捷导航');
      shell.insertBefore(rail, main);
    }
    if (rail.dataset.filled === '1') return;
    rail.dataset.filled = '1';

    /* 「背卡片 / 本课全部」必须带 deck 参数：裸 index.html 无参数会被
       index.html 头部脚本跳去 home.html，home.html 在「直接进默认课本」
       开启时又跳回 book.html，看起来就像点了没反应、卡几秒弹回来。 */
    var allDecks = decks();
    var book = currentBook();
    var list = allDecks.filter(function (d) { return bookOf(d.id) === book; });
    var targetDeck = currentDeck || (list[0] && list[0].id) || (book === 'b2' ? 'b2-1' : 'lesson1');
    function navHref(href) {
      if (href === 'texts.html') return 'texts.html?book=' + book;
      if (href === 'index.html') return 'index.html?deck=' + encodeURIComponent(targetDeck);
      if (href === 'unit.html') return 'unit.html?deck=' + encodeURIComponent(targetDeck);
      if (href === 'book.html') return 'book.html?book=' + encodeURIComponent(book === 'b1' ? 'b3' : book);
      return href;
    }

    var html = '<div class="rail-head"><span class="rail-title">快捷</span>' +
      '<span class="rail-hint">应用端</span></div>' +
      '<nav class="rail-list app-rail-nav">' +
      NAV.map(function (item) {
        var active = item[0] === page || (page === '' && item[0] === 'book.html');
        return '<a class="rail-item app-rail-link' + (active ? ' active' : '') + '" href="' + esc(navHref(item[0])) + '"' +
          (active ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-name">' + esc(item[1]) + '</span></a>';
      }).join('') +
      '</nav>';
    if (list.length) {
      var deckHref = page === 'unit.html' ? 'unit.html?deck=' : 'index.html?deck=';
      html += '<div class="rail-head rail-head-sub"><span class="rail-title">课程</span>' +
        '<span class="rail-hint">' + list.length + ' 课</span></div>' +
        '<nav class="rail-list">' +
        list.map(function (deck, i) {
          var active = deck.id === currentDeck;
          return '<a class="rail-item' + (active ? ' active' : '') + '" href="' + deckHref + encodeURIComponent(deck.id) + '"' +
            (active ? ' aria-current="true"' : '') + ' title="' + esc(deck.title) + ' · ' + (deck.count || (deck.cards ? deck.cards.length : 0)) + ' 张">' +
            '<span class="rail-num">' + String(i + 1).padStart(2, '0') + '</span>' +
            '<span class="rail-name">' + esc(shortTitle(deck.title)) + '</span>' +
            '<span class="rail-count">' + (deck.count || (deck.cards ? deck.cards.length : 0)) + '</span></a>';
        }).join('') +
        '</nav>';
    }

    html += '<p class="rail-foot">点课程进本课 · 点「背卡片」开始背</p>';
    rail.innerHTML = html;
  }

  // 把顶部那条「快捷 / 上一级 / 翻页 / 书首页 / 日志 / 编辑」融进页面头部的控件行，
  // 不再单独占一行。书首页、日志在左栏已经有了，这里只留真正有用的：上一级、翻页、编辑。
  function mergeQuickBar() {
    var bar = document.querySelector('.global-sidebar');
    var header = document.querySelector('.unit-header') || document.querySelector('.topbar');
    if (!bar || !header) return;

    var target = header.querySelector('.unit-controls') ||
      header.querySelector('.top-actions') ||
      header.querySelector('.top-links');
    if (!target) {
      // 头部没有可用的控件区（例如书首页只有品牌 + 下载入口）→ 直接不显示这条，
      // 否则它会和 sticky 的页头叠在一起，滚动时卡半截
      bar.parentNode.removeChild(bar);
      return;
    }

    var group = document.createElement('div');
    group.className = 'gs-inline';

    // 页面自己已经有「上一级」按钮的（本课 / 计划 / 来源 / 文本 / 日志），就不重复搬
    var back = document.getElementById('gsBack');
    var headerHasBack = !!header.querySelector('#backLevelLink');
    if (back && !back.classList.contains('is-disabled') && !headerHasBack) group.appendChild(back);

    // 页面自己有翻页条的（学习页），顶部就不再放一份
    var pageGroup = bar.querySelector('.gs-page-group');
    var prev = document.getElementById('gsPrev');
    var hasPager = !!document.querySelector('.pager');
    if (pageGroup && prev && !prev.disabled && !hasPager) group.appendChild(pageGroup);

    // 学习页卡片右上角已经有「编辑」，顶部不再重复
    var edit = document.getElementById('gsEdit');
    var hasCardEdit = !!document.getElementById('editCardBtn');
    if (edit && !edit.disabled && !hasCardEdit) group.appendChild(edit);

    if (group.children.length) {
      target.insertBefore(group, target.firstChild);
      bar.parentNode.removeChild(bar);
    } else {
      bar.style.display = 'none';
    }
  }

  /* 全局快捷条（原 sidebar.js，2.9.40 并入）：上一级 / 翻页代理 / 编辑开关。
     无条件初始化（与旧 sidebar.js 行为一致），mergeQuickBar 再按页去重融进头部。 */
  function initGlobalSidebar() {
    if (document.querySelector('.global-sidebar')) return;
    var gdPage = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    var gdParams = new URLSearchParams(location.search);
    var gdDeck = gdParams.get('deck') || 'lesson1';
    var gdDeckSelect = document.getElementById('deckSelect');
    if (gdDeckSelect && gdDeckSelect.value) gdDeck = gdDeckSelect.value;
    var gdIsCard = gdPage === 'index.html' || gdPage === '';
    var gdIsBook = gdPage === 'book.html';
    var gdBk0 = gdParams.get('book');
    var gdBookOfDeck = (gdBk0 === 'b1' || gdBk0 === 'b2' || gdBk0 === 'b3') ? gdBk0 : (gdDeck.indexOf('b2-') === 0 ? 'b2' : 'b3');
    var modulesHref = 'modules.html?book=' + gdBookOfDeck;
    var backSource = document.getElementById('backLevelLink');
    var backHref = gdIsBook ? '' : (backSource ? backSource.getAttribute('href') : modulesHref);
    var editToggle = document.getElementById('editToggle');
    var sidebar = document.createElement('aside');
    sidebar.className = 'global-sidebar';
    sidebar.setAttribute('aria-label', '全局工具栏');
    function gsLink(href, icon, label, id, extra) {
      return '<a class="gs-btn' + (extra || '') + '" id="' + id + '" href="' + href + '">' +
        '<span class="gs-icon" data-icon="' + icon + '" aria-hidden="true"></span><span>' + label + '</span></a>';
    }
    var html = '<span class="gs-caption">快捷</span>';
    html += gsLink(gdIsBook ? modulesHref : (backHref || modulesHref), 'arrow-left', '上一级', 'gsBack', ' gs-back' + (gdIsBook ? ' is-disabled' : ''));
    html += '<span class="gs-divider" aria-hidden="true"></span>';
    html += '<span class="gs-page-group"><span class="gs-page-label">翻页</span>';
    html += '<button class="gs-btn gs-page" id="gsPrev" type="button"' + (gdIsCard ? '' : ' disabled') + '><span class="gs-icon" data-icon="arrow-up" aria-hidden="true"></span><span>上一页</span></button>';
    html += '<button class="gs-btn gs-page" id="gsNext" type="button"' + (gdIsCard ? '' : ' disabled') + '><span class="gs-icon" data-icon="arrow-down" aria-hidden="true"></span><span>下一页</span></button>';
    html += '</span>';
    html += '<span class="gs-divider" aria-hidden="true"></span>';
    html += gsLink(modulesHref, 'home', '板块首页', 'gsBook', gdPage === 'book.html' ? ' active' : '');
    html += gsLink('changelog.html', 'file-text', '日志', 'gsLog', gdPage === 'changelog.html' ? ' active' : '');
    html += '<button class="gs-btn" id="gsEdit" type="button" aria-pressed="false"' + (editToggle ? '' : ' disabled') + '><span class="gs-icon" data-icon="pencil" aria-hidden="true"></span><span>编辑</span></button>';
    sidebar.innerHTML = html;
    document.body.appendChild(sidebar);
    var gsBack = document.getElementById('gsBack');
    var gsPrev = document.getElementById('gsPrev');
    var gsNext = document.getElementById('gsNext');
    var gsEdit = document.getElementById('gsEdit');
    if (gsEdit && editToggle) gsEdit.addEventListener('click', function () { editToggle.click(); });
    if (gsPrev) gsPrev.addEventListener('click', function () { var b = document.getElementById('prevBtn'); if (b) b.click(); });
    if (gsNext) gsNext.addEventListener('click', function () { var b = document.getElementById('nextBtn'); if (b) b.click(); });
    function gsSync() {
      if (gsBack) {
        if (gdIsBook) { gsBack.classList.add('is-disabled'); gsBack.setAttribute('aria-disabled', 'true'); }
        else {
          gsBack.classList.remove('is-disabled');
          gsBack.removeAttribute('aria-disabled');
          var source = document.getElementById('backLevelLink');
          if (source) gsBack.href = source.getAttribute('href');
          else gsBack.href = gdParams.get('from') === 'unit' ? 'unit.html?deck=' + encodeURIComponent(gdDeck) : modulesHref;
        }
      }
      if (gsPrev && gsNext) {
        var p = document.getElementById('prevBtn');
        var n = document.getElementById('nextBtn');
        gsPrev.disabled = !p || p.disabled;
        gsNext.disabled = !n || n.disabled;
      }
      if (gsEdit) {
        if (!editToggle) gsEdit.disabled = true;
        else {
          gsEdit.disabled = false;
          var on = editToggle.getAttribute('aria-pressed') === 'true';
          gsEdit.setAttribute('aria-pressed', on ? 'true' : 'false');
          gsEdit.querySelector('span:last-child').textContent = on ? '编辑开' : '编辑';
        }
      }
    }
    gsSync();
    setInterval(gsSync, 350);
  }

  function start() {
    initGlobalSidebar();
    if (!skipRail) build();
    mergeQuickBar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
