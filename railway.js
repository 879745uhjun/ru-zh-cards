/* 品牌页页脚列车：自动逐站行驶，也可以点着开。画面由 scenes/ 的着色器渲染，动效用浏览器原生能力，离线可用。 */
(function () {
  'use strict';
  var STATION_KEY = 'ru-zh-cards-station-v1';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  /* 重音元音标红；ё 自带重音 */
  function stressed(text) {
    return text.replace(/(.)\u0301/g, '<em>$1\u0301</em>');
  }

  /* ---------- 沿线六站：画面由 scenes/ 里的着色器逐像素算出，里程为距莫斯科的公里数 ---------- */
  var STATIONS = [
    { ru: 'Москва́', zh: '莫斯科 · 深夜', km: 0, snow: 70, light: .86, steam: '205,190,182' },
    { ru: 'Екатеринбу́рг', zh: '叶卡捷琳堡 · 乌拉尔的清晨', km: 1814, snow: 16, light: 1.05, steam: '255,226,212' },
    { ru: 'Новосиби́рск', zh: '新西伯利亚 · 风雪', km: 3336, snow: 150, light: 1.12, steam: '222,230,238' },
    { ru: 'Ирку́тск', zh: '伊尔库茨克 · 泰加林落日', km: 5185, snow: 0, light: .92, steam: '255,196,140' },
    { ru: 'Слюдя́нка', zh: '斯柳笺卡 · 贝加尔湖畔', km: 5311, snow: 12, light: .92, steam: '214,200,232' },
    { ru: 'Владивосто́к', zh: '符拉迪沃斯托克 · 海雾', km: 9288, snow: 0, light: 1.08, steam: '250,238,222' }
  ];
  function plain(text) { return text.replace(/\u0301/g, ''); }
  function plate(i) { return 'icons/scenes/line-' + i + '.webp'; }

  function buildFooter(foot) {
    var index = Number(read(STATION_KEY)) || 0;
    if (!STATIONS[index]) index = 0;
    var root = document.createElement('footer');
    root.className = 'rail-footer';
    root.innerHTML =
      '<div class="rail-view">' +
      '<div class="rail-plate"></div><div class="rail-plate next"></div><div class="rail-smear"></div>' +
      '<div class="rail-bed"><div class="rail-track"></div><div class="rail-track-smear"></div></div>' +
      '<button class="rail-train" type="button"><img alt="" src="icons/scenes/train.webp"><img class="rolling" alt="" src="icons/scenes/train-run.webp"><span class="rail-lamp" aria-hidden="true"></span></button>' +
      '<canvas class="rail-air" aria-hidden="true"></canvas>' +
      '<div class="rail-sign"></div></div>' +
      '<div class="rail-earth"><div class="rail-route"><button class="rail-next" type="button"><span></span><span data-icon="arrow-right" aria-hidden="true"></span></button>' +
      '<ol aria-hidden="true">' + STATIONS.map(function () { return '<li></li>'; }).join('') + '</ol><button class="rail-still" type="button" aria-pressed="false" aria-label="暂停动画"></button><span class="rail-status" role="status"></span></div></div>';
    foot.replaceWith(root);
    root.querySelector('.rail-earth').append(foot);

    var q = function (selector) { return root.querySelector(selector); };
    var now = q('.rail-plate'), later = q('.rail-plate.next'), smear = q('.rail-smear');
    var track = q('.rail-track'), trackSmear = q('.rail-track-smear'), rolling = q('.rolling');
    var train = q('.rail-train'), next = q('.rail-next'), sign = q('.rail-sign');
    var running = false, speed = 0;

    function describe() {
      var station = STATIONS[index], upcoming = STATIONS[(index + 1) % STATIONS.length];
      sign.innerHTML = '<b lang="ru">' + stressed(station.ru) + '</b><span>' + station.zh + '</span><i>' + station.km + ' км</i>';
      next.firstChild.innerHTML = '开往 <b lang="ru">' + stressed(upcoming.ru) + '</b>';
      next.setAttribute('aria-label', '开往下一站 ' + plain(upcoming.ru) + ' ' + upcoming.zh);
      train.setAttribute('aria-label', '发车，开往' + upcoming.zh);
      root.style.setProperty('--light', station.light);
      root.querySelectorAll('.rail-route li').forEach(function (dot, i) {
        dot.className = i < index ? 'passed' : i === index ? 'here' : '';
      });
    }
    function picture(element, i) { element.style.backgroundImage = 'url(' + plate(i) + ')'; }
    picture(now, index);
    describe();

    /* 发车：远景横向拉成动态模糊，换景后再收回来。只动 transform 和 opacity。 */
    function depart(byHand) {
      if (running) return;
      clearTimeout(timer);
      var from = index;
      index = (index + 1) % STATIONS.length;
      write(STATION_KEY, String(index));
      function arrive() {
        picture(now, index);
        describe();
        /* 自动行驶时不打扰读屏 */
        if (byHand) q('.rail-status').textContent = '到站：' + plain(STATIONS[index].ru) + ' ' + STATIONS[index].zh;
      }
      if (reduced.matches || !root.animate) { arrive(); return; }
      running = true;
      root.classList.add('running');
      picture(later, index);
      smear.style.backgroundImage = 'url(' + plate(index) + '), url(' + plate(from) + ')';
      var T = 6200, period = track.offsetHeight * 8, travel = 'cubic-bezier(.55,0,.3,1)';
      function play(element, frames, easing) { return element.animate(frames, { duration: T, easing: easing || 'linear', fill: 'both' }); }
      var moves = [
        play(now, [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-3%)', opacity: 1, offset: .36 }, { transform: 'translateX(-5%)', opacity: 1 }]),
        play(smear, [{ opacity: 0, transform: 'translateX(0)' }, { opacity: 0, offset: .16 }, { opacity: 1, offset: .38 }, { opacity: 1, offset: .56 }, { opacity: 0, offset: .8 }, { opacity: 0, transform: 'translateX(-60%)' }]),
        play(later, [{ transform: 'translateX(5%)', opacity: 0 }, { opacity: 0, offset: .46 }, { opacity: 1, offset: .5 }, { transform: 'translateX(0)', opacity: 1 }], 'cubic-bezier(.2,.6,.3,1)'),
        play(track, [{ transform: 'translateX(0)' }, { transform: 'translateX(' + -period * 24 + 'px)' }], travel),
        play(trackSmear, [{ opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: .9, offset: .3 }, { opacity: .9, offset: .66 }, { opacity: 0, offset: .88 }, { opacity: 0 }]),
        play(rolling, [{ opacity: 0 }, { opacity: 0, offset: .05 }, { opacity: 1, offset: .16 }, { opacity: 1, offset: .86 }, { opacity: 0 }]),
        play(sign, [{ opacity: 1 }, { opacity: 0, offset: .1 }, { opacity: 0 }])
      ];
      setTimeout(function () { root.style.setProperty('--light', STATIONS[index].light); }, T * .45);
      Promise.all(moves.map(function (move) { return move.finished; })).then(function () {
        arrive();
        moves.forEach(function (move) { move.cancel(); });
        sign.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.23,1,.32,1)' });
        root.classList.remove('running');
        running = false;
        plan(DWELL);
      }, function () { root.classList.remove('running'); running = false; });
    }
    train.addEventListener('click', function () { depart(true); });
    next.addEventListener('click', function () { depart(true); });

    /* 自己开：看得见就停一会儿再走；切到后台、滑走或按暂停就等着 */
    var DWELL = 4500, timer = 0, watched = false, still = false, stop = q('.rail-still');
    function plan(delay) {
      clearTimeout(timer);
      if (watched && !still && !running && !document.hidden && !reduced.matches) timer = setTimeout(function () { depart(false); }, delay);
    }
    stop.hidden = reduced.matches;
    stop.addEventListener('click', function () {
      still = !still;
      document.documentElement.classList.toggle('still', still);
      stop.setAttribute('aria-pressed', still);
      stop.setAttribute('aria-label', still ? '继续播放动画' : '暂停动画');
      document.dispatchEvent(new Event('motionchange'));
      plan(600);
    });
    document.addEventListener('visibilitychange', function () { plan(1500); });

    /* 蒸汽与落雪：离开视野就停 */
    var canvas = q('.rail-air'), ink = canvas.getContext('2d');
    var puffs = [], flakes = [], sprites = {}, frame = 0, last = 0, born = 0;
    function sprite(rgb) {
      if (sprites[rgb]) return sprites[rgb];
      var c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = c.height = 160;
      for (var i = 0; i < 70; i++) {
        var a = Math.random() * 6.283, d = Math.pow(Math.random(), .7) * 46, x = 80 + Math.cos(a) * d, y = 80 + Math.sin(a) * d, r = 12 + Math.random() * 24;
        var shade = g.createRadialGradient(x, y - 4, 0, x, y, r);
        shade.addColorStop(0, 'rgba(' + rgb + ',.13)'); shade.addColorStop(1, 'rgba(' + rgb + ',0)');
        g.fillStyle = shade; g.fillRect(0, 0, 160, 160);
      }
      return (sprites[rgb] = c);
    }
    function draw(time) {
      frame = requestAnimationFrame(draw);
      var dt = Math.min(.05, (time - last) / 1000 || .016); last = time;
      var w = canvas.width, h = canvas.height, station = STATIONS[index];
      speed += ((running ? 1 : 0) - speed) * dt * 1.1;
      ink.clearRect(0, 0, w, h);
      var box = train.getBoundingClientRect(), view = canvas.getBoundingClientRect();
      var x = box.left - view.left + box.width * .957, y = box.top - view.top + box.height * .13, unit = box.width / 46;
      born += dt * (4 + speed * 16);
      while (born > 1) { born--; puffs.push({ x: x, y: y, vx: 4 + Math.random() * 6, vy: -(1.9 + Math.random()) * unit, r: .55 * unit, age: 0, life: 3.2 + Math.random() * 1.6, turn: Math.random() * 6, spin: Math.random() - .5 }); }
      puffs = puffs.filter(function (p) {
        p.age += dt; if (p.age > p.life) return false;
        p.x += (p.vx - speed * unit * 11) * dt; p.y += p.vy * dt; p.vy *= 1 - dt * .55; p.r += unit * .85 * dt; p.turn += p.spin * dt;
        var k = p.age / p.life;
        ink.save(); ink.globalAlpha = Math.min(1, k * 9) * Math.pow(1 - k, 1.6) * .95; ink.translate(p.x, p.y); ink.rotate(p.turn); ink.drawImage(sprite(station.steam), -p.r * 2, -p.r * 2, p.r * 4, p.r * 4); ink.restore();
        return true;
      });
      var want = Math.round(station.snow * w / 1440) ;
      while (flakes.length < want) flakes.push({ x: Math.random() * w, y: Math.random() * h, z: Math.pow(Math.random(), 2.2), s: Math.random() * 6 });
      flakes.length = Math.min(flakes.length, want);
      ink.lineCap = 'round';
      flakes.forEach(function (f) {
        var near = .35 + f.z * 1.9, drift = -(14 * near + speed * 900 * near);
        f.x += drift * dt + Math.sin(time / 900 + f.s) * .2; f.y += (24 + 46 * f.z) * dt;
        if (f.y > h) { f.y = -4; f.x = Math.random() * w; } if (f.x < -30) f.x += w + 60;
        ink.strokeStyle = 'rgba(240,244,250,' + (.62 - f.z * .34) + ')'; ink.lineWidth = .8 + near * 1.5;
        ink.beginPath(); ink.moveTo(f.x, f.y); ink.lineTo(f.x - drift * .012 * speed + .1, f.y); ink.stroke();
      });
    }
    function fit() { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; }
    if ('IntersectionObserver' in window && !reduced.matches) {
      addEventListener('resize', fit);
      new IntersectionObserver(function (entries) {
        var seen = entries[entries.length - 1].isIntersecting;
        cancelAnimationFrame(frame);
        if (!seen) return;
        fit(); last = 0; frame = requestAnimationFrame(draw);
        new Image().src = plate((index + 1) % STATIONS.length);
      }).observe(root);
      new IntersectionObserver(function (entries) {
        watched = entries[entries.length - 1].isIntersecting;
        plan(1600);
      }, { threshold: .4 }).observe(q('.rail-view'));
    }
  }

  document.querySelectorAll('.pagefoot').forEach(buildFooter);
})();
