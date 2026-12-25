/* 首页、课文、学习计划共用的顶栏：左边返回，中间标题，右边至多一个按钮。
   标题或按钮可以带一个面板（手机从底部升起，电脑是浮层），面板里放这一页的其他选项。 */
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
  window.pageBar = function (options) {
    var header = document.querySelector('.unit-header');
    var bar = document.createElement('div');
    bar.className = 'study-bar';
    var left = options.back
      ? '<a class="bar-back" href="' + options.back + '" aria-label="返回"><span data-icon="arrow-left" aria-hidden="true"></span></a>'
      : '<span class="bar-mark"><span class="unit-mark" aria-hidden="true"></span></span>';
    bar.innerHTML = left + (options.titleSheet
      ? '<button type="button" class="bar-title" aria-expanded="false"><span></span><span data-icon="chevron-down" aria-hidden="true"></span></button>'
      : '<h1 class="bar-title"><span></span></h1>') +
      (options.action ? '<button type="button" class="bar-action" id="' + options.action.id + '" aria-label="' + options.action.label + '"><span data-icon="' + options.action.icon + '" aria-hidden="true"></span></button>' : '<span></span>');
    header.replaceChildren(bar);
    var title = bar.querySelector('.bar-title'), action = bar.querySelector('.bar-action');
    var backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop'; backdrop.hidden = true;
    document.body.append(backdrop);
    var open = null, opener = null;
    function show(sheet, from) {
      if (open) { open.hidden = true; opener.setAttribute('aria-expanded', 'false'); if (!sheet) opener.focus({ preventScroll: true }); }
      open = sheet; opener = from;
      backdrop.hidden = !sheet;
      if (sheet) { sheet.hidden = false; from.setAttribute('aria-expanded', 'true'); }
    }
    function bind(button, sheet, place) {
      sheet.classList.add('study-sheet', place); sheet.hidden = true;
      document.body.append(sheet);
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', function () { show(open === sheet ? null : sheet, button); });
    }
    if (options.titleSheet) bind(title, options.titleSheet, 'from-title');
    if (options.action && options.action.sheet) bind(action, options.action.sheet, 'from-action');
    else if (options.action) action.addEventListener('click', options.action.run);
    backdrop.addEventListener('click', function () { show(null); });
    document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && open) show(null); });
    return {
      element: bar,
      title: function (text) { title.firstElementChild.textContent = text; },
      close: function () { if (open) show(null); }
    };
  };
})();
