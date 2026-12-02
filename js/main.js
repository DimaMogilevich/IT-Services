(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isLTR = document.documentElement.dir === 'ltr';
  var T = {};
  try { T = JSON.parse(document.getElementById('i18n').textContent); } catch (e) { T = {}; }
  function t(k) { return T[k] || k; }

  /* ---------- Accessibility menu (text size, high contrast, pause motion) ---------- */
  (function () {
    var root = document.documentElement;
    var SIZES = [1, 1.12, 1.25];
    var prefs = {};
    try { prefs = JSON.parse(localStorage.getItem('a11y') || '{}'); } catch (e) {}
    var panel = document.getElementById('a11y-panel');
    var fab = document.querySelector('.a11y-fab');
    function apply() {
      root.style.zoom = SIZES[prefs.size || 0] || 1;
      root.classList.toggle('a11y-contrast', !!prefs.contrast);
      root.classList.toggle('a11y-noanim', !!prefs.motion);
      if (panel) {
        panel.querySelectorAll('[data-a11y^="size-"]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-a11y').slice(5)) === (prefs.size || 0)));
        });
        var cb = panel.querySelector('[data-a11y="contrast"]'); if (cb) cb.setAttribute('aria-pressed', String(!!prefs.contrast));
        var mb = panel.querySelector('[data-a11y="motion"]'); if (mb) mb.setAttribute('aria-pressed', String(!!prefs.motion));
      }
      document.dispatchEvent(new CustomEvent('a11ymotion'));
    }
    function save() { try { localStorage.setItem('a11y', JSON.stringify(prefs)); } catch (e) {} apply(); }
    apply();
    if (fab && panel) {
      var open = function (o) { panel.hidden = !o; fab.setAttribute('aria-expanded', String(o)); };
      fab.addEventListener('click', function (e) { e.stopPropagation(); open(panel.hidden); });
      document.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target) && !fab.contains(e.target)) open(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { open(false); fab.focus(); } });
      panel.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a11y]'); if (!b) return;
        var a = b.getAttribute('data-a11y');
        if (a.indexOf('size-') === 0) prefs.size = Number(a.slice(5));
        else if (a === 'contrast') prefs.contrast = !prefs.contrast;
        else if (a === 'motion') prefs.motion = !prefs.motion;
        else if (a === 'reset') prefs = {};
        save();
      });
    }
  })();

  var header = document.querySelector('.site-header');
  var toTop = document.querySelector('.to-top');
  var nav = document.getElementById('site-nav');
  var toggle = document.querySelector('.menu-toggle');

  var y = document.querySelector('[data-year]');
  if (y) y.textContent = new Date().getFullYear();

  /* ---------- Hover light: wrap text blocks so the fill can sweep in ---------- */
  var fillTargets = [
    '.lead', '.section-lead', '.section h2', '.wake-points h3', '.wake-points p',
    '.svc-name h3', '.svc-row > p', '.stations h3', '.stations p', '.track h3', '.track p',
    '.about-copy p', '.certs li > span', '.package h3', '.package .pk-for', '.package li',
    '.oncall h3', '.oncall-copy p', '.example h3', '.example dd', '.faq-item p', '.legal p', '.legal li'
  ].join(',');
  document.querySelectorAll(fillTargets).forEach(function (el) {
    el.innerHTML = '<span class="fill">' + el.innerHTML + '</span>';
  });

  /* ---------- Header state + back to top ---------- */
  function onScroll() {
    var s = window.scrollY;
    if (header) header.classList.toggle('scrolled', s > 8);
    if (toTop) toTop.classList.toggle('show', s > 600);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Every "back to top" link scrolls to the very top of the page (the header is sticky, so it can't be the target)
  document.querySelectorAll('a[href="#top"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      var brand = document.querySelector('.brand');
      if (brand) brand.focus({ preventScroll: true });
    });
  });

  /* ---------- Mobile menu (main page only) ---------- */
  function closeMenu() {
    if (!nav || !toggle) return;
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  if (nav && toggle) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
  }

  /* ---------- "Order this check" buttons pre-select the topic in the contact form ---------- */
  var topicSelect = document.getElementById('f-topic');
  document.querySelectorAll('[data-topic]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (!topicSelect) return;
      var want = a.getAttribute('data-topic');
      Array.prototype.forEach.call(topicSelect.options, function (o) { if (o.text === want) topicSelect.value = o.value; });
    });
  });
  /* ---------- Language switcher ---------- */
  var langSwitch = document.querySelector('.lang-switch');
  var langBtn = langSwitch && langSwitch.querySelector('.lang-btn');
  function setLang(open) {
    if (!langSwitch) return;
    langSwitch.classList.toggle('open', open);
    langBtn.setAttribute('aria-expanded', String(open));
  }
  if (langBtn) {
    langBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !langSwitch.classList.contains('open');
      setLang(open);
      if (open) closeMenu();
    });
    document.addEventListener('click', function (e) { if (!langSwitch.contains(e.target)) setLang(false); });
    langSwitch.addEventListener('focusout', function (e) { if (!langSwitch.contains(e.relatedTarget)) setLang(false); });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (langSwitch && langSwitch.classList.contains('open')) { setLang(false); langBtn.focus(); return; }
    if (nav && nav.classList.contains('open')) {
      closeMenu();
      toggle.focus();
    }
  });

  /* ---------- Section spy: top nav + edge trace ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.site-nav a:not(.nav-cta), .trace a'));
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = '#' + en.target.id;
        navLinks.forEach(function (a) {
          var on = a.getAttribute('href') === id;
          a.classList.toggle('active', on);
          if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['hero', 'direct', 'services', 'examples', 'process', 'tracks', 'packages', 'about', 'faq', 'contact'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) spy.observe(el);
    });
  }

  /* ---------- Forms (hero quick form + full form) ---------- */
  var ownerEmail = 'dimamogilevich@gmail.com';
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  document.querySelectorAll('.request-form').forEach(function (form) {
    var status = form.querySelector('.form-status');
    function setStatus(msg, cls) {
      status.textContent = msg;
      status.className = 'form-status field-full' + (cls ? ' ' + cls : '');
    }

    form.addEventListener('input', function (e) {
      var f = e.target.closest('.field');
      if (f) f.classList.remove('invalid');
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstBad = null;
      form.querySelectorAll('[required]').forEach(function (el) {
        var v = el.value.trim();
        var ok = v !== '' && (el.type !== 'email' || emailRe.test(v));
        el.closest('.field').classList.toggle('invalid', !ok);
        el.setAttribute('aria-invalid', String(!ok));
        if (!ok && !firstBad) firstBad = el;
      });
      if (firstBad) {
        var isEmail = firstBad.type === 'email' && firstBad.value.trim() !== '';
        setStatus(isEmail ? t('err_email') : t('err_missing'), 'err');
        firstBad.focus();
        return;
      }

      var data = new FormData(form);
      var subject = t('subject') + (data.get('topic') || t('general'));
      data.set('subject', subject);
      var keyField = form.querySelector('[name="access_key"]');
      var configured = !!(keyField && keyField.value.trim());

      if (!configured) {
        // No Web3Forms key yet: open the visitor's email app with everything filled in
        var lines = [];
        if (data.get('name')) lines.push(t('l_name') + ': ' + data.get('name'));
        if (data.get('company')) lines.push(t('l_company') + ': ' + data.get('company'));
        lines.push(t('l_email') + ': ' + data.get('email'));
        lines.push('', data.get('message'));
        window.location.href = 'mailto:' + ownerEmail +
          '?subject=' + encodeURIComponent(subject) +
          '&body=' + encodeURIComponent(lines.join('\n'));
        setStatus(t('mailto_ok'), 'ok');
        return;
      }

      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      setStatus(t('sending'));
      // Web3Forms: the message is delivered to the site owner's inbox, no mail app involved
      fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || res.j.success === false) throw new Error();
          form.reset();
          setStatus(t('sent'), 'ok');
        })
        .catch(function () {
          setStatus(t('failed') + ownerEmail, 'err');
        })
        .finally(function () { btn.disabled = false; });
    });
  });

  /* ---------- Closing sea: a still, lit wake behind the contact section ---------- */
  function drawStillSea(cv) {
    var c = cv.getContext('2d');
    var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, r.width, r.height);
    c.globalCompositeOperation = 'lighter';
    var n = r.width < 900 ? 380 : 900, TAU2 = Math.PI * 2;
    for (var i = 0; i < n; i++) {
      var t = Math.random();
      var x = r.width * (1.04 - 1.08 * t);
      if (isLTR) x = r.width - x;
      var y = r.height * (0.86 + 0.07 * Math.sin(t * TAU2 * 1.2 + 1.1));
      var spread = ((Math.random() + Math.random() + Math.random() - 1.5) / 1.5) * (Math.random() < 0.4 ? 8 : 26);
      var e = Math.max(0, 1 - Math.abs(t - 0.72) / 0.3) * 0.7;
      c.fillStyle = 'rgba(' + Math.round(42 + 85 * e) + ',' + Math.round(168 + 75 * e) + ',255,' + (0.14 + 0.7 * e).toFixed(3) + ')';
      c.beginPath(); c.arc(x, y + spread, (0.6 + Math.random()) * (1 + e), 0, TAU2); c.fill();
    }
  }
  var stillSea = document.querySelector('.sea-still');
  if (stillSea && stillSea.getContext) {
    drawStillSea(stillSea);
    var stillT;
    window.addEventListener('resize', function () { clearTimeout(stillT); stillT = setTimeout(function () { drawStillSea(stillSea); }, 200); });
  }

  /* ---------- The sea: bioluminescent plankton that light up where you move ---------- */
  var canvas = document.querySelector('.sea');
  if (!canvas || !canvas.getContext) return;
  var hero = document.querySelector('.hero');
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, DPR = 1, parts = [], running = false, inView = true, raf = 0;
  var pointer = { x: -9999, y: -9999, vx: 0, vy: 0, t: 0 };
  var pulse = 0;
  var TAU = Math.PI * 2;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; }

  // The wake: an S-curve through the visual-left part of the hero (RTL: away from the copy)
  // Narrow screens: the copy fills the width, so the wake runs sideways through the band under the form
  function mx(x) { return isLTR ? W - x : x; }
  function curve(t) {
    if (W < 900) {
      return { x: mx(W * (1.06 - 1.12 * t)), y: H * (0.9 + 0.06 * Math.sin(t * TAU * 1.3 + 0.4)) };
    }
    return {
      x: mx(W * (0.27 + 0.15 * Math.sin(t * TAU * 1.05 + 0.6))),
      y: H * (-0.04 + 1.08 * t)
    };
  }

  function build() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var n = W < 900 ? 520 : 1300;
    parts = [];
    for (var i = 0; i < n; i++) {
      var onPath = Math.random() < 0.78;
      parts.push({
        t: Math.random(),
        off: onPath ? gauss() * (W < 900 ? 22 : 48) * (Math.random() < 0.35 ? 0.35 : 1) : 0,
        free: !onPath,
        fx: rand(0, W < 900 ? W : W * 0.62), fy: W < 900 ? rand(H * 0.78, H) : rand(0, H),
        ph: rand(0, TAU),
        sp: rand(0.00006, 0.00018),
        e: 0, dx: 0, dy: 0,
        s: rand(0.7, 1.6)
      });
    }
    ctx.clearRect(0, 0, W, H);
  }

  function pos(p, time) {
    if (p.free) {
      return { x: mx(p.fx) + Math.sin(time * 0.0003 + p.ph) * 6 + p.dx, y: p.fy + Math.cos(time * 0.00025 + p.ph) * 6 + p.dy };
    }
    var a = curve(p.t), b = curve(Math.min(1, p.t + 0.002));
    var nx = -(b.y - a.y), ny = b.x - a.x, len = Math.hypot(nx, ny) || 1;
    var wob = Math.sin(time * 0.0006 + p.ph) * 5;
    return { x: a.x + (nx / len) * (p.off + wob) + p.dx, y: a.y + (ny / len) * (p.off + wob) + p.dy };
  }

  var last = 0;
  function frame(time) {
    var dt = Math.min(48, time - (last || time)); last = time;

    // Fade previous light toward transparent so wakes linger and the page colour shows through
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    pulse = (pulse + dt * 0.000075) % 1.25;
    var speed = Math.hypot(pointer.vx, pointer.vy);
    var radius = 70 + Math.min(speed, 60) * 2.2;
    var mobileDim = W < 900 ? 0.85 : 1;

    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p.free) { p.t += p.sp * dt; if (p.t > 1) p.t -= 1; }
      var q = pos(p, time);

      // A slow pulse of light travels down the wake
      if (!p.free) {
        var d = Math.abs(p.t - pulse);
        if (d < 0.035) p.e = Math.max(p.e, (1 - d / 0.035) * 0.75);
      }
      // The pointer excites and drags nearby plankton
      if (speed > 0.4) {
        var ddx = q.x - pointer.x, ddy = q.y - pointer.y, dist = Math.hypot(ddx, ddy);
        if (dist < radius) {
          var k = 1 - dist / radius;
          p.e = Math.min(1, p.e + k * Math.min(speed / 18, 1) * 0.5);
          p.dx += pointer.vx * k * 0.07; p.dy += pointer.vy * k * 0.07;
        }
      }
      p.dx *= 0.965; p.dy *= 0.965;
      p.e *= 0.972;

      var e = p.e;
      var alpha = (0.16 + 0.84 * e) * mobileDim;
      var size = p.s * (1 + e * 1.4);
      var r = Math.round(42 + (127 - 42) * e), g = Math.round(168 + (243 - 168) * e);
      ctx.fillStyle = 'rgba(' + r + ',' + g + ',255,' + alpha.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q.x, q.y, size, 0, TAU); ctx.fill();
      if (e > 0.35) {
        ctx.fillStyle = 'rgba(127,243,255,' + (e * 0.12 * mobileDim).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, size * 4, 0, TAU); ctx.fill();
      }
    }
    pointer.vx *= 0.85; pointer.vy *= 0.85;

    if (running) raf = requestAnimationFrame(frame);
  }

  function start() { if (!running && inView && !document.hidden && !reduceMotion && !document.documentElement.classList.contains('a11y-noanim')) { running = true; last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function movePointer(x, y) {
    var r = canvas.getBoundingClientRect();
    var nx = x - r.left, ny = y - r.top, now = performance.now();
    if (pointer.t && now - pointer.t < 100) { pointer.vx = nx - pointer.x; pointer.vy = ny - pointer.y; }
    pointer.x = nx; pointer.y = ny; pointer.t = now;
  }
  hero.addEventListener('pointermove', function (e) { movePointer(e.clientX, e.clientY); }, { passive: true });
  hero.addEventListener('pointerleave', function () { pointer.t = 0; pointer.vx = pointer.vy = 0; });

  var resizeT;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { build(); if (reduceMotion) still(); }, 150);
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  // Accessibility "pause animation" toggle: stop or resume the live wake at runtime
  document.addEventListener('a11ymotion', function () {
    if (document.documentElement.classList.contains('a11y-noanim')) stop(); else start();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { inView = en[0].isIntersecting; if (inView) start(); else stop(); }).observe(hero);
  }

  // Reduced motion: one calm, static frame of the lit wake
  function still() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    parts.forEach(function (p) {
      var q = pos(p, 0), e = p.free ? 0.05 : Math.max(0, 1 - Math.abs(p.t - 0.45) / 0.25) * 0.6;
      ctx.fillStyle = 'rgba(' + Math.round(42 + 85 * e) + ',' + Math.round(168 + 75 * e) + ',255,' + (0.18 + 0.8 * e).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(q.x, q.y, p.s * (1 + e), 0, TAU); ctx.fill();
    });
  }

  build();
  if (reduceMotion) still(); else start();
})();
