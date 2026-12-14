/* =========================================================================
   Fosse à passions — 31 balles qui tombent dans le panier quand on arrive,
   qu'on peut attraper, lancer ou secouer. Physique maison (cercles), mise en
   veille dès que tout est immobile. En mode calme : simple liste de pastilles.
   ========================================================================= */
(function () {
  'use strict';
  var pit = document.querySelector('[data-pit]');
  if (!pit || document.documentElement.classList.contains('calm')) return;
  var els = Array.prototype.slice.call(pit.querySelectorAll('.pit__ball'));
  if (!els.length) return;
  var shakeBtn = document.querySelector('[data-shake]');

  var W = 0, H = 0, balls = [], started = false, visible = false, running = false, last = 0, still = 0;
  var held = null;
  var G = 1600;

  /* Taille de chaque balle : assez grande pour son mot le plus long */
  function base(el) {
    var words = el.textContent.trim().split(/\s+/);
    var longest = Math.max(5, words.reduce(function (m, w) { return Math.max(m, w.length); }, 0)); // mots courts : balle pas trop petite
    var b = (0.56 * longest + 0.3) * (1 + 0.1 * (words.length - 1));
    if (el.classList.contains('pit__ball--basket')) b *= 1.18;
    return { b: b, longest: longest, lines: words.length };
  }

  function measure() {
    var oldW = W, oldH = H;
    W = pit.clientWidth; H = pit.clientHeight;
    if (!W || !H) return;
    var info = els.map(base);
    var sum = info.reduce(function (s, i) { return s + Math.PI * i.b * i.b; }, 0);
    var fill = W < 640 ? 0.46 : 0.36;
    var k = Math.sqrt(fill * W * H / sum);
    k = Math.max(12 / 1.62, Math.min(26 / 1.62, k)); // police entre 12 et 26 px
    els.forEach(function (el, i) {
      var r = k * info[i].b;
      var fs = 1.62 * r / ((0.56 * info[i].longest + 0.3) * (1 + 0.1 * (info[i].lines - 1)));
      el.style.setProperty('--rad', r.toFixed(1) + 'px');
      el.style.setProperty('--fs', Math.min(fs, r * 0.5).toFixed(1) + 'px');
      var b = balls[i];
      if (!b) {
        b = balls[i] = { el: el, r: r, x: 0, y: 0, vx: 0, vy: 0, tilt: 0 };
        b.x = r + Math.random() * Math.max(1, W - 2 * r);
        b.y = -r - Math.random() * H * 1.4 - i * 6; // au-dessus : elles tomberont
      } else {
        b.r = r;
        if (oldW) b.x *= W / oldW;
        if (oldH && b.y > 0) b.y *= H / oldH;
      }
      b.x = Math.max(r, Math.min(W - r, b.x));
      if (b.y > H - r) b.y = H - r;
    });
    render();
  }

  /* ---------- Physique ---------- */
  function physics(dt) {
    var n = balls.length, i, j, a, b;
    for (i = 0; i < n; i++) {
      a = balls[i];
      if (a === (held && held.b)) continue;
      a.vy += G * dt;
      a.vx *= 0.999; a.vy *= 0.999;
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx) * 0.4; }
      if (a.x > W - a.r) { a.x = W - a.r; a.vx = -Math.abs(a.vx) * 0.4; }
      if (a.y > H - a.r) { a.y = H - a.r; if (a.vy > 0) a.vy = -a.vy * 0.28; a.vx *= 0.97; }
    }
    for (i = 0; i < n; i++) {
      a = balls[i];
      for (j = i + 1; j < n; j++) {
        b = balls[j];
        var dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = min - d;
        var ia = a === (held && held.b) ? 0 : 1 / (a.r * a.r), ib = b === (held && held.b) ? 0 : 1 / (b.r * b.r);
        var tot = ia + ib;
        if (!tot) continue;
        a.x -= nx * over * (ia / tot); a.y -= ny * over * (ia / tot);
        b.x += nx * over * (ib / tot); b.y += ny * over * (ib / tot);
        var vrel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vrel < 0) {
          var imp = -(1.25) * vrel / tot;
          a.vx -= imp * ia * nx; a.vy -= imp * ia * ny;
          b.vx += imp * ib * nx; b.vy += imp * ib * ny;
        }
      }
    }
  }

  function render() {
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      b.tilt += (Math.max(-24, Math.min(24, b.vx * 0.03)) - b.tilt) * 0.2;
      b.el.style.transform = 'translate3d(' + (b.x - b.r).toFixed(1) + 'px,' + (b.y - b.r).toFixed(1) + 'px,0) rotate(' + b.tilt.toFixed(1) + 'deg)';
    }
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.033, Math.max(0, (now - last) / 1000));
    last = now;
    for (var s = 0; s < 4; s++) physics(dt / 4);
    render();
    // Mise en veille quand plus rien ne bouge
    var energy = 0;
    for (var i = 0; i < balls.length; i++) energy += Math.abs(balls[i].vx) + Math.abs(balls[i].vy);
    still = energy / balls.length < 14 && !held ? still + dt : 0;
    if (still > 0.8 || !visible || document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function wake() {
    if (running || !started || !visible || document.hidden) return;
    running = true; still = 0; last = performance.now();
    requestAnimationFrame(frame);
  }

  /* ---------- Attraper, lancer ---------- */
  function local(e) { var r = pit.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  els.forEach(function (el, i) {
    el.addEventListener('pointerdown', function (e) {
      if (!started || e.button > 0) return;
      var b = balls[i], p = local(e);
      held = { b: b, id: e.pointerId, dx: b.x - p.x, dy: b.y - p.y, lx: p.x, ly: p.y, lt: performance.now(), vx: 0, vy: 0, moved: 0 };
      b.vx = b.vy = 0;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      el.classList.add('is-held');
      e.preventDefault();
      wake();
    });
    el.addEventListener('pointermove', function (e) {
      if (!held || held.id !== e.pointerId) return;
      var p = local(e), now = performance.now(), dt = Math.max(1, now - held.lt) / 1000;
      var b = held.b;
      held.vx = held.vx * 0.5 + ((p.x - held.lx) / dt) * 0.5;
      held.vy = held.vy * 0.5 + ((p.y - held.ly) / dt) * 0.5;
      held.moved += Math.abs(p.x - held.lx) + Math.abs(p.y - held.ly);
      held.lx = p.x; held.ly = p.y; held.lt = now;
      b.x = Math.max(b.r, Math.min(W - b.r, p.x + held.dx));
      b.y = Math.min(H - b.r, p.y + held.dy);
    });
    function drop(e) {
      if (!held || held.id !== e.pointerId) return;
      var b = held.b;
      if (held.moved < 6) { b.vy = -650 - Math.random() * 350; b.vx = (Math.random() - 0.5) * 320; } // petit saut
      else {
        b.vx = Math.max(-2600, Math.min(2600, held.vx));
        b.vy = Math.max(-2600, Math.min(2600, held.vy));
      }
      el.classList.remove('is-held');
      held = null;
      wake();
    }
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
  });

  if (shakeBtn) shakeBtn.addEventListener('click', function () {
    if (!started) { started = true; }
    balls.forEach(function (b) {
      b.vy -= 520 + Math.random() * 760;
      b.vx += (Math.random() - 0.5) * 900;
    });
    wake();
  });

  /* ---------- Démarrage ---------- */
  pit.classList.add('is-live');
  measure();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      visible = en[0].isIntersecting;
      if (visible && en[0].intersectionRatio > 0.2) started = true;
      wake();
    }, { threshold: [0, 0.25] }).observe(pit);
  } else { visible = started = true; wake(); }
  document.addEventListener('visibilitychange', wake);
  if ('ResizeObserver' in window) {
    var rt; new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(function () { measure(); wake(); }, 80); }).observe(pit);
  } else { window.addEventListener('resize', function () { measure(); wake(); }); }
})();
