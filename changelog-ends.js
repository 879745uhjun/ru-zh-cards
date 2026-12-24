/* 更新日志开头一行：你用的是哪一端、什么版本、有没有落后。
   数据来自 data/versions.js + data/deploy.js。 */
(function () {
  'use strict';

  var V = window.RU_ZH_VERSIONS || {};
  var D = window.RU_ZH_DEPLOY || {};
  var main = document.querySelector('.log-main');
  if (!V.current || !main) return;

  /* app-ui 类现在每页都有，不能用来判断；网页版在 github.io，应用里是自己的地址 */
  var isApp = !/(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname);
  var app = D.app || V.current;
  var web = D.web || V.current;

  function newer(a, b) {
    var x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  }
  function state(version) {
    var behind = (V.versions || []).filter(function (item) { return newer(item.version, version); }).length;
    return 'v' + version + (behind ? '，落后 ' + behind + ' 版' : '，已是最新');
  }

  var line = document.createElement('p');
  line.className = 'log-ends';
  line.textContent = isApp
    ? '应用端 ' + state(app) + '；浏览器端 v' + web
    : '浏览器端 ' + state(web) + '；应用端 v' + app;
  main.prepend(line);
})();
