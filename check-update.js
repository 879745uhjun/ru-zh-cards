/* 版本号旁「检查更新」按钮：联网比对线上最新版本并提示（自包含，样式由本脚本注入） */
(function () {
  var ONLINE = 'https://879745uhjun.github.io/ru-zh-cards/data/versions.js';
  function cmp(a, b) {
    var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  window.__verCompare = cmp;
  function localVer() {
    var V = window.RU_ZH_VERSIONS;
    if (V && V.current) return V.current;
    var b = document.getElementById('verBadge');
    if (b) { var m = /v([\d.]+)/.exec(b.textContent || ''); if (m) return m[1]; }
    return '';
  }
  var pop = null, popTimer = null;
  function closePop() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null;
    if (popTimer) { clearTimeout(popTimer); popTimer = null; }
  }
  function showPop(btn, html, kind) {
    closePop();
    pop = document.createElement('div');
    pop.className = 'ver-pop ver-pop-' + kind;
    pop.id = 'verPop';
    pop.innerHTML = html;
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect();
    var pw = pop.offsetWidth || 280;
    pop.style.top = (r.bottom + 8) + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8)) + 'px';
    popTimer = setTimeout(closePop, 7000);
  }
  document.addEventListener('click', function (ev) {
    if (pop && !pop.contains(ev.target) && ev.target.id !== 'checkUpdateBtn') closePop();
  });
  function check(btn) {
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = '检查中…';
    fetch(ONLINE + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('http');
      return r.text();
    }).then(function (txt) {
      var m = /"current"\s*:\s*"([^"]+)"/.exec(txt);
      var latest = m ? m[1] : '';
      var cur = localVer();
      btn.disabled = false;
      btn.textContent = old;
      if (!latest) { showPop(btn, '无法确认最新版本，请检查网络后重试。', 'err'); return; }
      if (cur && cmp(latest, cur) > 0) {
        btn.textContent = '有新版 v' + latest;
        showPop(btn, '发现新版 <b>v' + latest + '</b>（当前 v' + cur + '）<br><a href="changelog.html">查看更新日志</a> · <a href="download.html">下载最新版</a>', 'new');
      } else {
        showPop(btn, '已是最新版本 <b>v' + (cur || latest) + '</b>。', 'ok');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = old;
      showPop(btn, '检查失败，请检查网络后重试。', 'err');
    });
  }
  function injectStyle() {
    if (document.getElementById('ver-check-style')) return;
    var st = document.createElement('style');
    st.id = 'ver-check-style';
    st.textContent =
      '.ver-check-btn{margin-left:6px;padding:2px 10px;border:1px solid #d9b6ad;border-radius:999px;background:rgba(255,253,248,.85);color:#8d2a22;font-size:10.5px;font-weight:700;cursor:pointer;vertical-align:2px}' +
      '.ver-check-btn:hover{background:#f7e9e5}' +
      '.ver-check-btn:disabled{opacity:.6;cursor:wait}' +
      '.unit-brand .ver{margin-left:6px;padding:1px 6px;border:1px solid #d9b6ad;border-radius:5px;color:#8d2a22;font-family:Consolas,monospace;font-size:10px;vertical-align:2px}' +
      '.ver-pop{position:fixed;z-index:120;max-width:min(320px,calc(100vw - 16px));background:#fffdf8;border:1px solid #d8ccba;border-radius:12px;box-shadow:0 14px 36px rgba(31,42,56,.18);padding:12px 14px;font-size:12.5px;line-height:1.7;color:#344150}' +
      '.ver-pop a{color:#8d2a22;font-weight:600}' +
      '.ver-pop-new{border-color:#e0b0a6}' +
      '@media(max-width:760px){.ver-check-btn{min-height:28px;padding:3px 12px}}';
    document.head.appendChild(st);
  }
  function init() {
    injectStyle();
    var badge = document.getElementById('verBadge') || document.querySelector('.brand-version');
    if (!badge) return;
    var cur = localVer();
    if (cur) badge.textContent = 'BETA v' + cur;
    if (document.getElementById('checkUpdateBtn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'checkUpdateBtn';
    btn.className = 'ver-check-btn';
    btn.textContent = '检查更新';
    btn.title = '联网检查是否有新版本';
    badge.parentNode.insertBefore(btn, badge.nextSibling);
    btn.addEventListener('click', function (ev) { ev.stopPropagation(); check(btn); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
