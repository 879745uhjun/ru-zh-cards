(function () {
  'use strict';
  if (document.getElementById('versionUpdateModal')) return;
  if (/changelog\.html$/i.test(location.pathname)) return;
  var _pg = (location.pathname.split('/').pop() || '').toLowerCase();
  if (_pg && _pg !== 'home.html') return;

  var DATA = window.RU_ZH_VERSIONS || {};
  var CURRENT = DATA.current;
  var VERSIONS = Array.isArray(DATA.versions) ? DATA.versions : [];
  if (!CURRENT || !VERSIONS.length) return;

  var SEEN_KEY = 'ru-zh-cards-version-seen-v1';
  var MUTE_KEY = 'ru-zh-cards-version-muted-v1';
  var DEFAULT_SEEN = VERSIONS[1] ? VERSIONS[1].version : '0';

  function read(key) { try { return localStorage.getItem(key); } catch (err) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (err) {} }
  function versionParts(v) {
    return String(v || '0').split('.').map(function (part) { return parseInt(part, 10) || 0; });
  }
  function compareVersion(a, b) {
    var left = versionParts(a);
    var right = versionParts(b);
    var length = Math.max(left.length, right.length);
    for (var i = 0; i < length; i++) {
      var diff = (left[i] || 0) - (right[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]);
    });
  }

  // 双端状态：本端是应用还是浏览器，两端各在什么版本（数据来自 data/deploy.js）
  function endVersions() {
    var D = window.RU_ZH_DEPLOY || {};
    return { app: D.app || '', web: D.web || '' };
  }
  function endsLine() {
    var ends = endVersions();
    var isApp = !/(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname);
    var mine = isApp ? ends.app : ends.web;
    var other = isApp ? ends.web : ends.app;
    var mineLabel = isApp ? '应用端' : '浏览器端';
    var otherLabel = isApp ? '浏览器端' : '应用端';
    return '<p class="version-ends">本端：<b>' + esc(mineLabel) + (mine ? ' v' + esc(mine) : ' 未记录') + '</b>' +
      ' · ' + esc(otherLabel) + (other ? ' v' + esc(other) : ' 未记录') +
      ' · 本端' + (isApp ? '打包版本即最新' : '线上版本见更新日志') + '。</p>';
  }

  var seen = read(SEEN_KEY) || DEFAULT_SEEN;
  var muted = read(MUTE_KEY) === '1';
  if (muted || compareVersion(seen, CURRENT) >= 0) return;
  var missed = [];
  var _seenV = {};
  VERSIONS.forEach(function (item) { if (compareVersion(item.version, seen) > 0 && !_seenV[item.version]) { _seenV[item.version] = 1; missed.push(item); } });
  if (!missed.length) return;

  var modal = document.createElement('div');
  modal.className = 'version-modal';
  modal.id = 'versionUpdateModal';
  modal.innerHTML =
    '<div class="version-backdrop" data-version-close></div>' +
    '<section class="version-panel" role="dialog" aria-modal="true" aria-labelledby="versionUpdateTitle">' +
      '<header class="version-head">' +
        '<button class="version-close" type="button" data-version-close aria-label="关闭"><span data-icon="x" aria-hidden="true"></span></button>' +
        '<h2 id="versionUpdateTitle">已更新至 ' + esc(missed[0].label) + '</h2>' +
        '<p>' + esc(missed[0].date) + '</p>' +
      '</header>' +
      '<div class="version-scroll">' +
        '<details><summary>查看本次更新内容</summary>' +
          endsLine() +
          missed.map(function (item) {
            return '<article class="version-item">' +
              (missed.length > 1 ? '<h3>' + esc(item.label) + '</h3>' : '') +
              '<ul>' + (item.items || []).map(function (text) { return '<li>' + esc(text) + '</li>'; }).join('') + '</ul>' +
            '</article>';
          }).join('') +
        '</details>' +
      '</div>' +
      '<footer class="version-foot">' +
        '<label class="version-remember"><input type="checkbox" id="versionRemember"> 以后不再自动弹出</label>' +
        '<div class="version-actions">' +
          '<a class="version-link" href="changelog.html" id="versionLogLink">查看完整更新日志</a>' +
          '<button class="version-ok" type="button" id="versionOk">知道了</button>' +
        '</div>' +
      '</footer>' +
    '</section>';

  var previousFocus = document.activeElement;
  var overflow = document.body.style.overflow;
  function close(remember) {
    write(SEEN_KEY, CURRENT);
    if (remember) write(MUTE_KEY, '1');
    modal.remove();
    document.body.style.overflow = overflow;
    previousFocus.focus({ preventScroll: true });
  }

  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';
  var remember = modal.querySelector('#versionRemember');
  modal.querySelector('#versionOk').addEventListener('click', function () { close(remember && remember.checked); });
  modal.querySelector('#versionLogLink').addEventListener('click', function () { write(SEEN_KEY, CURRENT); });
  modal.querySelectorAll('[data-version-close]').forEach(function (el) {
    el.addEventListener('click', function () { close(remember && remember.checked); });
  });
  modal.querySelector('#versionOk').focus({ preventScroll: true });
  modal.addEventListener('keydown', function (event) {
    if (event.key === 'Tab') {
      var first = modal.querySelector('.version-close');
      var last = modal.querySelector('#versionOk');
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    if (event.key === 'Escape' && document.getElementById('versionUpdateModal')) {
      close(remember && remember.checked);
    }
  });
})();
