/* 更新日志的双端标注：给每条版本加上「应用端 / 浏览器端」是否已包含，
   并标出你正在用的这一端（本端）。数据来自 data/versions.js + data/deploy.js。 */
(function () {
  'use strict';

  var V = window.RU_ZH_VERSIONS || {};
  var D = window.RU_ZH_DEPLOY || {};
  if (!V.current) return;

  var isApp = document.documentElement.className.indexOf('app-ui') !== -1;
  var mine = isApp ? 'app' : 'web';
  var mineLabel = isApp ? '应用端' : '浏览器端';
  var otherLabel = isApp ? '浏览器端' : '应用端';
  var other = isApp ? 'web' : 'app';

  var ends = {
    app: D.app || V.current,
    web: D.web || ''
  };

  function parts(v) {
    return String(v || '0').split('.').map(function (n) { return parseInt(n, 10) || 0; });
  }
  function compare(a, b) {
    var x = parts(a), y = parts(b), len = Math.max(x.length, y.length);
    for (var i = 0; i < len; i++) {
      var diff = (x[i] || 0) - (y[i] || 0);
      if (diff) return diff;
    }
    return 0;
  }
  function has(end, version) {
    if (!ends[end]) return false;
    return compare(ends[end], version) >= 0;
  }
  function behindCount(end) {
    if (!ends[end] || !Array.isArray(V.versions)) return 0;
    return V.versions.filter(function (item) { return compare(item.version, ends[end]) > 0; }).length;
  }
  function versionText(end) {
    if (!ends[end]) return '未记录';
    var lag = behindCount(end);
    return 'v' + ends[end] + (lag ? '（落后 ' + lag + ' 版）' : '（已是最新）');
  }

  // 1) 头部摘要：本端是哪个端、两端各在什么版本
  var hero = document.querySelector('.log-hero p');
  if (hero) {
    var line = document.createElement('p');
    line.className = 'log-ends-summary';
    line.innerHTML = '本端：<b>' + mineLabel + ' ' + versionText(mine) + '</b>' +
      ' · 另一端：' + otherLabel + ' ' + versionText(other) +
      ' · 最新：v' + V.current;
    hero.parentNode.insertBefore(line, hero.nextSibling);
  }

  // 2) 每条版本加两个端的状态
  Array.prototype.forEach.call(document.querySelectorAll('.log-entry'), function (entry) {
    var verEl = entry.querySelector('.log-version');
    if (!verEl || entry.querySelector('.end-chips')) return;
    var version = (verEl.textContent || '').replace(/^[^0-9]*/, '').trim();
    if (!version) return;

    function chip(end, label) {
      var ok = has(end, version);
      var cls = 'end-chip ' + (ok ? 'ok' : 'no') + (end === mine ? ' is-mine' : '');
      var title = label + (ends[end] ? ' v' + ends[end] : '') + (ok ? ' 已包含这一版' : ' 还没有这一版');
      return '<span class="' + cls + '" title="' + title + '">' +
        (end === mine ? '本端·' : '') + label + ' ' + (ok ? '<span data-icon="check" aria-hidden="true"></span>' : '<span data-icon="x" aria-hidden="true"></span>') + '</span>';
    }

    var row = document.createElement('div');
    row.className = 'end-chips';
    row.innerHTML = chip('app', '应用') + chip('web', '浏览器') +
      (has(mine, version) ? '' : '<span class="end-chip todo">本端待更新</span>');
    var head = entry.querySelector('.log-head');
    if (head && head.parentNode) head.parentNode.insertBefore(row, head.nextSibling);
  });

  // 3) 页脚：线上版本用部署数据，而不是页面自己的版本
  var foot = document.querySelector('.log-foot');
  if (foot && ends.web) {
    foot.textContent = '更新记录会继续追加到这里。浏览器端线上版本：Beta v' + ends.web +
      '；应用端版本：Beta v' + ends.app + '。';
  }
})();
