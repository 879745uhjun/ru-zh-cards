/* 应用端左侧快捷栏：把「书首页 / 背卡片 / 本课全部 / 学习计划 / 来源查询 / 文本库 / 更新日志」
   和课程列表放到左边，页面主体（<main>）放到右边。
   只在 app.local（WebView2 应用）或 URL 带 ?ui=v3 时生效；浏览器端不加任何东西。 */
(function () {
  'use strict';

  // 注意：页面脚本可能会用 history.replaceState 改写地址栏（例如整课页切课程），
  // 那时 ?ui=v3 会被清掉，所以优先看 <head> 引导脚本已经打好的 app-ui 标记。
  var isApp = location.hostname === 'app.local' || location.hostname === 'ruzh' ||
    document.documentElement.className.indexOf('app-ui') !== -1 ||
    location.search.indexOf('ui=v3') !== -1;
  if (!isApp) return;
  if (document.documentElement.className.indexOf('app-ui') === -1) {
    document.documentElement.className += ' app-ui';
  }
  // 学习页（index.html）自己就带课程栏，不重复加
  var page = (location.pathname.split('/').pop() || 'book.html').toLowerCase();
  if (page === 'index.html') return;

  var params = new URLSearchParams(location.search);
  var currentDeck = params.get('deck') || '';

  var NAV = [
    ['book.html', '书首页'],
    ['index.html', '背卡片'],
    ['unit.html', '本课全部'],
    ['plan.html', '学习计划'],
    ['sources.html', '来源查询'],
    ['texts.html', '文本库'],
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
    if (!window.RU_ZH_DECKS_SOURCE || typeof window.RU_ZH_DECKS_SOURCE.load !== 'function') return [];
    try {
      return window.RU_ZH_DECKS_SOURCE.load().filter(function (deck) {
        return deck && deck.id !== 'plan' && deck.id !== 'review' && deck.id !== 'quiz';
      });
    } catch (err) { return []; }
  }

  function build() {
    var main = document.querySelector('main');
    if (!main || document.querySelector('.app-rail')) return;

    var shell = document.createElement('div');
    shell.className = 'app-shell';
    main.parentNode.insertBefore(shell, main);
    shell.appendChild(main);

    var rail = document.createElement('aside');
    rail.className = 'app-rail';
    rail.setAttribute('aria-label', '快捷导航');

    var html = '<div class="rail-head"><span class="rail-title">快捷</span>' +
      '<span class="rail-hint">应用端</span></div>' +
      '<nav class="rail-list app-rail-nav">' +
      NAV.map(function (item) {
        var active = item[0] === page || (page === '' && item[0] === 'book.html');
        return '<a class="rail-item app-rail-link' + (active ? ' active' : '') + '" href="' + item[0] + '"' +
          (active ? ' aria-current="page"' : '') + '>' +
          '<span class="rail-name">' + esc(item[1]) + '</span></a>';
      }).join('') +
      '</nav>';

    var list = decks();
    if (list.length) {
      var deckHref = page === 'unit.html' ? 'unit.html?deck=' : 'index.html?deck=';
      html += '<div class="rail-head rail-head-sub"><span class="rail-title">课程</span>' +
        '<span class="rail-hint">' + list.length + ' 课</span></div>' +
        '<nav class="rail-list">' +
        list.map(function (deck, i) {
          var active = deck.id === currentDeck;
          return '<a class="rail-item' + (active ? ' active' : '') + '" href="' + deckHref + encodeURIComponent(deck.id) + '"' +
            (active ? ' aria-current="true"' : '') + ' title="' + esc(deck.title) + ' · ' + deck.cards.length + ' 张">' +
            '<span class="rail-num">' + String(i + 1).padStart(2, '0') + '</span>' +
            '<span class="rail-name">' + esc(shortTitle(deck.title)) + '</span>' +
            '<span class="rail-count">' + deck.cards.length + '</span></a>';
        }).join('') +
        '</nav>';
    }

    html += '<p class="rail-foot">点课程进本课 · 点「背卡片」开始背</p>';
    rail.innerHTML = html;
    shell.insertBefore(rail, main);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
