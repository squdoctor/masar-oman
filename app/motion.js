/* مسار عُمان — «ميراث» motion engine. No libraries: View Transitions API + Web Animations API + CSS.
   Rules: transform/opacity only · never block input (every animation is fire-and-forget or ≤ 240ms before state
   is committed) · everything degrades to instant when motion is reduced · direction-aware for RTL/LTR.
   Public API: window.MoMotion */
(function () {
  'use strict';
  var root = document.documentElement;
  var mq = matchMedia('(prefers-reduced-motion: reduce)');
  function pref() { try { return localStorage.getItem('mo-motion') || 'auto'; } catch (e) { return 'auto'; } }
  function reduced() { var p = pref(); return p === 'reduce' || (p === 'auto' && mq.matches); }
  function applyPref() { var p = pref(); if (p === 'auto') root.removeAttribute('data-motion'); else root.setAttribute('data-motion', p); }
  /* low-power devices: keep transitions, drop blur/parallax (the expensive bits) */
  var lite = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) && (navigator.deviceMemory && navigator.deviceMemory <= 4);
  if (lite || (navigator.connection && navigator.connection.saveData)) root.classList.add('mo-lite');
  applyPref(); mq.addEventListener('change', applyPref);
  function cssMs(name, fb) { var v = getComputedStyle(root).getPropertyValue(name).trim(); return v ? parseFloat(v) : fb; }
  /* Masar's own curves: wadi = a winding road (S-curve, for anything that travels: camera, route, fly-to);
     dune = settles like sand (enter); wave = sea swell (ambient loops). */
  var E = { enter: 'cubic-bezier(.05,.7,.1,1)', exit: 'cubic-bezier(.3,0,.8,.15)', std: 'cubic-bezier(.2,0,0,1)', spring: 'cubic-bezier(.34,1.56,.64,1)', soft: 'cubic-bezier(.22,1.25,.36,1)', wadi: 'cubic-bezier(.65,0,.35,1)', dune: 'cubic-bezier(.16,1,.3,1)', wave: 'cubic-bezier(.37,0,.63,1)' };
  /* signature: the route line — a hairline of gold drawn across the top bar on every journey between pages */
  function routeLine(dir) {
    var tb = document.getElementById('topbar'); if (!tb || still()) return;
    var l = tb.querySelector('.mo-route'); if (!l) { l = document.createElement('i'); l.className = 'mo-route'; l.setAttribute('aria-hidden', 'true'); tb.appendChild(l); }
    var fromStart = (dir !== 'back'), side = (rtl() === fromStart) ? 'right' : 'left';
    l.style.transformOrigin = side + ' center';
    anim(l, [{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: .7 }, { transform: 'scaleX(1)', opacity: 0 }], { duration: 760, easing: E.wadi });
  }
  function rtl() { return root.dir === 'rtl'; }
  function still() { return reduced() || document.hidden; }
  function anim(el, kf, o) {
    if (!el || !el.animate || still()) return { finished: Promise.resolve(), cancel: function () {} };
    o = Object.assign({ id: 'mo' }, o); el.getAnimations().forEach(function (a) { if (a.id === o.id) a.cancel(); });
    return el.animate(kf, o);
  }
  /* never let a state change wait on an animation: resolve after the animation or a hard timeout */
  function settle(a, ms) { return Promise.race([a.finished.catch(function () {}), new Promise(function (r) { setTimeout(r, ms); })]); }

  /* ---------- page transitions (View Transitions API, WAAPI fallback) ---------- */
  var stack = [];
  try { stack = JSON.parse(sessionStorage.getItem('mo-nav') || '[]'); } catch (e) {}
  function navDir(key) {
    var i = stack.lastIndexOf(key), dir;
    if (i > -1 && i === stack.length - 2) { stack.pop(); dir = 'back'; }
    else if (stack[stack.length - 1] === key) dir = 'same';
    else { stack.push(key); if (stack.length > 40) stack.shift(); dir = 'forward'; }
    try { sessionStorage.setItem('mo-nav', JSON.stringify(stack)); } catch (e) {}
    return dir;
  }
  var running = null;
  /* swap(update, {dir, kind}) — update() must change the DOM synchronously. */
  function swap(update, o) {
    o = o || {};
    if (reduced() || o.dir === 'same' || document.hidden) { update(); return Promise.resolve(); }
    routeLine(o.dir);
    if (running) { try { running.skipTransition(); } catch (e) {} }
    root.setAttribute('data-vt', o.kind || 'page'); root.setAttribute('data-vt-dir', o.dir || 'forward');
    if (document.startViewTransition) {
      try {
        var t = running = document.startViewTransition(update);
        t.ready.catch(function () {}); t.updateCallbackDone.catch(function () {});
        var done = t.finished.catch(function () {}).then(function () { if (running === t) { running = null; root.removeAttribute('data-vt'); root.removeAttribute('data-vt-dir'); } });
        return done;
      } catch (e) { root.removeAttribute('data-vt'); }
    }
    update();
    var v = document.getElementById('view'), s = (o.dir === 'back' ? -1 : 1) * (rtl() ? -1 : 1);
    root.removeAttribute('data-vt');
    return anim(v, [{ opacity: 0, transform: 'translateX(' + (s * 18) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: E.enter }).finished;
  }
  /* shared element: name the element the user tapped; the next view names its matching element in CSS/JS. */
  function share(el, name) { if (!el || reduced() || !document.startViewTransition) return; el.style.viewTransitionName = name; }
  function unshareAll() { document.querySelectorAll('[style*="view-transition-name"]').forEach(function (e) { e.style.viewTransitionName = ''; }); }

  /* theme: circular reveal from the tapped control */
  function themeReveal(x, y, update) {
    if (reduced() || !document.startViewTransition || document.hidden) { update(); return; }
    root.setAttribute('data-vt', 'theme');
    var t = document.startViewTransition(update);
    t.updateCallbackDone.catch(function () {}); t.finished.catch(function () {});
    t.ready.then(function () {
      var r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 560, easing: E.std, pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
    t.finished.catch(function () {}).then(function () { root.removeAttribute('data-vt'); });
  }
  /* language: the page breathes out and in (direction flips, so no slide) */
  function crossfade(update) { return swap(update, { kind: 'fade', dir: 'forward' }); }

  /* ---------- reveal on scroll + stagger ---------- */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: .06 }) : null;
  function reveal(scope, quiet) {
    var sel = '.tile, .dcard, .ev, .gov, .card, .stat, .stop, .empty, .page-head, .facts, .pl-lead, .sec-head, .chips, .trip-hero';
    var groups = new Map();
    (scope || document).querySelectorAll(sel).forEach(function (el) {
      if (el.hasAttribute('data-rv') || el.closest('.mcard')) return;
      var p = el.parentElement; var n = groups.get(p) || 0; groups.set(p, n + 1);
      el.setAttribute('data-rv', ''); el.style.setProperty('--i', Math.min(n, 8));
      if (quiet || reduced() || !io) el.classList.add('in'); else io.observe(el);
    });
  }

  /* ---------- images: fade in when decoded ---------- */
  function wireImages(scope) {
    (scope || document).querySelectorAll('img:not([data-fi])').forEach(function (img) {
      if (img.closest('.leaflet-container')) return;
      img.setAttribute('data-fi', '');
      if (img.complete && img.naturalWidth) img.classList.add('ld');
      else img.addEventListener('load', function () { img.classList.add('ld'); }, { once: true });
      img.addEventListener('error', function () { img.classList.add('ld', 'err'); }, { once: true });
    });
  }

  /* ---------- parallax (hero + place cover) ---------- */
  var pTicking = false;
  function parallax() {
    if (pTicking) return; pTicking = true;
    requestAnimationFrame(function () {
      pTicking = false;
      var y = scrollY, tb = document.getElementById('topbar');
      if (tb) tb.classList.toggle('scrolled', y > 8);
      if (reduced() || root.classList.contains('mo-lite')) return;
      var h = document.querySelector('.hero img, .pl-hero > img');
      if (h) { var lim = h.parentElement.offsetHeight; if (y < lim * 1.2) h.style.translate = '0 ' + (y * .28).toFixed(1) + 'px'; }
      var ht = document.querySelector('.hero-in');
      if (ht && y < 700) { ht.style.translate = '0 ' + (y * -.08).toFixed(1) + 'px'; ht.style.opacity = Math.max(0, 1 - y / 520).toFixed(3); }
    });
  }
  addEventListener('scroll', parallax, { passive: true });

  /* ---------- counters ---------- */
  function countUp(scope) {
    (scope || document).querySelectorAll('[data-count]').forEach(function (el) {
      var to = +el.getAttribute('data-count'), fmt = el.getAttribute('data-fmt') || '';
      var nf = new Intl.NumberFormat(root.lang === 'en' ? 'en-GB' : 'ar-OM', { maximumFractionDigits: 0 });
      if (still() || !to) { el.textContent = nf.format(to) + fmt; return; }
      var t0 = performance.now(), d = 700;
      (function step(t) { var k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = nf.format(Math.round(to * e)) + fmt; if (k < 1) requestAnimationFrame(step); })(t0);
    });
  }

  /* ---------- dock: sliding indicator ---------- */
  function dock() {
    var d = document.getElementById('dock'); if (!d) return;
    var ind = d.querySelector('.dock-ind');
    if (!ind) { ind = document.createElement('span'); ind.className = 'dock-ind'; ind.setAttribute('aria-hidden', 'true'); d.insertBefore(ind, d.firstChild); }
    var a = d.querySelector('a[aria-current=page]:not(.dock-orb)');
    if (!a) { ind.style.opacity = '0'; return; }
    var dr = d.getBoundingClientRect(), r = a.getBoundingClientRect();
    ind.style.opacity = '1'; ind.style.width = r.width + 'px'; ind.style.transform = 'translateX(' + (r.left - dr.left) + 'px)';
  }
  addEventListener('resize', function () { requestAnimationFrame(dock); });

  /* ---------- micro-interactions ---------- */
  function press(el) { anim(el, [{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 260, easing: E.soft }); }
  function heart(btn, on) {
    anim(btn, on ? [{ transform: 'scale(1)' }, { transform: 'scale(.78)', offset: .25 }, { transform: 'scale(1.22)', offset: .6 }, { transform: 'scale(1)' }] : [{ transform: 'scale(1)' }, { transform: 'scale(.85)' }, { transform: 'scale(1)' }], { duration: on ? 520 : 220, easing: E.std });
    if (!on || still()) return;
    var r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var i = 0; i < 8; i++) {
      var p = document.createElement('i'); p.className = 'mo-spark'; p.style.left = cx + 'px'; p.style.top = cy + 'px';
      document.body.appendChild(p);
      var a = (Math.PI * 2 * i) / 8 + .2, dist = 20 + (i % 2) * 8;
      p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: 'translate(calc(-50% + ' + (Math.cos(a) * dist) + 'px), calc(-50% + ' + (Math.sin(a) * dist) + 'px)) scale(0)', opacity: 0 }], { duration: 520, easing: E.enter }).finished.then(p.remove.bind(p));
    }
  }
  /* add to trip: a thumbnail arcs into the trip tab, then the badge bumps */
  function flyToTrip(fromEl, imgSrc) {
    var target = document.querySelector('#dock a[data-nav=trip]');
    if (!target || getComputedStyle(document.getElementById('dock')).display === 'none') target = document.querySelector('.topnav a[data-nav=trip]');
    if (!fromEl || !target || still()) { bump(); return; }
    var a = fromEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    var f = document.createElement('i'); f.className = 'mo-fly';
    if (imgSrc) f.style.backgroundImage = 'url("' + imgSrc.replace(/"/g, '%22') + '")';
    var sx = a.left + a.width / 2, sy = a.top + a.height / 2, ex = b.left + b.width / 2, ey = b.top + b.height / 2;
    f.style.left = sx + 'px'; f.style.top = sy + 'px'; document.body.appendChild(f);
    var dx = ex - sx, dy = ey - sy;
    f.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: 'translate(calc(-50% + ' + dx * .35 + 'px), calc(-50% + ' + (dy * .2 - 90) + 'px)) scale(1.05)', opacity: 1, offset: .35 },
      { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) scale(.25)', opacity: .9 }
    ], { duration: 720, easing: E.wadi }).finished.then(function () { f.remove(); bump(); });
  }
  function bump() {
    var b = document.querySelector('[data-trip-count]'), t = document.querySelector('#dock a[data-nav=trip] .i');
    anim(b, [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 420, easing: E.spring });
    anim(t, [{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }], { duration: 380, easing: E.soft });
  }
  /* collapse an element out of a list (used for removing a stop) */
  function collapseOut(el) {
    if (!el || still()) return Promise.resolve();
    var h = el.offsetHeight, s = rtl() ? 1 : -1;
    el.style.overflow = 'hidden';
    return settle(el.animate([
      { opacity: 1, transform: 'none', height: h + 'px', marginBottom: getComputedStyle(el).marginBottom },
      { opacity: 0, transform: 'translateX(' + (s * 40) + 'px)', height: h + 'px', offset: .55 },
      { opacity: 0, transform: 'translateX(' + (s * 40) + 'px)', height: '0px', marginBottom: '0px', paddingTop: '0px', paddingBottom: '0px' }
    ], { duration: 300, easing: E.std, fill: 'forwards' }), 420);
  }
  /* FLIP: animate siblings to their new positions after a DOM change */
  function flip(container, mutate) {
    if (reduced() || !container) { mutate(); return; }
    var kids = Array.prototype.slice.call(container.children), first = kids.map(function (k) { return k.getBoundingClientRect(); });
    mutate();
    kids.forEach(function (k, i) { if (!k.isConnected) return; var l = k.getBoundingClientRect(), dx = first[i].left - l.left, dy = first[i].top - l.top; if (dx || dy) k.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 340, easing: E.enter }); });
  }
  /* height expand/collapse for [data-collapse] toggles */
  function toggleCollapse(btn) {
    var body = document.getElementById(btn.getAttribute('aria-controls')); if (!body) return;
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', open);
    if (reduced()) { body.hidden = !open; return; }
    if (open) { body.hidden = false; var h = body.scrollHeight; body.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 300, easing: E.enter }); }
    else { var h2 = body.scrollHeight; body.animate([{ height: h2 + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 200, easing: E.exit }).finished.then(function () { body.hidden = true; }); }
  }

  /* ---------- bottom sheet: detents (half / full), finger-tracking, velocity projection ----------
     The sheet follows the finger 1:1, resists past the top (rubber band), and on release projects
     where a throw would land (v * 180ms) to choose the nearest detent — like a native sheet. */
  function sheetIn(panel) {}
  function draggable(panel, onClose) {
    if (innerWidth >= 760) return;
    var vh = innerHeight, H = panel.offsetHeight, tall = H > vh * .62;
    var detents = tall ? [0, Math.round(H - vh * .56)] : [0];     /* translateY values: full, half */
    var at = tall ? detents[1] : 0;                                 /* tall sheets open at half height */
    var scrim = panel.parentElement.querySelector('.scrim');
    function set(y, animate) {
      panel.style.transition = animate ? 'transform 460ms cubic-bezier(.22,1.25,.36,1)' : 'none';
      panel.style.setProperty('--sheet-y', y + 'px'); panel.style.transform = 'translateY(' + y + 'px)';
      if (scrim) scrim.style.opacity = String(Math.max(.15, 1 - Math.max(0, y - at) / 420));
      panel.classList.toggle('is-half', tall && y > 4);
    }
    if (tall) { panel.style.transform = 'translateY(100%)'; requestAnimationFrame(function () { requestAnimationFrame(function () { set(at, true); }); }); }
    var y0 = 0, startY = 0, lastY = 0, lastT = 0, v = 0, cur = at, drag = false;
    function down(e) {
      var fromContent = !e.target.closest('.grab, h2');
      if (fromContent && (panel.scrollTop > 0 || (tall && at === 0))) return;   /* let content scroll */
      if (e.button > 0) return;
      drag = true; startY = lastY = e.clientY; lastT = performance.now(); v = 0; y0 = cur = at;
      panel.style.transition = 'none';
    }
    function cleanup() { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }
    function move(e) {
      if (!panel.isConnected) { cleanup(); return; }
      if (!drag) return; var now = performance.now(), dy = e.clientY - startY;
      if (Math.abs(dy) > 4 && e.cancelable) e.preventDefault();
      v = .8 * ((e.clientY - lastY) / Math.max(1, now - lastT)) + .2 * v; lastY = e.clientY; lastT = now;
      var y = y0 + dy; if (y < 0) y = -Math.pow(-y, .7);                      /* rubber band above full */
      cur = y; set(y, false);
    }
    function up() {
      if (!panel.isConnected) { cleanup(); return; }
      if (!drag) return; drag = false;
      var projected = cur + v * 180, closeAt = (detents[detents.length - 1] || 0) + Math.min(160, H * .25);
      if (projected > closeAt || v > 1.1) {
        panel.style.transition = 'transform 220ms cubic-bezier(.3,0,.8,.15)'; panel.style.transform = 'translateY(' + (H + 40) + 'px)';
        if (scrim) scrim.style.opacity = '0'; onClose(true); return;
      }
      var best = detents.reduce(function (a, b) { return Math.abs(b - projected) < Math.abs(a - projected) ? b : a; });
      at = best; set(best, true);
    }
    panel.addEventListener('pointerdown', down);
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    /* scrolling the content of a half-open sheet expands it first */
    function expand(e) { if (tall && at !== 0) { if (e.cancelable) e.preventDefault(); at = 0; set(0, true); } }
    panel.addEventListener('wheel', function (e) { if (e.deltaY > 0) expand(e); }, { passive: false });
    var ty = 0; panel.addEventListener('touchstart', function (e) { ty = e.touches[0].clientY; }, { passive: true });
    panel.addEventListener('touchmove', function (e) { if (!drag && ty - e.touches[0].clientY > 8) expand(e); }, { passive: false });
    panel.querySelectorAll('.grab, h2').forEach(function (h) { h.style.touchAction = 'none'; });
    panel.style.touchAction = 'pan-y';
  }
  /* ---------- status feedback ---------- */
  function shake(el) { anim(el, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 360, easing: E.std }); }

  /* press feedback for every tappable thing (spring release) */
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest && e.target.closest('.btn, .chip, .icon-btn, .dock a, .dock button, .seg button, .gov, .tile');
    if (el) el.classList.add('is-pressed');
  }, { passive: true });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { document.addEventListener(t, function () { document.querySelectorAll('.is-pressed').forEach(function (x) { x.classList.remove('is-pressed'); }); }, { passive: true }); });

  /* after each view render */
  function afterRender(scope, quiet) { wireImages(scope); reveal(scope, quiet); if (!quiet) countUp(scope); else (scope || document).querySelectorAll('[data-count]').forEach(function (el) { el.textContent = new Intl.NumberFormat(root.lang === 'en' ? 'en-GB' : 'ar-OM').format(+el.getAttribute('data-count')); }); requestAnimationFrame(dock); parallax(); }

  window.MoMotion = { reduced: reduced, pref: pref, setPref: function (p) { try { if (p === 'auto') localStorage.removeItem('mo-motion'); else localStorage.setItem('mo-motion', p); } catch (e) {} applyPref(); },
    navDir: navDir, swap: swap, routeLine: routeLine, share: share, unshareAll: unshareAll, themeReveal: themeReveal, crossfade: crossfade,
    afterRender: afterRender, wireImages: wireImages, dock: dock, press: press, heart: heart, flyToTrip: flyToTrip, bump: bump,
    collapseOut: collapseOut, flip: flip, toggleCollapse: toggleCollapse, sheetIn: sheetIn, draggable: draggable, shake: shake, anim: anim, E: E };
})();
