/* =========================================================================
   Maël BAUDET — Portfolio · scripts du site
   Chaque fonctionnalité est isolée dans sa fonction et lancée dans un
   try/catch : si l'une plante, les autres continuent de tourner.
   ========================================================================= */
(function () {
  'use strict';
  window.__mb = true;

  var html = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  // « calm » est posé dans le <head> : réglage de l'appareil, ou choix du visiteur
  var reduce = html.classList.contains('calm');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var EASE = 'cubic-bezier(.7,0,.2,1)';
  var EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
  var COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)'];
  var DEEP = ['var(--c1-d)', 'var(--c2-d)', 'var(--c3)', 'var(--c4-d)', 'var(--c5-d)', 'var(--c6-d)', 'var(--c7-d)'];

  function safe(fn) {
    try { return fn.apply(null, Array.prototype.slice.call(arguments, 1)); }
    catch (err) { console.error('[portfolio] ' + (fn.name || 'module') + ' :', err); }
  }

  /* ---------- Défilement et redimensionnement centralisés ---------- */
  var scrollFns = [];
  var resizeFns = [];
  var lastY = window.scrollY;
  var ticking = false;
  function frame() {
    ticking = false;
    var y = window.scrollY, dy = y - lastY;
    lastY = y;
    scrollFns.forEach(function (fn) { safe(fn, y, dy); });
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { resizeFns.forEach(function (fn) { safe(fn); }); frame(); }, 120);
  });

  /* Quand un élément entre dans l'écran (une seule fois) */
  function onVisible(el, cb, opts) {
    if (!('IntersectionObserver' in window)) { cb(); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { io.disconnect(); cb(); }
    }, opts || { threshold: 0.3 });
    io.observe(el);
  }
  /* Suit la visibilité d'un élément (pour mettre en pause les animations) */
  function watchVisible(el, cb, margin) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (entries) { cb(entries[0].isIntersecting); }, { rootMargin: margin || '0px' }).observe(el);
  }

  /* ---------- Prêt : le rideau s'ouvre, on lance les animations ---------- */
  function ready() {
    if (html.classList.contains('is-ready')) return;
    html.classList.add('is-ready');
    window.dispatchEvent(new Event('mb:ready'));
    setTimeout(function () { $$('.playful').forEach(function (el) { el.classList.add('is-done'); }); }, 2300);
  }
  function whenReady(cb) {
    if (html.classList.contains('is-ready')) cb();
    else window.addEventListener('mb:ready', cb, { once: true });
  }

  /* ---------- Petit message en bas de l'écran ---------- */
  var toastTimer;
  function toast(msg, ms) {
    var t = $('.toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, ms || 2800);
  }

  /* ---------- Découpage du texte ---------- */
  function escapeHTML(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // En mots (titres qui montent ligne par ligne)
  function splitWords(el) {
    var n = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            var inner = document.createElement('span'); inner.className = 'w__in';
            inner.textContent = part; inner.style.setProperty('--wi', n++);
            w.appendChild(inner); frag.appendChild(w);
          });
          child.parentNode.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    })(el);
  }

  // En lettres (grands titres de page)
  function splitChars(el) {
    var text = el.textContent.trim().replace(/\s+/g, ' ');
    el.setAttribute('aria-label', el.getAttribute('data-label') || text);
    var line = document.createElement('span');
    line.className = 'line';
    line.setAttribute('aria-hidden', 'true');
    var i = 0;
    text.split(' ').forEach(function (word, wi) {
      if (wi) line.appendChild(document.createTextNode(' '));
      var w = document.createElement('span'); w.className = 'word';
      Array.from(word).forEach(function (ch) {
        var s = document.createElement('span');
        s.className = 'ch'; s.textContent = ch; s.style.setProperty('--i', i++);
        w.appendChild(s);
      });
      line.appendChild(w);
    });
    el.textContent = '';
    el.appendChild(line);
  }

  function initSplit() {
    $$('[data-split]').forEach(splitWords);
    $$('[data-chars]').forEach(splitChars);
    // Liens du menu : chaque lettre roule vers le haut au survol
    $$('[data-roll]').forEach(function (el) {
      var t = el.textContent.trim();
      el.setAttribute('aria-label', t);
      el.innerHTML = '<span class="roll" aria-hidden="true">' + Array.from(t).map(function (c, i) {
        return '<span style="--i:' + i + '">' + (c === ' ' ? '&nbsp;' : escapeHTML(c)) + '</span>';
      }).join('') + '</span>';
    });
  }

  /* Lettres qui prennent une des 7 couleurs quand on passe dessus */
  function initPlayful() {
    $$('.playful').forEach(function (title) {
      var chars = $$('.ch', title);
      chars.forEach(function (c, i) { c.style.setProperty('--lit', DEEP[i % 7]); });
      function light(c) {
        if (!c || !title.classList.contains('is-done')) return;
        c.classList.add('is-lit');
        clearTimeout(c._t);
        c._t = setTimeout(function () { c.classList.remove('is-lit'); }, 1100);
      }
      title.addEventListener('pointermove', function (e) {
        var el = e.pointerType === 'mouse' ? e.target : document.elementFromPoint(e.clientX, e.clientY);
        if (el && el.classList && el.classList.contains('ch') && title.contains(el)) light(el);
      });
    });
  }

  /* ---------- Rideau : intro de première visite + transitions de page ---------- */
  function initCurtain() {
    var curtain = $('.curtain');
    var panels = curtain ? $$('.curtain__panels i', curtain) : [];
    var intro = html.classList.contains('is-intro');
    var arriving = html.classList.contains('is-arriving');
    try { sessionStorage.removeItem('mb-transition'); } catch (e) {}

    function cleanup() {
      panels.forEach(function (p) { p.getAnimations().forEach(function (a) { a.cancel(); }); });
      if (curtain) { curtain.classList.remove('is-active'); curtain.style.background = ''; }
      html.classList.remove('is-intro', 'is-arriving');
    }

    if (!curtain || reduce || (!intro && !arriving)) { cleanup(); ready(); }
    else if (intro) playIntro();
    else reveal();

    // Arrivée sur une page : les panneaux continuent leur chute
    function reveal() {
      ready();
      var anims = panels.map(function (p, i) {
        return p.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(101%)' }],
          { duration: 760, delay: 60 + i * 55, easing: EASE, fill: 'forwards' });
      });
      Promise.all(anims.map(function (a) { return a.finished; })).then(cleanup, cleanup);
    }

    // Première visite : les 7 panneaux montent, le nom apparaît, chrono 24 → 00
    function playIntro() {
      var name = $('.curtain__name', curtain);
      var count = $('.curtain__count', curtain);
      var chars = [];
      $$('span', name).forEach(function (sp) {
        var t = sp.textContent; sp.textContent = '';
        Array.from(t).forEach(function (c) { var b = document.createElement('b'); b.textContent = c; sp.appendChild(b); chars.push(b); });
      });
      panels.forEach(function (p, i) {
        p.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 720, delay: i * 70, easing: EASE, fill: 'forwards' });
      });
      chars.forEach(function (c, i) {
        c.animate([{ transform: 'translateY(115%)' }, { transform: 'translateY(0)' }], { duration: 850, delay: 380 + i * 45, easing: EASE_OUT, fill: 'both' });
      });
      var t0 = performance.now();
      (function tick(now) {
        var p = clamp((now - t0) / 1350, 0, 1);
        count.textContent = p < 1 ? String(Math.ceil(24 * (1 - p))).padStart(2, '0') : 'Buzzer !';
        if (p < 1) requestAnimationFrame(tick);
      })(t0);

      var done = false;
      function exit() {
        if (done) return;
        done = true;
        curtain.style.background = 'transparent';
        ready();
        chars.forEach(function (c, i) {
          c.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-115%)' }], { duration: 520, delay: i * 16, easing: EASE, fill: 'forwards' });
        });
        count.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
        var outs = panels.map(function (p, i) {
          return p.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-101%)' }], { duration: 820, delay: 220 + i * 60, easing: EASE, fill: 'forwards' });
        });
        Promise.all(outs.map(function (a) { return a.finished; })).then(finish, finish);
      }
      function finish() {
        try { sessionStorage.setItem('mb-intro', '1'); } catch (e) {}
        cleanup();
        var box = $('.curtain__intro', curtain);
        if (box) box.remove();
      }
      setTimeout(exit, 1650);
      curtain.addEventListener('click', exit, { once: true });
      window.addEventListener('keydown', exit, { once: true });
    }

    // Départ vers une autre page : les panneaux tombent puis on navigue
    if (!curtain || reduce) return;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var url;
      try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
      if (url.protocol !== location.protocol || url.host !== location.host) return;
      if (!/(\.html|\/)$/.test(url.pathname)) return;
      if (url.pathname === location.pathname) return;
      e.preventDefault();
      leave(url.href);
    });
    function leave(href) {
      curtain.classList.add('is-active');
      try { sessionStorage.setItem('mb-transition', '1'); } catch (e) {}
      var gone = false;
      function go() { if (!gone) { gone = true; location.href = href; } }
      var anims = panels.map(function (p, i) {
        return p.animate([{ transform: 'translateY(-101%)' }, { transform: 'translateY(0)' }], { duration: 620, delay: i * 45, easing: EASE, fill: 'forwards' });
      });
      Promise.all(anims.map(function (a) { return a.finished; })).then(go, go);
      setTimeout(go, 1500);
    }
    // Retour arrière (cache du navigateur) : on enlève le rideau resté fermé
    window.addEventListener('pageshow', function (e) { if (e.persisted) { cleanup(); try { sessionStorage.removeItem('mb-transition'); } catch (err) {} } });
  }

  /* ---------- Apparitions au défilement ---------- */
  function initReveal() {
    var els = $$('[data-reveal], [data-split]');
    if (reduce || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    whenReady(function () { els.forEach(function (e) { io.observe(e); }); });
  }

  /* ---------- Navigation ---------- */
  function initNav() {
    var nav = $('#nav');
    if (!nav) return;
    var acc = 0;
    scrollFns.push(function (y, dy) {
      nav.classList.toggle('is-scrolled', y > 20);
      if (html.classList.contains('menu-open')) return;
      if (y < 140) { nav.classList.remove('is-hidden'); acc = 0; return; }
      acc = (dy > 0) === (acc > 0) ? acc + dy : dy;
      if (acc > 60) nav.classList.add('is-hidden');
      else if (acc < -24) nav.classList.remove('is-hidden');
    });
    nav.addEventListener('focusin', function () { nav.classList.remove('is-hidden'); });
    // Lien de la page en cours
    var page = html.getAttribute('data-page');
    $$('.nav__links a, .menu__link').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if ((page === 'home' && href === 'index.html') || href.indexOf(page + '.html') === 0) a.setAttribute('aria-current', 'page');
    });
  }

  function initMenu() {
    var btn = $('.burger'), menu = $('#menu');
    if (!btn || !menu) return;
    function setOpen(open) {
      html.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
      menu.setAttribute('aria-hidden', String(!open));
      if ('inert' in menu) menu.inert = !open;
      if (open) setTimeout(function () { var l = $('.menu__link', menu); if (l) l.focus({ preventScroll: true }); }, 450);
    }
    setOpen(false);
    btn.addEventListener('click', function () { setOpen(!html.classList.contains('menu-open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && html.classList.contains('menu-open')) { setOpen(false); btn.focus(); }
    });
    var mq = window.matchMedia('(min-width: 861px)');
    var onMq = function (m) { if (m.matches) setOpen(false); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else mq.addListener(onMq);
  }

  /* ---------- Barre de progression ---------- */
  function initProgress() {
    var bar = $('.progress');
    if (!bar) return;
    var max = 1;
    function measure() { max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight); }
    measure();
    resizeFns.push(measure);
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body);
    scrollFns.push(function (y) { bar.style.transform = 'scaleX(' + clamp(y / max, 0, 1).toFixed(4) + ')'; });
  }

  /* ---------- Curseur qui suit la souris ---------- */
  function initCursor() {
    var c = $('.cursor');
    if (!c || !fine || reduce) return;
    html.classList.add('has-cursor');
    c.classList.add('is-hidden'); // invisible tant que la souris n'a pas bougé
    var ring = $('.cursor__ring', c), label = $('.cursor__label', c);
    var mx = -100, my = -100, rx = -100, ry = -100, running = false;
    function loop() {
      rx = lerp(rx, mx, 0.2); ry = lerp(ry, my, 0.2);
      ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      if (Math.abs(rx - mx) + Math.abs(ry - my) > 0.3) requestAnimationFrame(loop); else running = false;
    }
    window.addEventListener('mousemove', function (e) {
      mx = e.clientX; my = e.clientY;
      if (rx < -50) { rx = mx; ry = my; }
      c.classList.remove('is-hidden');
      if (!running) { running = true; requestAnimationFrame(loop); }
    }, { passive: true });
    document.addEventListener('mouseover', function (e) {
      var t = e.target.closest ? e.target.closest('[data-cursor], a, button, input, textarea, select, label') : null;
      var hasLabel = !!(t && t.getAttribute('data-cursor'));
      c.classList.toggle('is-label', hasLabel);
      c.classList.toggle('is-hover', !!t && !hasLabel);
      if (hasLabel) {
        label.textContent = t.getAttribute('data-cursor');
        c.style.setProperty('--cc', t.getAttribute('data-cursor-color') || 'var(--c3)');
      }
    });
    document.addEventListener('mouseleave', function () { c.classList.add('is-hidden'); });
    window.addEventListener('mousedown', function () { c.classList.add('is-down'); });
    window.addEventListener('mouseup', function () { c.classList.remove('is-down'); });
  }

  /* ---------- Boutons aimantés ---------- */
  function initMagnetic() {
    if (!fine || reduce) return;
    $$('[data-magnetic]').forEach(function (el) {
      var k = parseFloat(el.getAttribute('data-magnetic')) || 0.28;
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        var x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
        el.style.transform = 'translate(' + (x * k).toFixed(1) + 'px,' + (y * k).toFixed(1) + 'px)';
      });
      el.addEventListener('mouseleave', function () { el.style.transform = ''; });
    });
  }

  /* ---------- Bandeaux défilants (accélèrent quand on défile) ---------- */
  function initMarquees() {
    $$('[data-marquee]').forEach(function (m) {
      var track = $('.marquee__track', m), group = $('.marquee__group', m);
      if (!track || !group) return;
      var dir = m.getAttribute('data-dir') === 'right' ? 1 : -1;
      var base = parseFloat(m.getAttribute('data-speed')) || 60;
      var w = 0, x = 0, boost = 0, sign = 1, visible = false, running = false, last = 0;
      function build() {
        $$('.marquee__group', track).slice(1).forEach(function (g) { g.remove(); });
        w = group.getBoundingClientRect().width || 1;
        var copies = Math.ceil((m.offsetWidth * 1.3) / w) + 1;
        for (var i = 0; i < copies; i++) track.appendChild(group.cloneNode(true));
      }
      build();
      resizeFns.push(build);
      if (reduce) return;
      scrollFns.push(function (y, dy) { if (!visible) return; boost = clamp(boost + Math.abs(dy) * 0.9, 0, 1400); if (dy) sign = dy > 0 ? 1 : -1; });
      function loop(t) {
        var dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
        last = t;
        boost *= 0.93;
        x += dir * sign * (base + boost) * dt;
        if (x <= -w) x += w;
        if (x > 0) x -= w;
        track.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
        if (visible) requestAnimationFrame(loop); else { running = false; last = 0; }
      }
      watchVisible(m, function (v) { visible = v; if (v && !running) { running = true; requestAnimationFrame(loop); } }, '100px');
    });
  }

  /* ---------- Copier l'adresse e-mail ---------- */
  function initCopy() {
    $$('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = btn.getAttribute('data-copy');
        var hint = $('.copy__hint', btn);
        function done() {
          btn.setAttribute('data-copied', '');
          if (hint) hint.textContent = 'Copié !';
          toast('Adresse copiée : ' + text);
          setTimeout(function () { btn.removeAttribute('data-copied'); if (hint) hint.textContent = 'Copier'; }, 2200);
        }
        function fallback() {
          var ta = document.createElement('textarea');
          ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (e) {}
          ta.remove();
          if (ok) done(); else location.href = 'mailto:' + text;
        }
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
        else fallback();
      });
    });
  }

  function initYear() { $$('[data-year]').forEach(function (e) { e.textContent = new Date().getFullYear(); }); }

  /* =====================================================================
     ACCUEIL
     ===================================================================== */

  /* Portrait en 7 bandes : parallaxe à la souris, clic = facette */
  function initSlices() {
    var wrap = $('[data-slices]');
    if (!wrap) return;
    var slices = $$('.slice', wrap);
    var depth = [-16, 11, -7, 18, -11, 7, -15];
    if (fine && !reduce) {
      var raf = 0, mx = 0, my = 0;
      window.addEventListener('mousemove', function (e) {
        mx = e.clientX / window.innerWidth - 0.5;
        my = e.clientY / window.innerHeight - 0.5;
        if (!raf) raf = requestAnimationFrame(apply);
      }, { passive: true });
      var apply = function () {
        raf = 0;
        if (window.scrollY > window.innerHeight) return;
        slices.forEach(function (s, i) { s.style.setProperty('--mpy', (my * depth[i] * 2.2 + mx * depth[(i + 3) % 7] * .8).toFixed(1) + 'px'); });
      };
    } else if (!reduce) {
      scrollFns.push(function (y) {
        if (y > window.innerHeight * 1.3) return;
        slices.forEach(function (s, i) { s.style.setProperty('--mpy', (y * depth[i] * 0.012).toFixed(1) + 'px'); });
      });
    }
    slices.forEach(function (s) {
      s.addEventListener('click', function () {
        var idx = parseInt(s.getAttribute('data-facet'), 10);
        var target = $('#facettes');
        window.dispatchEvent(new CustomEvent('mb:facet', { detail: idx }));
        if (target) target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
    });
  }

  /* Texte qui s'allume mot après mot */
  function initScrub() {
    $$('[data-scrub]').forEach(function (el) {
      (function wrap(node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (ch) {
          if (ch.nodeType === 3) {
            var frag = document.createDocumentFragment();
            ch.textContent.split(/(\s+)/).forEach(function (part) {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              var s = document.createElement('span'); s.className = 'sw'; s.textContent = part; frag.appendChild(s);
            });
            ch.parentNode.replaceChild(frag, ch);
          } else if (ch.nodeType === 1) wrap(ch);
        });
      })(el);
      var words = $$('.sw', el);
      var marks = $$('mark', el).map(function (m) { var ws = $$('.sw', m); return { m: m, last: ws[ws.length - 1] }; });
      if (reduce) {
        words.forEach(function (w) { w.classList.add('on'); });
        marks.forEach(function (o) { o.m.classList.add('on'); });
        return;
      }
      var lastN = -1;
      function update() {
        var r = el.getBoundingClientRect(), vh = window.innerHeight;
        var p = clamp((vh * 0.82 - r.top) / (vh * 0.42 + r.height * 0.62), 0, 1);
        var n = Math.round(p * words.length);
        if (n === lastN) return;
        lastN = n;
        words.forEach(function (w, i) { w.classList.toggle('on', i < n); });
        marks.forEach(function (o) { o.m.classList.toggle('on', !!o.last && o.last.classList.contains('on')); });
      }
      scrollFns.push(update);
      resizeFns.push(update);
      whenReady(update);
    });
  }

  /* Les 7 facettes : accordéon (survol sur ordinateur, toucher sur mobile) */
  function initFacets() {
    var list = $('[data-facets]');
    if (!list) return;
    var items = $$('.facet', list);
    var mobile = window.matchMedia('(max-width: 860px)');
    var current = -1;
    function sizeOpen() {
      items.forEach(function (f) {
        var panel = $('.facet__panel', f);
        f.style.setProperty('--open-h', (mobile.matches ? panel.scrollHeight : 0) + 'px');
      });
    }
    function open(i) {
      if (i === current) return;
      current = i;
      sizeOpen();
      items.forEach(function (f, k) {
        var on = k === i;
        f.classList.toggle('is-open', on);
        $('.facet__btn', f).setAttribute('aria-expanded', String(on));
        var panel = $('.facet__panel', f);
        if ('inert' in panel) panel.inert = !on;
      });
    }
    items.forEach(function (f, i) {
      $('.facet__btn', f).addEventListener('click', function () { open(i); });
      if (fine) {
        var t;
        f.addEventListener('mouseenter', function () { clearTimeout(t); t = setTimeout(function () { open(i); }, 90); });
        f.addEventListener('mouseleave', function () { clearTimeout(t); });
      }
    });
    window.addEventListener('mb:facet', function (e) { open(e.detail); });
    resizeFns.push(sizeOpen);
    open(0);
  }

  /* Compteurs « tableau d'affichage » */
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function initCounters() {
    $$('[data-count]').forEach(function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      var out = el.firstElementChild || el;
      el.setAttribute('data-ghost', fmt(target).replace(/\d/g, '8'));
      if (reduce) { out.textContent = fmt(target); return; }
      out.textContent = '0';
      onVisible(el, function () {
        var t0 = performance.now(), dur = 1800;
        (function tick(now) {
          var p = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - p, 4);
          out.textContent = fmt(target * e);
          if (p < 1) requestAnimationFrame(tick);
        })(t0);
      }, { threshold: 0.6 });
    });
  }

  /* Chrono des 24 secondes sur le tableau d'affichage */
  function initShotClock() {
    var el = $('[data-clock]');
    if (!el) return;
    var out = el.firstElementChild || el, box = el.closest('.sb__clock');
    var n = 24, visible = false, timer = null;
    function step() {
      n = n <= 0 ? 24 : n - 1;
      out.textContent = String(n).padStart(2, '0');
      if (n === 0 && box) { box.classList.remove('is-buzz'); void box.offsetWidth; box.classList.add('is-buzz'); }
    }
    watchVisible(el, function (v) {
      visible = v;
      if (v && !timer && !reduce) timer = setInterval(step, 1000);
      if (!v && timer) { clearInterval(timer); timer = null; }
    });
  }

  /* Grande navigation : une image suit la souris */
  function initBignav() {
    var nav = $('[data-bignav]'), float = $('.bignav__float');
    if (!nav || !float || !fine || reduce) return;
    var img = $('img', float);
    var x = 0, y = 0, tx = 0, ty = 0, active = false, running = false;
    $$('.bignav__row', nav).forEach(function (row) {
      var pre = new Image(); pre.src = row.getAttribute('data-img');
      row.addEventListener('mouseenter', function (e) {
        img.src = row.getAttribute('data-img');
        float.style.setProperty('--c', getComputedStyle(row).getPropertyValue('--c'));
        if (!active) { x = tx = e.clientX; y = ty = e.clientY; }
        active = true;
        float.classList.add('is-on');
        if (!running) { running = true; requestAnimationFrame(loop); }
      });
    });
    nav.addEventListener('mousemove', function (e) { tx = e.clientX; ty = e.clientY; });
    nav.addEventListener('mouseleave', function () { active = false; float.classList.remove('is-on'); });
    function loop() {
      x = lerp(x, tx, 0.14); y = lerp(y, ty, 0.14);
      var rot = clamp((tx - x) * 0.06, -14, 14);
      float.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
      if (active || Math.abs(tx - x) > 0.5) requestAnimationFrame(loop); else running = false;
    }
  }

  /* =====================================================================
     EXPÉRIENCE
     ===================================================================== */

  /* Défilement horizontal épinglé de la « saison » */
  function initSeason() {
    var sec = $('[data-season]');
    if (!sec) return;
    var track = $('.season__track', sec);
    var fill = $('.season__fill', sec), ball = $('.season__ball', sec), count = $('[data-season-count]', sec);
    var cards = $$('.tcard', track);
    var mq = window.matchMedia('(min-width: 861px)');
    var dist = 0, enabled = false;
    function pad(n) { return String(n).padStart(2, '0'); }
    function setCount(i) { if (count) count.textContent = pad(i + 1) + ' / ' + pad(cards.length); }
    // Sur mobile la piste se fait glisser au doigt : le compteur suit la carte la plus centrée
    track.addEventListener('scroll', function () {
      if (enabled) return;
      var max = track.scrollWidth - track.clientWidth;
      if (track.scrollLeft >= max - 2) { setCount(cards.length - 1); return; }
      var mid = track.scrollLeft + track.clientWidth / 2, best = 0, bestD = 1e9;
      cards.forEach(function (c, i) { var d = Math.abs(c.offsetLeft - track.offsetLeft + c.offsetWidth / 2 - mid); if (d < bestD) { bestD = d; best = i; } });
      setCount(best);
    }, { passive: true });
    function measure() {
      enabled = mq.matches && !reduce;
      sec.classList.toggle('is-pinned', enabled);
      if (!enabled) { sec.style.height = ''; track.style.transform = ''; return; }
      dist = Math.max(0, track.scrollWidth - window.innerWidth);
      sec.style.height = (dist + window.innerHeight) + 'px';
      update();
    }
    function progress() {
      var r = sec.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, sec.offsetHeight - window.innerHeight), 0, 1);
    }
    function update() {
      if (!enabled) return;
      var p = progress();
      track.style.transform = 'translate3d(' + (-p * dist).toFixed(1) + 'px,0,0)';
      if (fill) fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      if (ball) ball.style.left = (p * 100).toFixed(2) + '%';
      if (ball) ball.style.transform = 'rotate(' + (p * 720).toFixed(1) + 'deg)';
      setCount(Math.round(p * (cards.length - 1)));
    }
    // Navigation au clavier : on fait défiler jusqu'à la carte qui reçoit le focus
    track.addEventListener('focusin', function (e) {
      if (!enabled) return;
      var card = e.target.closest('.tcard');
      if (!card) return;
      var p = clamp((card.offsetLeft + card.offsetWidth / 2 - window.innerWidth / 2) / Math.max(1, dist), 0, 1);
      var top = sec.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + p * (sec.offsetHeight - window.innerHeight), behavior: 'auto' });
    });
    scrollFns.push(update);
    resizeFns.push(measure);
    measure();
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  /* Cartes à collectionner : inclinaison + reflets + retournement */
  function initCards() {
    $$('[data-card]').forEach(function (card) {
      var tilt = $('.tcard__tilt', card);
      var faces = $$('.tcard__face', card);
      function setFlip(flipped) {
        card.classList.toggle('is-flipped', flipped);
        if ('inert' in faces[0] && faces[1]) { faces[0].inert = flipped; faces[1].inert = !flipped; }
      }
      if (faces[1]) setFlip(false);
      if (fine && !reduce && tilt) {
        card.addEventListener('pointermove', function (e) {
          var r = card.getBoundingClientRect();
          var px = clamp((e.clientX - r.left) / r.width, 0, 1), py = clamp((e.clientY - r.top) / r.height, 0, 1);
          tilt.style.setProperty('--rx', ((0.5 - py) * 12).toFixed(2) + 'deg');
          tilt.style.setProperty('--ry', ((px - 0.5) * 16).toFixed(2) + 'deg');
          tilt.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
          tilt.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        });
        card.addEventListener('pointerleave', function () {
          tilt.style.setProperty('--rx', '0deg');
          tilt.style.setProperty('--ry', '0deg');
        });
      }
      if (!faces[1]) return;
      card.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        setFlip(!card.classList.contains('is-flipped'));
        var visible = card.classList.contains('is-flipped') ? faces[1] : faces[0];
        if (e.target.closest('[data-flip]')) { var b = $('[data-flip]', visible); if (b) setTimeout(function () { b.focus({ preventScroll: true }); }, 50); }
      });
    });
  }

  /* Téléphone : les captures de l'appli défilent */
  function initPhone() {
    var phone = $('[data-phone]');
    if (!phone) return;
    var imgs = $$('.phone__screen img', phone);
    if (imgs.length < 2 || reduce) return;
    var i = 0, timer = null;
    watchVisible(phone, function (v) {
      if (v && !timer) timer = setInterval(function () {
        imgs[i].classList.remove('is-on');
        i = (i + 1) % imgs.length;
        imgs[i].classList.add('is-on');
      }, 2600);
      if (!v && timer) { clearInterval(timer); timer = null; }
    });
  }

  /* Appel de démonstration : les répliques s'affichent une à une */
  function initCall() {
    var call = $('[data-call]');
    if (!call) return;
    var lines = $$('.call__line', call);
    if (reduce) { lines.forEach(function (l) { l.classList.add('is-on'); }); return; }
    var visible = false, waiter = null;
    watchVisible(call, function (v) { visible = v; if (v && waiter) { var w = waiter; waiter = null; w(); } });
    function waitVisible() { return visible ? Promise.resolve() : new Promise(function (r) { waiter = r; }); }
    (async function run() {
      for (;;) {
        await waitVisible();
        lines.forEach(function (l) { l.classList.remove('is-on'); });
        await sleep(600);
        for (var k = 0; k < lines.length; k++) {
          var l = lines[k];
          var ai = l.classList.contains('call__line--ai');
          call.classList.toggle('is-speaking', ai);
          await sleep(ai ? 900 : 650);
          l.classList.add('is-on');
          await sleep(l.classList.contains('call__line--done') ? 400 : 1500);
        }
        call.classList.remove('is-speaking');
        await sleep(3600);
      }
    })();
  }

  /* =====================================================================
     FORMATION
     ===================================================================== */

  /* Le parcours : un tracé se dessine et un ballon le suit au défilement */
  function initPath() {
    var sec = $('[data-path]');
    if (!sec) return;
    var svg = $('.path__svg', sec), ghost = $('.path__ghost', svg), line = $('.path__line', svg);
    var ball = $('.path__ball', svg), grad = $('linearGradient', svg);
    var stations = $$('.station', sec), markers = stations.map(function (s) { return $('.station__marker', s); });
    var len = 0, marks = [];
    function lengthAtY(y) {
      var lo = 0, hi = len;
      for (var k = 0; k < 26; k++) { var mid = (lo + hi) / 2; if (line.getPointAtLength(mid).y < y) lo = mid; else hi = mid; }
      return lo;
    }
    function build() {
      var sr = sec.getBoundingClientRect();
      var w = sr.width, h = sr.height;
      svg.setAttribute('viewBox', '0 0 ' + w.toFixed(1) + ' ' + h.toFixed(1));
      var pts = markers.map(function (m) {
        var r = m.getBoundingClientRect();
        return { x: r.left + r.width / 2 - sr.left, y: r.top + r.height / 2 - sr.top };
      });
      if (!pts.length) return;
      var d = 'M ' + pts[0].x.toFixed(1) + ' 0 L ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], dy = (b.y - a.y) * 0.5;
        d += ' C ' + a.x.toFixed(1) + ' ' + (a.y + dy).toFixed(1) + ', ' + b.x.toFixed(1) + ' ' + (b.y - dy).toFixed(1) + ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
      }
      ghost.setAttribute('d', d);
      line.setAttribute('d', d);
      if (grad) { grad.setAttribute('y1', '0'); grad.setAttribute('y2', h.toFixed(1)); }
      len = line.getTotalLength();
      line.style.strokeDasharray = len.toFixed(1) + ' ' + (len + 10).toFixed(1);
      marks = pts.map(function (p) { return lengthAtY(p.y); });
      update();
    }
    function update() {
      if (!len) return;
      var r = sec.getBoundingClientRect();
      var l = reduce ? len : clamp(lengthAtY(window.innerHeight * 0.56 - r.top), 0, len);
      line.style.strokeDashoffset = (len - l).toFixed(1);
      var pt = line.getPointAtLength(l);
      ball.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1) + ') rotate(' + (l * 0.9).toFixed(1) + ')');
      stations.forEach(function (s, i) { s.classList.toggle('is-reached', l >= marks[i] - 4); });
    }
    scrollFns.push(update);
    resizeFns.push(build);
    build();
    window.addEventListener('load', build);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);
    if ('ResizeObserver' in window) { var t; new ResizeObserver(function () { clearTimeout(t); t = setTimeout(build, 80); }).observe(sec); }
  }

  /* Carte d'embarquement : on composte le billet */
  function initPass() {
    var pass = $('[data-pass]');
    if (!pass) return;
    var btn = $('[data-tear]', pass);
    if (reduce) { var s = $('svg', pass); if (s && s.pauseAnimations) s.pauseAnimations(); }
    if (!btn) return;
    btn.addEventListener('click', function () {
      var torn = pass.classList.toggle('is-torn');
      btn.setAttribute('aria-pressed', String(torn));
      btn.firstChild.textContent = torn ? 'Recoller ' : 'Composter ';
      if (torn) toast('Billet composté. Bon voyage !');
    });
  }

  /* Pile de photos : un clic envoie la photo du dessus derrière */
  function initPolaroids() {
    var stack = $('[data-polaroids]');
    if (!stack) return;
    var items = $$('.polaroid', stack);
    var order = items.map(function (_, i) { return i; });
    function layout() {
      order.forEach(function (idx, pos) {
        items[idx].style.zIndex = String(items.length - pos);
        items[idx].style.setProperty('--pos', pos);
      });
    }
    layout();
    var busy = false;
    function next() {
      if (busy) return;
      busy = true;
      var top = items[order[0]];
      top.classList.add('is-throw');
      setTimeout(function () {
        order.push(order.shift());
        layout();
        top.classList.remove('is-throw');
        setTimeout(function () { busy = false; }, 450);
      }, reduce ? 0 : 420);
    }
    stack.addEventListener('click', next);
    stack.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } });
  }

  /* Cartes empilées : celle du dessous recule quand la suivante la recouvre */
  function initStack() {
    var cards = $$('.stack__card');
    if (cards.length < 2 || reduce) return;
    scrollFns.push(function () {
      var rects = cards.map(function (c) { return c.getBoundingClientRect(); });
      cards.forEach(function (c, i) {
        var next = rects[i + 1];
        if (!next) return;
        var p = clamp((rects[i].bottom - next.top) / rects[i].height, 0, 1);
        c.style.transform = 'scale(' + (1 - p * 0.07).toFixed(4) + ')';
        c.style.filter = 'brightness(' + (1 - p * 0.12).toFixed(3) + ')';
      });
    });
  }

  /* =====================================================================
     LE +
     ===================================================================== */

  function initPlusSign() {
    var el = $('.plus-sign__rot');
    if (!el || reduce) return;
    scrollFns.push(function (y) { el.style.setProperty('--rot', (y * 0.18).toFixed(1) + 'deg'); });
  }

  function initRotator() {
    $$('[data-rotator]').forEach(function (r) {
      var spans = $$('span', r);
      if (spans.length < 2) return;
      var i = 0;
      spans[0].classList.add('is-on');
      if (reduce) return;
      setInterval(function () {
        if (document.hidden) return;
        var cur = spans[i];
        i = (i + 1) % spans.length;
        cur.classList.remove('is-on'); cur.classList.add('is-out');
        spans[i].classList.remove('is-out'); spans[i].classList.add('is-on');
        setTimeout(function () { cur.classList.remove('is-out'); }, 700);
      }, 1900);
    });
  }

  function initAnnecyClock() {
    var el = $('[data-annecy-time]');
    if (!el) return;
    var f;
    try { f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { return; }
    function tick() {
      var parts = f.format(new Date()).split(':');
      el.innerHTML = parts[0] + '<span>:</span>' + (parts[1] || '00');
    }
    tick();
    setInterval(tick, 15000);
  }

  /* Formulaire de contact (FormSubmit) : envoi sans quitter la page */
  function initForm() {
    var form = $('[data-form]');
    if (!form) return;
    var status = $('.form__status', form);
    var next = $('input[name="_next"]', form);
    if (next && /^https?:/.test(location.protocol)) next.value = location.origin + location.pathname + '?merci=1#ecrire';
    if (/[?&]merci=1/.test(location.search)) {
      form.classList.add('is-sent');
      if (status) status.textContent = 'Message bien reçu, merci ! Je reviens vers vous très vite.';
    }
    form.addEventListener('submit', function (e) {
      if (!window.fetch || !/^https?:/.test(location.protocol)) return;
      e.preventDefault();
      form.classList.add('is-sending');
      if (status) status.textContent = 'Envoi en cours…';
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      fetch(form.action.replace('formsubmit.co/', 'formsubmit.co/ajax/'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data)
      }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function () {
          form.classList.remove('is-sending');
          form.classList.add('is-sent');
          form.reset();
          if (status) status.textContent = 'Message envoyé, merci ! Je reviens vers vous très vite.';
          toast('Message envoyé. Panier !');
        })
        .catch(function () { form.classList.remove('is-sending'); form.submit(); });
    });
  }

  /* =====================================================================
     Easter egg : tapez « zone » (ou le code Konami) pour entrer dans la Zone
     ===================================================================== */
  function initZone() {
    var buffer = '';
    var konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    var kIndex = 0, on = false, canvas, ctx, pts = [], raf = 0, hue = 0;
    window.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      var key = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
      kIndex = key === konami[kIndex] ? kIndex + 1 : (key === konami[0] ? 1 : 0);
      if (kIndex === konami.length) { kIndex = 0; toggle(); return; }
      if (e.key && e.key.length === 1) {
        buffer = (buffer + e.key.toLowerCase()).slice(-4);
        if (buffer === 'zone') { buffer = ''; toggle(); }
      }
      if (e.key === 'Escape' && on) toggle();
    });
    function toggle() {
      on = !on;
      if (on) {
        canvas = document.createElement('canvas');
        canvas.className = 'zone-canvas';
        document.body.appendChild(canvas);
        ctx = canvas.getContext('2d');
        size();
        window.addEventListener('resize', size);
        window.addEventListener('pointermove', move, { passive: true });
        raf = requestAnimationFrame(draw);
        toast('Mode Zone activé : vos gestes laissent des traînées. Échap pour sortir.');
      } else {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', size);
        window.removeEventListener('pointermove', move);
        if (canvas) canvas.remove();
        pts = [];
        toast('Retour au calme.');
      }
    }
    function size() {
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * dpr; canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + 'px'; canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var palette = ['#d6504c', '#a8ddff', '#ffef5a', '#70d840', '#6483d3', '#de8be3', '#ee5689'];
    function move(e) { pts.push({ x: e.clientX, y: e.clientY, life: 1, c: palette[(hue++ >> 2) % 7] }); if (pts.length > 140) pts.shift(); }
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i];
        b.life -= 0.018;
        if (b.life <= 0) continue;
        ctx.strokeStyle = b.c; ctx.globalAlpha = b.life; ctx.lineWidth = 14 * b.life; ctx.lineCap = 'round';
        ctx.shadowColor = b.c; ctx.shadowBlur = 18;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      pts = pts.filter(function (p) { return p.life > 0; });
      raf = requestAnimationFrame(draw);
    }
  }

  /* =====================================================================
     Interrupteur « Animations » : on respecte le réglage de l'appareil,
     mais le visiteur a le dernier mot (choix gardé dans localStorage)
     ===================================================================== */
  function initMotion() {
    var btns = $$('[data-motion]');
    if (!btns.length) return;
    var stored = null;
    try { stored = localStorage.getItem('mb-motion'); } catch (e) {}
    btns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(!reduce));
      var label = $('[data-motion-label]', b);
      if (label) label.textContent = reduce ? 'réduites' : 'activées';
      b.addEventListener('click', function () {
        try {
          localStorage.setItem('mb-motion', reduce ? 'on' : 'off');
          sessionStorage.removeItem('mb-transition');
          if (reduce) sessionStorage.removeItem('mb-intro'); // on rejoue l'intro, en cadeau
        } catch (e) {}
        // Nouvelle navigation (et non reload) : on repart du haut de la page
        location.assign(location.pathname + location.search);
      });
    });
    // Mode calme imposé par l'appareil : on le signale une fois par session
    var osCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce && osCalm && !stored) {
      var told = false;
      try { told = !!sessionStorage.getItem('mb-calm-note'); sessionStorage.setItem('mb-calm-note', '1'); } catch (e) {}
      if (!told) whenReady(function () {
        setTimeout(function () { toast('Animations réduites selon votre appareil — réactivables en bas de page.', 7000); }, 1400);
      });
    }
  }

  /* ---------- Lancement ---------- */
  [
    initSplit, initPlayful, initCurtain, initReveal, initNav, initMenu, initProgress, initCursor,
    initMagnetic, initMarquees, initCopy, initYear, initMotion,
    initSlices, initScrub, initFacets, initCounters, initShotClock, initBignav,
    initSeason, initCards, initPhone, initCall,
    initPath, initPass, initPolaroids, initStack,
    initPlusSign, initRotator, initAnnecyClock, initForm, initZone
  ].forEach(function (fn) { safe(fn); });
  frame();
  // Ceinture et bretelles : si le rideau a eu un souci, on affiche quand même la page
  setTimeout(function () { if (!html.classList.contains('is-ready')) ready(); }, 3200);

  try {
    console.log('%c MAËL BAUDET %c Salut le curieux ! Tapez « zone » sur la page pour un petit bonus.',
      'background:#121118;color:#ffef5a;font:900 14px sans-serif;padding:6px 10px;border-radius:6px',
      'color:#56535f;font:13px sans-serif');
  } catch (e) {}
})();
