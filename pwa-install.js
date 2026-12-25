/* 手机端 PWA 安装入口：捕获 beforeinstallprompt，安卓走浏览器安装提示；iOS 给 Safari 操作说明浮层 */
(function () {
  'use strict';
  var deferred = null;
  var pop = null, popTimer = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener('appinstalled', function () {
    document.querySelectorAll('[data-pwa-install]').forEach(function (b) {
      b.textContent = '已添加到主屏幕';
      b.disabled = true;
    });
    showPop(null, '已安装到主屏幕，从桌面图标打开即可离线使用。');
  });
  function ensureStyle() {
    if (document.getElementById('pwa-inst-style')) return;
    var st = document.createElement('style');
    st.id = 'pwa-inst-style';
    st.textContent = '.pwa-inst-pop{position:fixed;z-index:120;max-width:min(340px,calc(100vw - 24px));background:#fffdf8;border:1px solid #d8ccba;border-radius:14px;box-shadow:0 14px 36px rgba(31,42,56,.18);padding:13px 15px;font-size:12.5px;line-height:1.75;color:#344150}';
    document.head.appendChild(st);
  }
  function closePop() {
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    pop = null;
    if (popTimer) { clearTimeout(popTimer); popTimer = null; }
  }
  function showPop(btn, html) {
    ensureStyle();
    closePop();
    pop = document.createElement('div');
    pop.className = 'pwa-inst-pop';
    pop.id = 'pwaInstPop';
    pop.innerHTML = html;
    document.body.appendChild(pop);
    if (btn) {
      var r = btn.getBoundingClientRect();
      pop.style.top = (r.bottom + 8) + 'px';
      pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pop.offsetWidth - 8)) + 'px';
    } else {
      pop.style.left = '50%';
      pop.style.transform = 'translateX(-50%)';
      pop.style.bottom = 'calc(18px + env(safe-area-inset-bottom))';
    }
    popTimer = setTimeout(closePop, 8000);
  }
  document.addEventListener('click', function (ev) {
    if (pop && !pop.contains(ev.target)) closePop();
  });
  function wire() {
    document.querySelectorAll('[data-pwa-install]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var kind = btn.getAttribute('data-pwa-install');
        if (kind === 'android' && deferred) {
          deferred.prompt();
          deferred.userChoice.then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
              btn.textContent = '已添加到主屏幕';
              btn.disabled = true;
            }
            deferred = null;
          }).catch(function () {});
          return;
        }
        if (kind === 'ios') {
          showPop(btn, '在 Safari 打开本站后，点底部分享按钮 →「添加到主屏幕」→「添加」，桌面上就会出现 Yaka 图标。');
        } else {
          showPop(btn, '在安卓 Chrome 打开本站后，浏览器菜单（⋮）里选择「安装应用」或「添加到主屏幕」即可。');
        }
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
  /* 应用内（Capacitor WebView）点 apk 直链不会触发下载：改写为 intent 跳转，
     经系统浏览器打开同源链接后开始下载；普通浏览器保持直链。 */
  var APK_INTENT = 'intent://879745uhjun.github.io/ru-zh-cards/download/RuZhCards-Android.apk#Intent;scheme=https;action=android.intent.action.VIEW;end';
  function upgradeApkLinks() {
    var native = false;
    try { native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (e) {}
    if (!native) return;
    ['apkDownloadBtn', 'apkBrowserBtn'].forEach(function (id) {
      var a = document.getElementById(id);
      if (a) { a.href = APK_INTENT; a.removeAttribute('target'); }
    });
    var b = document.getElementById('apkBrowserBtn');
    if (b) b.textContent = '在浏览器中下载 APK';
  }
  upgradeApkLinks();
  document.addEventListener('DOMContentLoaded', upgradeApkLinks);
})();
