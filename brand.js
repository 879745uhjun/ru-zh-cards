/* 品牌页开场：窗外的雪和灯、杯口的热气。离开视野、切到后台或按下暂停就停；系统要求减少动态时不播。 */
(function () {
  'use strict';
  var opening = document.querySelector('.opening'), root = document.documentElement;
  if (!opening || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var weather = document.querySelector('.weather'), steam = document.querySelector('.steam');
  var air = weather.getContext('2d'), mist = steam.getContext('2d');
  var flakes = [], passing = [], puffs = [], frame = 0, last = 0, wait = 1.2, born = 0, seen = false;
  var soft = document.createElement('canvas'); soft.width = soft.height = 96;
  (function () {
    var g = soft.getContext('2d');
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * 6.283, d = Math.random() * 24, x = 48 + Math.cos(a) * d, y = 48 + Math.sin(a) * d, r = 10 + Math.random() * 14;
      var s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(236,232,226,.10)'); s.addColorStop(1, 'rgba(236,232,226,0)');
      g.fillStyle = s; g.fillRect(0, 0, 96, 96);
    }
  })();
  function fit() {
    [weather, steam].forEach(function (c) { c.width = c.offsetWidth; c.height = c.offsetHeight; });
  }
  function draw(time) {
    frame = requestAnimationFrame(draw);
    var dt = Math.min(.05, (time - last) / 1000 || .016); last = time;
    var w = weather.width, h = weather.height;
    air.clearRect(0, 0, w, h);
    /* 近处掠过的电线杆与路灯：离得近，所以快而虚 */
    wait -= dt;
    if (wait < 0) { var lamp = Math.random() < .45; passing.push({ x: w * 1.1, lamp: lamp, y: h * (.2 + Math.random() * .2) }); wait = 1.6 + Math.random() * 3.2; }
    passing = passing.filter(function (p) {
      p.x -= w * 1.25 * dt;
      var half = w * (p.lamp ? .11 : .035), g;
      if (p.lamp) { g = air.createRadialGradient(p.x, p.y, 0, p.x, p.y, half); g.addColorStop(0, 'rgba(255,206,140,.85)'); g.addColorStop(.16, 'rgba(255,176,92,.42)'); g.addColorStop(1, 'rgba(255,160,70,0)'); }
      else { g = air.createLinearGradient(p.x - half, 0, p.x + half, 0); g.addColorStop(0, 'rgba(16,20,32,0)'); g.addColorStop(.5, 'rgba(16,20,32,.72)'); g.addColorStop(1, 'rgba(16,20,32,0)'); }
      air.fillStyle = g; air.fillRect(p.x - half, 0, half * 2, h);
      return p.x > -half;
    });
    while (flakes.length < 70) flakes.push({ x: Math.random() * w, y: Math.random() * h, z: Math.pow(Math.random(), 2) });
    air.lineCap = 'round';
    flakes.forEach(function (f) {
      var v = w * (.22 + f.z * .85);
      f.x -= v * dt; f.y += h * (.07 + f.z * .1) * dt;
      if (f.x < -40 || f.y > h) { f.x = w + Math.random() * 60; f.y = Math.random() * h; }
      air.strokeStyle = 'rgba(232,238,250,' + (.5 - f.z * .22) + ')'; air.lineWidth = 1 + f.z * 2.6;
      air.beginPath(); air.moveTo(f.x, f.y); air.lineTo(f.x + v * .026, f.y - h * .003); air.stroke();
    });
    /* 热气：从杯口升起，越高越散 */
    var sw = steam.width, sh = steam.height;
    mist.clearRect(0, 0, sw, sh);
    born += dt * 7;
    while (born > 1) { born--; puffs.push({ x: sw * (.44 + Math.random() * .14), age: 0, life: 3.4 + Math.random() * 1.8, phase: Math.random() * 6.283, turn: Math.random() * 6.283 }); }
    puffs = puffs.filter(function (p) {
      p.age += dt; var k = p.age / p.life; if (k > 1) return false;
      var size = sw * (.16 + k * .55), y = sh * (.97 - k * .9), x = p.x + Math.sin(time / 1300 + p.phase + k * 3) * sw * .13 * k;
      mist.save(); mist.globalAlpha = Math.min(1, k * 5) * Math.pow(1 - k, 1.4); mist.translate(x, y); mist.rotate(p.turn + k); mist.drawImage(soft, -size / 2, -size / 2, size, size); mist.restore();
      return true;
    });
  }
  function update() {
    cancelAnimationFrame(frame);
    opening.classList.toggle('offscreen', !seen);
    if (!seen || document.hidden || root.classList.contains('still')) return;
    fit(); last = 0; frame = requestAnimationFrame(draw);
  }
  new IntersectionObserver(function (entries) { seen = entries[entries.length - 1].isIntersecting; update(); }).observe(opening);
  addEventListener('resize', fit);
  document.addEventListener('visibilitychange', update);
  document.addEventListener('motionchange', update);
})();
