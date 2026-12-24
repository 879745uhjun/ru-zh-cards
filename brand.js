/* 品牌页开场：放一段预先渲染好的短片，停在桌前后接无缝循环，再浮现文字。
   画面全是视频硬解，这里只管什么时候放、什么时候停。放不了就直接停在桌前。 */
(function () {
  'use strict';
  var root = document.documentElement, journey = document.querySelector('.journey');
  var film = document.querySelector('.film'), view = document.querySelector('.view');
  var tall = matchMedia('(orientation: portrait)'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var done = !root.classList.contains('filming'), quiet = done, near = true, slow = 0, held = false;
  function url(name) { return 'icons/film/' + name + (tall.matches ? '-tall' : '-wide') + '.mp4'; }

  /* 桌前的循环：看得见才放 */
  function rest() {
    if (quiet) return;
    if (near && !document.hidden && !held) { var p = view.play(); if (p) p.catch(function () {}); }
    else view.pause();
  }
  function button() {
    var pause = document.createElement('button');
    pause.type = 'button'; pause.className = 'pause'; pause.setAttribute('aria-label', '暂停画面'); pause.setAttribute('aria-pressed', 'false');
    pause.addEventListener('click', function () {
      held = !held;
      pause.setAttribute('aria-pressed', held); pause.setAttribute('aria-label', held ? '继续播放画面' : '暂停画面');
      rest();
    });
    view.addEventListener('error', function () { pause.remove(); });
    document.querySelector('.opening').append(pause);
  }
  function arrive() {
    if (done) return;
    done = true; clearTimeout(slow);
    root.classList.remove('filming');
    ['wheel', 'touchmove', 'keydown', 'click'].forEach(function (type) { removeEventListener(type, arrive); });
    if (!view.src) view.src = url('loop');
    view.addEventListener('playing', function () {
      view.classList.add('on');
      /* 循环真正出画面后再撤短片，中间不露底 */
      requestAnimationFrame(function () { requestAnimationFrame(function () { film.classList.remove('on'); setTimeout(function () { film.removeAttribute('src'); film.load(); }, 900); }); });
    }, { once: true });
    if (!quiet) button();
    rest();
  }
  /* 网络太慢就不让人干等 */
  function patience(ms) { clearTimeout(slow); slow = setTimeout(arrive, ms); }

  if (!done) {
    film.src = url('intro'); film.preload = 'auto';
    film.addEventListener('playing', function () { clearTimeout(slow); film.classList.add('on'); });
    film.addEventListener('waiting', function () { patience(2500); });
    film.addEventListener('canplaythrough', function () { if (!view.src) { view.src = url('loop'); view.preload = 'auto'; } }, { once: true });
    film.addEventListener('ended', arrive); film.addEventListener('error', function () { if (!done) { quiet = true; arrive(); } });
    /* 滑动、点按、按键都直接到桌前 */
    ['wheel', 'touchmove', 'keydown', 'click'].forEach(function (type) { addEventListener(type, arrive, { passive: true }); });
    if (scrollY > 40) arrive();
    else { patience(6000); var started = film.play(); if (started) started.catch(function () { if (!done) { quiet = true; arrive(); } }); }
  }
  document.addEventListener('visibilitychange', function () { if (!done) { if (document.hidden) film.pause(); else film.play().catch(arrive); } else rest(); });

  if (!('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (entries) { near = entries[entries.length - 1].isIntersecting; if (done) rest(); }).observe(journey);
  if (still) return;
  root.classList.add('live');
  var chapters = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { if (entry.isIntersecting) { entry.target.parentNode.classList.add('seen'); chapters.unobserve(entry.target); } });
    journey.classList.add('inside');
  }, { rootMargin: '0px 0px -45% 0px' });
  document.querySelectorAll('.chapter > div').forEach(function (chapter) { chapters.observe(chapter); });
})();
