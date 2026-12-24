(function () {
  'use strict';
  var card = document.getElementById('cardBody');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var animation;

  var toggle = document.getElementById('filterToggle');
  var filters = document.getElementById('studyFilters');
  var scope = document.getElementById('scopeSel');
  var shuffle = document.getElementById('shuffleChk');
  var random = document.getElementById('randomBtn');
  var study = document.getElementById('studyToggle');

  /* 四个学习页共用一条工具栏：设置、方向、搜索、全书。方向一律是三段切换，顺序相同。 */
  var tools = document.querySelector('.study-tools');
  var direction = document.getElementById('dirSel');
  var modes = document.getElementById('focusModes');
  if (direction) {
    var names = { both: '对照', ru2zh: '俄 → 汉', zh2ru: '汉 → 俄' };
    modes = document.createElement('div');
    modes.className = 'focus-modes';
    modes.setAttribute('role', 'tablist');
    modes.setAttribute('aria-label', direction.title || '显示方式');
    Object.keys(names).forEach(function (value) {
      var tab = document.createElement('button');
      tab.type = 'button'; tab.dataset.value = value; tab.textContent = names[value];
      tab.setAttribute('role', 'tab');
      tab.addEventListener('click', function () {
        if (direction.value === value) return;
        direction.value = value;
        direction.dispatchEvent(new Event('change', { bubbles: true }));
        syncModes();
      });
      modes.appendChild(tab);
    });
    direction.hidden = true;
    new MutationObserver(syncModes).observe(card, { childList: true });
    syncModes();
  }
  function syncModes() {
    Array.from(modes.children).forEach(function (tab) {
      tab.setAttribute('aria-selected', String(tab.dataset.value === direction.value));
    });
  }
  modes.classList.add('segmented');

  /* 词组页的方向切换和卡片操作平时在工具栏里；专注模式没有工具栏，回到卡片顶部 */
  var cardTop = document.querySelector('.card-top');
  var cardActions = document.querySelector('.card-top-right');
  function placeControls() {
    var focused = document.body.classList.contains('mode-focus');
    if (cardTop && focused) { if (modes.parentNode !== cardTop) cardTop.append(modes, cardActions); return; }
    if (modes.parentNode !== tools) toggle.after(modes);
    if (cardActions && cardActions.parentNode !== filters) filters.append(cardActions);
  }
  placeControls();
  new MutationObserver(placeControls).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function updateFilterLabel() {
    var active = [];
    if (scope.value && scope.value !== 'lesson') active.push(scope.selectedOptions[0].textContent);
    if (shuffle ? shuffle.checked : random.getAttribute('aria-pressed') === 'true') active.push('随机');
    if (study && study.getAttribute('aria-pressed') === 'true') active.push('学习模式');
    toggle.firstElementChild.textContent = active.length ? active.join(' · ') : '学习设置';
    toggle.classList.toggle('filtered', active.length > 0);
  }
  function setFilters(open) {
    filters.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', function () { setFilters(filters.hidden); });
  filters.addEventListener('change', updateFilterLabel);
  filters.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    setFilters(false);
    toggle.focus();
  });
  new MutationObserver(updateFilterLabel).observe(card, { childList: true });
  updateFilterLabel();

  // A single reference pane keeps answers in the lesson list out of sight during recall.
  var detail = document.querySelector('.w-detail');
  var panels = Array.from(detail.querySelectorAll('[data-reference]'));
  var choices = document.createElement('div');
  choices.className = 'reference-picker';
  choices.setAttribute('role', 'group');
  choices.setAttribute('aria-label', '学习参考');
  detail.prepend(choices);
  function showPanel(selected) {
    panels.forEach(function (panel, index) {
      panel.hidden = panel !== selected;
      choices.children[index].setAttribute('aria-pressed', String(!panel.hidden));
    });
    var list = selected.querySelector('#wordList, #cardList, #phraseList');
    if (list) alignCurrent(list);
  }
  panels.forEach(function (panel, index) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = panel.dataset.reference;
    if (!panel.id) panel.id = 'reference-' + index;
    button.setAttribute('aria-controls', panel.id);
    button.addEventListener('click', function () { showPanel(panel); });
    var count = panel.querySelector('#listCount, #phraseListCount');
    if (count) button.appendChild(count);
    choices.appendChild(button);
  });
  showPanel(panels[0]);

  // Scroll the inner list only. On mobile the lesson strip runs horizontally.
  function alignCurrent(list) {
    var row = list.querySelector('.active');
    if (!row) return;
    var box = list.getBoundingClientRect();
    var item = row.getBoundingClientRect();
    if (item.left < box.left) list.scrollLeft += item.left - box.left;
    else if (item.right > box.right) list.scrollLeft += item.right - box.right;
    if (item.top < box.top) list.scrollTop += item.top - box.top;
    else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
  }
  document.querySelectorAll('#lessonList, #railList, #wordList, #cardList, #phraseList').forEach(function (list) {
    var current;
    function sync() {
      list.querySelectorAll('.w-lt, .rail-name').forEach(function (name) { name.title = name.textContent; });
      var row = list.querySelector('.active');
      var id = row && JSON.stringify(row.dataset);
      if (id === current) return;
      current = id;
      requestAnimationFrame(function () { alignCurrent(list); });
    }
    new MutationObserver(sync).observe(list, { childList: true });
    sync();
  });

  document.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    var list = button.closest('#lessonList, #railList, #wordList, #cardList, #phraseList, #gradeRow');
    var step = button.matches('#nextBtn, #prevBtn, [data-grade], [data-g]');
    if (!list && !step) return;
    var previous = card.firstElementChild;
    requestAnimationFrame(function () {
      if (list && !button.isConnected && document.activeElement === document.body) {
        var replacement = list.querySelector(button.dataset.grade ? '[data-grade="' + button.dataset.grade + '"]' : '.active');
        if (replacement) replacement.focus({ preventScroll: true });
      }
      if (!step || previous === card.firstElementChild) return;
      card.scrollTop = 0;
      if (animation) animation.cancel();
      if (reduced.matches || !card.animate) return;
      var offset = button.id === 'prevBtn' ? -8 : 8;
      animation = card.animate([
        { opacity: 0.65, transform: 'translateX(' + offset + 'px)' },
        { opacity: 1, transform: 'translateX(0)' }
      ], { duration: 155, easing: 'cubic-bezier(.2,.7,.3,1)' });
    });
  }, true);
})();
