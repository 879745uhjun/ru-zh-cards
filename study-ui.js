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

  /* 屏幕上只留词、答案和一个按钮。其余控件收进「⋯」，选课收进标题；这里只搬位置，不改它们的行为。 */
  var header = document.querySelector('.unit-header'), controls = header.querySelector('.unit-controls');
  var lessons = document.querySelector('.w-layout > aside.w-panel');
  var nav = controls.querySelector('.module-switch');
  var cardTop = document.querySelector('.card-top'), cardActions = document.querySelector('.card-top-right');
  var narrow = window.matchMedia('(max-width: 760px)');

  var sheet = document.createElement('div');
  sheet.className = 'study-sheet'; sheet.id = 'studySheet'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', '学习设置');
  sheet.append(tools, filters);
  var backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop'; backdrop.hidden = true;
  document.body.append(backdrop, sheet);
  filters.hidden = false;

  var bar = document.createElement('div');
  bar.className = 'study-bar';
  bar.innerHTML = '<a class="bar-back" aria-label="返回"><span data-icon="arrow-left" aria-hidden="true"></span></a>' +
    '<button type="button" class="bar-title" aria-expanded="false"><span></span><span data-icon="chevron-down" aria-hidden="true"></span></button>';
  header.append(bar);
  var title = bar.querySelector('.bar-title');
  var query = new URLSearchParams(location.search), deckId = query.get('deck') || '';
  bar.querySelector('.bar-back').href = 'modules.html?book=' + (/^b\d-/.test(deckId) ? deckId.slice(0, 2) : query.get('book') || 'b3');
  toggle.setAttribute('aria-controls', 'studySheet');
  toggle.setAttribute('aria-label', '学习设置');

  var open = null;
  function show(panel) {
    var opener = open === lessons ? title : toggle, had = open;
    open = panel;
    sheet.hidden = panel !== sheet;
    backdrop.hidden = !panel;
    lessons.classList.toggle('is-open', panel === lessons);
    toggle.setAttribute('aria-expanded', String(panel === sheet));
    title.setAttribute('aria-expanded', String(panel === lessons));
    if (panel === lessons) { var row = lessons.querySelector('.active'); if (row) row.scrollIntoView({ block: 'center' }); }
    if (!panel && had && had.contains(document.activeElement)) opener.focus({ preventScroll: true });
  }
  toggle.addEventListener('click', function () { show(open === sheet ? null : sheet); });
  title.addEventListener('click', function () { show(open === lessons ? null : lessons); });
  backdrop.addEventListener('click', function () { show(null); });
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && open) show(null); });
  lessons.addEventListener('click', function (event) { if (open === lessons && event.target.closest('.w-lesson, .rail-item')) show(null); });
  /* 会离开设置去做别的事的按钮，点完就收起 */
  sheet.addEventListener('click', function (event) {
    if (event.target.closest('#focusToggle, #importBtn, #keysHelpBtn, #editCardBtn, #gapBtn, .global-result')) show(null);
  });

  function placeControls() {
    var focused = document.body.classList.contains('mode-focus');
    var focus = document.getElementById('focusToggle'), extras = ['focusToggle', 'importBtn', 'keysHelpBtn'].map(function (id) { return document.getElementById(id); });
    var results = document.getElementById('globalSearchResults');
    if (focused) {
      if (focus.parentNode !== controls) controls.prepend(focus);
      if (modes.parentNode !== cardTop) cardTop.append(modes, cardActions);
      return;
    }
    if (modes.parentNode !== tools) tools.prepend(modes);
    if (cardActions && cardActions.parentNode !== filters) filters.append(cardActions);
    extras.forEach(function (button) { if (button && button.parentNode !== filters) filters.append(button); });
    if (results && results.parentNode !== sheet) tools.after(results);
    if (narrow.matches) { if (nav.parentNode !== sheet) sheet.prepend(nav); if (toggle.parentNode !== bar) bar.append(toggle); }
    else { if (nav.parentNode !== controls) controls.append(nav); if (toggle.parentNode !== controls) controls.append(toggle); if (open === lessons) show(null); }
  }
  placeControls();
  narrow.addEventListener('change', placeControls);
  window.addEventListener('load', placeControls);
  new MutationObserver(placeControls).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* 首页的「继续学习」回到这里 */
  function remember(name, deck) {
    var kind = document.body.dataset.page, book = kind === 'index' ? (/^b\d-/.test(deck) ? deck.slice(0, 2) : 'b3') : query.get('book') || 'b3';
    if (kind === 'index' && !deck) return;
    try {
      localStorage.setItem('ru-zh-cards-last-v1', JSON.stringify({
        href: kind === 'index' ? 'index.html?deck=' + encodeURIComponent(deck) : kind + '.html?book=' + book,
        name: name, book: book, kind: kind
      }));
    } catch (e) {}
  }
  function updateTitle() {
    var row = lessons.querySelector('.active');
    var name = row ? row.querySelector('.w-lt, .rail-name').textContent.trim() : document.getElementById('deckTag').textContent.trim();
    var more = row && name.indexOf('·') < 0 && row.querySelector('.w-lm');
    var topic = more ? more.textContent.split('·')[0].trim() : '';
    var full = name + (topic && !/^\d/.test(topic) && topic.replace(/\s/g, '') !== name.replace(/\s/g, '') ? ' · ' + topic : '');
    title.firstElementChild.textContent = full;
    if (row) remember(full, row.dataset.deck);
  }
  /* 先想，再看答案，再评分：答案没出来时不摆评分，出来后不摆「显示答案」 */
  function updateAnswer() {
    var reveal = document.getElementById('revealBtn');
    var covered = !!card.querySelector('.w-meaning.hidden, .hide-slot');
    var waiting = !reveal.hidden && !reveal.disabled && /显示/.test(reveal.textContent) && (covered || !card.querySelector('.w-meaning'));
    document.body.classList.toggle('answer-hidden', waiting);
  }

  function updateFilterLabel() {
    var active = [];
    if (scope.value && scope.value !== 'lesson') active.push(scope.selectedOptions[0].textContent);
    if (shuffle ? shuffle.checked : random.getAttribute('aria-pressed') === 'true') active.push('随机');
    if (study && study.getAttribute('aria-pressed') === 'true') active.push('学习模式');
    var gap = document.getElementById('gapBtn');
    if (gap && gap.getAttribute('aria-pressed') === 'true') active.push('挖空');
    toggle.firstElementChild.textContent = active.join(' · ');
    toggle.classList.toggle('filtered', active.length > 0);
  }
  filters.addEventListener('change', updateFilterLabel);
  function refresh() { updateFilterLabel(); updateTitle(); updateAnswer(); }
  new MutationObserver(refresh).observe(card, { childList: true, subtree: true });
  new MutationObserver(refresh).observe(document.getElementById('revealBtn'), { childList: true, attributes: true });
  new MutationObserver(updateTitle).observe(lessons, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  refresh();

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
