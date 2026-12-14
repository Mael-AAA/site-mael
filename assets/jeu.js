/* =========================================================================
   Mini-jeu « À vous de shooter » — tir au panier façon fronde, sur canvas.
   Souris / doigt : on tire en arrière puis on relâche.
   Clavier : flèches haut/bas (angle), gauche/droite (puissance), Espace.
   Mode libre par défaut, « Défi 24 s » pour battre son record.
   ========================================================================= */
(function () {
  'use strict';
  var root = document.querySelector('[data-game]');
  if (!root) return;
  var canvas = root.querySelector('.game__canvas');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;

  var calm = document.documentElement.classList.contains('calm');
  var $ = function (s) { return root.querySelector(s); };
  var elScore = $('[data-score]'), elTimer = $('[data-timer]'), elBest = $('[data-best]');
  var hint = $('.game__hint'), overlay = $('.game__overlay');
  var elFinal = $('[data-final]'), elVerdict = $('[data-verdict]'), elHeadline = $('[data-headline]');

  var COLORS = ['#d6504c', '#a8ddff', '#ffef5a', '#70d840', '#6483d3', '#de8be3', '#ee5689'];
  var INK = '#121118', PAPER = '#f6f5f1', RED = '#d6504c', RED_D = '#b8302d';
  var DISPLAY = '"Big Shoulders Display", Impact, sans-serif';
  var MONO = '"Geist Mono", ui-monospace, monospace';

  /* ---------- État ---------- */
  var W = 0, H = 0, S = 1, dpr = 1, g = 1800;
  var floorY = 0, x3 = 0, minX = 0, maxX = 0;
  var hoop = {};
  var ball = { x: 0, y: 0, vx: 0, vy: 0, r: 20, a: 0, state: 'ready', pop: 1 };
  var shot = null;           // tir en cours : { t, touched, scored, three, scoredAt, floorAt }
  var aim = null;            // visée à la souris / au doigt
  var keys = { on: false, angle: 52, power: 0.6 };
  var mode = 'free';         // free | challenge | over
  var score = 0, best = 0, timeLeft = 0, lastShown = '';
  var net = { swing: 0 };
  var parts = [], floats = [];
  var visible = false, running = false, last = 0, clock = 0;

  try { best = parseInt(localStorage.getItem('mb-best'), 10) || 0; } catch (e) {}

  /* ---------- Mise en place ---------- */
  function layout() {
    var r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = H / 560;
    g = 1800 * S;
    ball.r = Math.max(12, H * 0.042);
    floorY = H - Math.max(34, H * 0.11);
    var half = ball.r * 2.05;
    var hx = W - Math.max(half + 64 * S + 22, W * 0.16);
    var hy = H * 0.4;
    hoop = {
      x: hx, y: hy, half: half, pin: Math.max(2.5, 3.2 * S),
      boardX: hx + half + 9 * S, boardTop: hy - ball.r * 4.4, boardBot: hy + ball.r * 1.1
    };
    hoop.poleX = hoop.boardX + Math.max(22, 40 * S);
    minX = Math.max(ball.r * 1.6, W * 0.06);
    maxX = hx - half - ball.r * 3.2;
    x3 = minX + (maxX - minX) * 0.5;
    if (ball.state === 'ready') spawn(true);
    else { ball.x = Math.min(ball.x, W - ball.r); ball.y = Math.min(ball.y, floorY - ball.r); }
    draw();
  }

  function spawn(keepX) {
    if (!keepX || !(ball.x >= minX && ball.x <= maxX)) ball.x = minX + Math.random() * (maxX - minX);
    ball.y = floorY - ball.r;
    ball.vx = ball.vy = 0;
    ball.state = 'ready';
    ball.pop = keepX ? 1 : 0;
    shot = null;
  }

  /* ---------- Tir ---------- */
  var K = 6.2;
  function vmax() { return 1750 * Math.max(0.6, S); }
  function clampVel(vx, vy) {
    var m = Math.hypot(vx, vy), M = vmax();
    if (m > M) { vx *= M / m; vy *= M / m; }
    return { x: vx, y: vy };
  }
  function velFromDrag() { return clampVel((aim.sx - aim.x) * K, (aim.sy - aim.y) * K); }
  function velFromKeys() {
    var v = 260 * S + keys.power * (vmax() - 260 * S), a = keys.angle * Math.PI / 180;
    return { x: Math.cos(a) * v, y: -Math.sin(a) * v };
  }
  function canShoot() { return ball.state === 'ready' && mode !== 'over' && !(mode === 'challenge' && timeLeft <= 0); }
  function launch(v) {
    ball.vx = v.x; ball.vy = v.y; ball.state = 'flying';
    shot = { t: 0, touched: false, scored: false, three: ball.x < x3, scoredAt: 0, floorAt: 0 };
    if (hint) hint.style.opacity = '0';
    wake();
  }

  /* ---------- Physique ---------- */
  function hitCircle(px, py, pr, e) {
    var dx = ball.x - px, dy = ball.y - py, min = ball.r + pr, d2 = dx * dx + dy * dy;
    if (d2 >= min * min || d2 === 0) return;
    var d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    ball.x = px + nx * min; ball.y = py + ny * min;
    var vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) { ball.vx -= (1 + e) * vn * nx; ball.vy -= (1 + e) * vn * ny; ball.vx *= 0.97; }
    if (shot) shot.touched = true;
  }
  function hitSegment(ax, ay, bx, by, rad, e) {
    var vx = bx - ax, vy = by - ay, t = ((ball.x - ax) * vx + (ball.y - ay) * vy) / (vx * vx + vy * vy);
    t = Math.max(0, Math.min(1, t));
    hitCircle(ax + vx * t, ay + vy * t, rad, e);
  }
  function step(dt) {
    if (ball.state !== 'flying') return;
    var r = ball.r, py = ball.y;
    ball.vy += g * dt;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.a += ball.vx * dt / r;
    hitCircle(hoop.x - hoop.half, hoop.y, hoop.pin, 0.5);
    hitCircle(hoop.x + hoop.half, hoop.y, hoop.pin, 0.5);
    hitSegment(hoop.boardX, hoop.boardTop, hoop.boardX, hoop.boardBot, 3.5 * S, 0.6);
    hitSegment(hoop.poleX, (hoop.boardTop + hoop.boardBot) / 2, hoop.poleX, floorY, 4 * S, 0.5);
    if (ball.y + r > floorY) {
      ball.y = floorY - r;
      if (ball.vy > 0) ball.vy = -ball.vy * 0.58;
      ball.vx *= 0.86;
      if (Math.abs(ball.vy) < 90 * S) ball.vy = 0;
      if (shot && !shot.floorAt) shot.floorAt = shot.t || 0.001;
    }
    if (ball.x - r < 0) { ball.x = r; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x + r > W) { ball.x = W - r; ball.vx = -Math.abs(ball.vx) * 0.55; }
    // Panier : le centre du ballon franchit le cercle vers le bas, entre les deux bords
    if (shot && !shot.scored && py < hoop.y && ball.y >= hoop.y && ball.vy > 0 &&
        ball.x > hoop.x - hoop.half + hoop.pin && ball.x < hoop.x + hoop.half - hoop.pin) basket();
  }

  function basket() {
    shot.scored = true; shot.scoredAt = shot.t;
    var pts = shot.three ? 3 : 2;
    score += pts;
    net.swing = 1;
    var txt = '+' + pts + (shot.touched ? '' : ' Swish !');
    floats.push({ x: hoop.x, y: hoop.y - ball.r * 1.8, t: 0, text: txt, c: COLORS[(score + pts) % 7] });
    if (!calm) burst(hoop.x, hoop.y + ball.r * 0.6);
    updateLeds();
  }

  function burst(x, y) {
    for (var i = 0; i < 30; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = (260 + Math.random() * 520) * S;
      parts.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
        c: COLORS[i % 7], w: (5 + Math.random() * 5) * S, h: (8 + Math.random() * 6) * S, life: 1.1 + Math.random() * 0.8
      });
    }
  }

  function endShot() {
    ball.state = 'done';
    if (mode === 'challenge' && timeLeft <= 0) { finish(); return; }
    spawn(false);
  }

  /* ---------- Défi 24 s ---------- */
  function start() {
    mode = 'challenge'; score = 0; timeLeft = 24;
    if (overlay) overlay.hidden = true;
    parts = []; floats = [];
    spawn(false);
    updateLeds();
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
    wake();
  }
  function free() {
    mode = 'free'; score = 0;
    if (overlay) overlay.hidden = true;
    spawn(false);
    updateLeds();
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
    wake();
  }
  function finish() {
    mode = 'over';
    ball.state = 'ready';
    var record = score > best;
    if (record) { best = score; try { localStorage.setItem('mb-best', String(best)); } catch (e) {} }
    updateLeds();
    if (elHeadline) elHeadline.textContent = record && score > 0 ? 'Nouveau record !' : 'Fin du chrono !';
    if (elFinal) elFinal.textContent = score;
    if (elVerdict) elVerdict.textContent = verdict(score);
    if (overlay) {
      overlay.hidden = false;
      var again = overlay.querySelector('[data-start]');
      if (again) setTimeout(function () { try { again.focus({ preventScroll: true }); } catch (e) {} }, 60);
    }
  }
  function verdict(s) {
    if (s === 0) return 'Échauffement terminé. On remet ça ?';
    if (s < 7) return 'Des points au compteur. Le coach est content.';
    if (s < 15) return 'Belle série : vous avez le sens du tir.';
    if (s < 25) return 'En feu ! Vous êtes recruté.';
    return 'Légendaire. Le parquet vous appartient.';
  }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function updateLeds() {
    if (elScore) elScore.textContent = score;
    if (elBest) elBest.textContent = best;
    updateTimer();
  }
  function updateTimer() {
    var t = mode === 'challenge' ? pad(Math.max(0, Math.ceil(timeLeft))) : (mode === 'over' ? '00' : '--');
    if (t !== lastShown && elTimer) { elTimer.textContent = t; lastShown = t; }
  }

  /* ---------- Boucle ---------- */
  function update(dt) {
    clock += dt;
    for (var i = 0; i < 4; i++) step(dt / 4);
    if (ball.state === 'flying' && shot) {
      shot.t += dt;
      var resting = ball.vy === 0 && ball.y >= floorY - ball.r - 0.5 && Math.abs(ball.vx) < 30 * S;
      var fast = mode === 'challenge';
      if ((shot.scored && shot.t - shot.scoredAt > (fast ? 0.75 : 1.3)) ||
          (!shot.scored && shot.floorAt && shot.t - shot.floorAt > (fast ? 0.55 : 1.1)) ||
          resting || shot.t > 5) endShot();
    }
    if (mode === 'challenge') {
      timeLeft -= dt;
      if (timeLeft <= 0) { timeLeft = 0; if (ball.state !== 'flying') finish(); }
      updateTimer();
    }
    if (ball.pop < 1) ball.pop = Math.min(1, ball.pop + dt * 5);
    net.swing *= Math.pow(0.03, dt);
    for (var p = parts.length - 1; p >= 0; p--) {
      var q = parts[p];
      q.vy += g * 0.55 * dt; q.vx *= 0.99; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; q.life -= dt;
      if (q.life <= 0 || q.y > H + 20) parts.splice(p, 1);
    }
    for (var f = floats.length - 1; f >= 0; f--) { floats[f].t += dt; if (floats[f].t > 1.2) floats.splice(f, 1); }
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min(0.034, Math.max(0, (now - last) / 1000));
    last = now;
    update(dt);
    draw();
    if (visible && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  function wake() {
    if (running || !visible || document.hidden) return;
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }

  /* ---------- Dessin ---------- */
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function drawCourt() {
    // Grand chiffre en filigrane : le chrono du défi (ou 24 au repos)
    var big = mode === 'challenge' ? String(Math.max(0, Math.ceil(timeLeft))) : '24';
    ctx.save();
    ctx.font = '900 ' + Math.round(H * 0.62) + 'px ' + DISPLAY;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(18,17,24,.07)';
    ctx.strokeText(big, W * 0.42, floorY - H * 0.06);
    ctx.restore();
    // Parquet
    ctx.fillStyle = PAPER; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.fillStyle = 'rgba(18,17,24,.045)';
    for (var y = floorY + 6; y < H; y += 9) ctx.fillRect(0, y, W, 2);
    // Raquette sous le panier
    var kx = hoop.x - Math.max(hoop.half * 2.4, W * 0.12);
    ctx.fillStyle = 'rgba(168,221,255,.55)';
    ctx.fillRect(kx, floorY, hoop.poleX + 10 - kx, H - floorY);
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    line(0, floorY, W, floorY);
    // Ligne à 3 points
    ctx.save();
    ctx.setLineDash([6, 6]); ctx.strokeStyle = RED_D; ctx.lineWidth = 2;
    line(x3, floorY + 4, x3, H - 6);
    ctx.restore();
    ctx.fillStyle = RED_D; ctx.font = '600 ' + Math.max(10, Math.round(11 * S + 2)) + 'px ' + MONO;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('← 3 PTS', x3 - 8, floorY + (H - floorY) / 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(18,17,24,.55)';
    ctx.fillText('2 PTS →', x3 + 8, floorY + (H - floorY) / 2);
  }

  function drawHoopBack() {
    var midY = (hoop.boardTop + hoop.boardBot) / 2, pw = Math.max(5, 8 * S);
    // Poteau + bras
    ctx.fillStyle = INK;
    ctx.fillRect(hoop.poleX - pw / 2, midY - pw / 2, pw, floorY - midY + pw / 2);
    ctx.fillRect(hoop.boardX, midY - pw / 2, hoop.poleX - hoop.boardX, pw);
    ctx.fillRect(hoop.poleX - pw * 2, floorY - pw * 0.8, pw * 4, pw * 0.8);
    // Panneau : les 7 couleurs empilées
    var bw = Math.max(6, 9 * S), bh = hoop.boardBot - hoop.boardTop, seg = bh / 7;
    for (var i = 0; i < 7; i++) { ctx.fillStyle = COLORS[i]; ctx.fillRect(hoop.boardX - bw / 2, hoop.boardTop + i * seg, bw, seg + 0.5); }
    ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.strokeRect(hoop.boardX - bw / 2, hoop.boardTop, bw, bh);
    // Fixation du cercle
    ctx.lineWidth = Math.max(2, 3 * S);
    line(hoop.x + hoop.half, hoop.y, hoop.boardX - bw / 2, hoop.y);
    // Arrière du cercle
    ctx.strokeStyle = RED_D; ctx.lineWidth = Math.max(2.5, 4 * S);
    ctx.beginPath(); ctx.ellipse(hoop.x, hoop.y, hoop.half, hoop.half * 0.22, 0, Math.PI, Math.PI * 2); ctx.stroke();
  }

  function drawHoopFront() {
    var ry = hoop.half * 0.22, n = 6, top = [], mid = [], bot = [];
    var stretch = net.swing * ball.r * 0.7, sway = Math.sin(clock * 26) * net.swing * ball.r * 0.28;
    var depth = ball.r * 2.3 + stretch;
    for (var i = 0; i <= n; i++) {
      var th = Math.PI - (Math.PI * i) / n, c = Math.cos(th), s = Math.sin(th);
      top.push([hoop.x + hoop.half * c, hoop.y + ry * s]);
      mid.push([hoop.x + hoop.half * 0.78 * c + sway * 0.5, hoop.y + depth * 0.5 + ry * 0.6 * s]);
      bot.push([hoop.x + hoop.half * 0.56 * c + sway, hoop.y + depth + ry * 0.4 * s]);
    }
    ctx.strokeStyle = 'rgba(18,17,24,.85)'; ctx.lineWidth = Math.max(1, 1.4 * S);
    ctx.beginPath();
    for (var k = 0; k <= n; k++) {
      ctx.moveTo(top[k][0], top[k][1]); ctx.lineTo(mid[k][0], mid[k][1]); ctx.lineTo(bot[k][0], bot[k][1]);
      if (k < n) {
        ctx.moveTo(top[k][0], top[k][1]); ctx.lineTo(mid[k + 1][0], mid[k + 1][1]);
        ctx.moveTo(top[k + 1][0], top[k + 1][1]); ctx.lineTo(mid[k][0], mid[k][1]);
        ctx.moveTo(mid[k][0], mid[k][1]); ctx.lineTo(bot[k + 1][0], bot[k + 1][1]);
        ctx.moveTo(mid[k + 1][0], mid[k + 1][1]); ctx.lineTo(bot[k][0], bot[k][1]);
      }
    }
    ctx.stroke();
    // Avant du cercle
    ctx.strokeStyle = RED; ctx.lineWidth = Math.max(3, 5 * S);
    ctx.beginPath(); ctx.ellipse(hoop.x, hoop.y, hoop.half, ry, 0, 0, Math.PI); ctx.stroke();
  }

  function drawBall(x, y, r, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.4, r * 0.085);
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
    ctx.beginPath(); ctx.arc(-r * 1.25, 0, r * 0.95, -0.85, 0.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(r * 1.25, 0, r * 0.95, Math.PI - 0.85, Math.PI + 0.85); ctx.stroke();
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawPath(v) {
    var x = ball.x, y = ball.y, vx = v.x, vy = v.y, h = 1 / 60;
    for (var i = 1; i <= 66; i++) {
      vy += g * h; x += vx * h; y += vy * h;
      if (y > floorY - 2 || x > W + 10 || x < -10) break;
      if (i % 3) continue;
      var k = i / 66;
      ctx.globalAlpha = 1 - k * 0.75;
      ctx.fillStyle = COLORS[(i / 3) % 7];
      ctx.beginPath(); ctx.arc(x, y, Math.max(2, (5.5 - k * 3) * S + 1), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);
    drawCourt();
    drawHoopBack();
    // Ombre du ballon
    var hgt = Math.max(0, floorY - (ball.y + ball.r)), sh = Math.max(0.25, 1 - hgt / (H * 0.7));
    ctx.fillStyle = 'rgba(18,17,24,' + (0.18 * sh).toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(ball.x, floorY + 3, ball.r * 1.1 * sh, ball.r * 0.22 * sh, 0, 0, Math.PI * 2); ctx.fill();
    // Visée
    if (ball.state === 'ready' && mode !== 'over') {
      var v = aim ? velFromDrag() : (keys.on ? velFromKeys() : null);
      if (v) drawPath(v);
      if (aim) {
        ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = INK; ctx.lineWidth = 2;
        line(ball.x, ball.y, ball.x + (aim.x - aim.sx), ball.y + (aim.y - aim.sy));
        ctx.restore();
        ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ball.x + (aim.x - aim.sx), ball.y + (aim.y - aim.sy), 5, 0, Math.PI * 2); ctx.fill();
      } else {
        // Anneau pointillé qui tourne : « attrapez-moi »
        ctx.save(); ctx.translate(ball.x, ball.y); ctx.rotate(clock * 1.4);
        ctx.setLineDash([5, 7]); ctx.strokeStyle = 'rgba(18,17,24,.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, ball.r * (1.55 + Math.sin(clock * 4) * 0.06), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    var pr = ball.r * (0.4 + 0.6 * ball.pop);
    drawBall(ball.x, ball.y, pr, ball.a);
    drawHoopFront();
    // Confettis
    for (var i = 0; i < parts.length; i++) {
      var q = parts[i];
      ctx.save(); ctx.globalAlpha = Math.min(1, q.life * 1.5); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
      ctx.fillStyle = q.c; ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
      ctx.restore();
    }
    // Textes « +2 », « +3 Swish ! »
    for (var f = 0; f < floats.length; f++) {
      var t = floats[f], p = t.t / 1.2;
      ctx.save();
      ctx.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
      ctx.font = '900 ' + Math.round(30 * S + 14) + 'px ' + DISPLAY;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, 6 * S); ctx.strokeStyle = INK;
      var yy = t.y - p * 70 * S;
      ctx.strokeText(t.text.toUpperCase(), t.x - hoop.half * 0.6, yy);
      ctx.fillStyle = t.c; ctx.fillText(t.text.toUpperCase(), t.x - hoop.half * 0.6, yy);
      ctx.restore();
    }
  }

  /* ---------- Contrôles ---------- */
  function pos(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function nearBall(p) { return Math.hypot(p.x - ball.x, p.y - ball.y) < Math.max(ball.r * 3.2, 56); }

  canvas.addEventListener('pointerdown', function (e) {
    if (!canShoot() || e.button > 0) return;
    var p = pos(e);
    // Au doigt, il faut partir près du ballon (sinon on laisse la page défiler)
    if (e.pointerType !== 'mouse' && !nearBall(p)) return;
    aim = { sx: p.x, sy: p.y, x: p.x, y: p.y, id: e.pointerId };
    keys.on = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    canvas.classList.add('is-aiming');
    wake();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!aim || e.pointerId !== aim.id) return;
    var p = pos(e); aim.x = p.x; aim.y = p.y;
  });
  function release(e) {
    if (!aim || e.pointerId !== aim.id) return;
    var drag = Math.hypot(aim.sx - aim.x, aim.sy - aim.y), v = velFromDrag();
    aim = null; canvas.classList.remove('is-aiming');
    if (drag > 14 && canShoot()) launch(v);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', function () { aim = null; canvas.classList.remove('is-aiming'); });
  // Empêche le défilement seulement quand le doigt attrape le ballon
  canvas.addEventListener('touchstart', function (e) {
    var t = e.touches[0];
    if (t && canShoot() && nearBall(pos(t))) e.preventDefault();
  }, { passive: false });

  canvas.addEventListener('keydown', function (e) {
    var k = e.key, used = true;
    if (k === 'ArrowUp') keys.angle = Math.min(82, keys.angle + 1.5);
    else if (k === 'ArrowDown') keys.angle = Math.max(12, keys.angle - 1.5);
    else if (k === 'ArrowRight') keys.power = Math.min(1, keys.power + 0.012);
    else if (k === 'ArrowLeft') keys.power = Math.max(0.02, keys.power - 0.012);
    else if (k === ' ' || k === 'Enter') { if (canShoot()) launch(velFromKeys()); }
    else used = false;
    if (used) { e.preventDefault(); keys.on = true; wake(); }
  });
  canvas.addEventListener('blur', function () { keys.on = false; });

  Array.prototype.forEach.call(root.querySelectorAll('[data-start]'), function (b) { b.addEventListener('click', start); });
  Array.prototype.forEach.call(root.querySelectorAll('[data-free]'), function (b) { b.addEventListener('click', free); });

  /* ---------- Visibilité & taille ---------- */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) wake(); }, { rootMargin: '80px' }).observe(canvas);
  } else { visible = true; }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  if ('ResizeObserver' in window) {
    var rt; new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(layout, 60); }).observe(canvas);
  } else { window.addEventListener('resize', layout); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  layout();
  updateLeds();
  wake();
})();
