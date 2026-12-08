/* مسار عُمان — «ميراث» app (stage B: the default interface at the site root).
   Real data only: data/places.json (built from the published place pages) and data/ev.json (official events).
   Sections not migrated yet open in classic.html (the previous app, unchanged). Old-style hashes (#reserves,
   #place-<id>, #planner …) are translated or forwarded there, so every existing link keeps working.
   Shares storage with the live site: theme (mo-theme), language (masar-lang) and the trip (masar.trip),
   so a place added here appears in the live planner and vice versa. Saved places: masar.saved (new). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    raw: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) {} }
  };
  function lang() { return LS.raw('masar-lang') === 'en' ? 'en' : 'ar'; }
  function tt(a, b) { return lang() === 'en' ? b : a; }
  function L(o) { return o == null ? '' : typeof o === 'string' ? o : (lang() === 'en' ? (o.en || o.ar) : (o.ar || o.en)) || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(id, cls) { return '<svg class="i ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function num(n, d) { return Number(n).toLocaleString(lang() === 'en' ? 'en-GB' : 'ar-OM', { maximumFractionDigits: d || 0 }); }
  function img(u, w) { return u ? u.replace(/width=\d+/, 'width=' + (w || 640)) : ''; }

  /* ---------- categories: one glyph + one nature colour per type ---------- */
  var CAT = [
    ['fort', 'c-fort', '--mo-heritage', ['قلاع وحصون'], 'قلاع', 'Forts'],
    ['heritage', 'c-heritage', '--mo-copper-700', ['ثقافة وتاريخ', 'قرى تراثية', 'مواقع أثرية'], 'تراث', 'Heritage'],
    ['wadi', 'c-wadi', '--mo-wadi', ['مغامرات الأودية', 'شلالات', 'عيون مائية'], 'أودية ومياه', 'Wadis & water'],
    ['beach', 'c-beach', '--mo-sea', ['شواطئ', 'جزر', 'مغامرات بحرية', 'أخوار وخلجان'], 'بحر وجزر', 'Sea & islands'],
    ['mountain', 'c-mountain', '--mo-mountain', ['جبال وقمم', 'مسارات جبلية', 'ظواهر جيولوجية', 'كهوف'], 'جبال', 'Mountains'],
    ['nature', 'c-nature', '--mo-reserve', ['طبيعة ومحميات'], 'طبيعة', 'Nature'],
    ['desert', 'c-desert', '--mo-dune', ['صحارى وكثبان'], 'صحراء', 'Desert'],
    ['souq', 'c-souq', '--mo-burgundy-500', ['أسواق تقليدية', 'متاحف'], 'أسواق ومتاحف', 'Souqs & museums']
  ];
  function catOf(p) { var t = p.type && p.type.ar; for (var i = 0; i < CAT.length; i++) if (CAT[i][3].indexOf(t) > -1) return CAT[i]; return CAT[1]; }
  function glyphOf(p) { var t = p.type && p.type.ar; return t === 'كهوف' ? 'c-cave' : t === 'جزر' ? 'c-island' : t === 'عيون مائية' ? 'c-spring' : t === 'متاحف' ? 'c-museum' : catOf(p)[1]; }

  var GOV = [['muscat', 'مسقط', 'Muscat'], ['dhofar', 'ظفار', 'Dhofar'], ['musandam', 'مسندم', 'Musandam'], ['al_buraimi', 'البريمي', 'Al Buraimi'], ['al_dakhiliyah', 'الداخلية', 'Ad Dakhiliyah'], ['north_batinah', 'شمال الباطنة', 'North Al Batinah'], ['south_batinah', 'جنوب الباطنة', 'South Al Batinah'], ['north_sharqiyah', 'شمال الشرقية', 'North Al Sharqiyah'], ['south_sharqiyah', 'جنوب الشرقية', 'South Al Sharqiyah'], ['al_dhahirah', 'الظاهرة', 'Ad Dhahirah'], ['al_wusta', 'الوسطى', 'Al Wusta']];
  function govName(id) { var g = GOV.filter(function (x) { return x[0] === id; })[0]; return g ? tt(g[1], g[2]) : id; }

  /* ---------- data ---------- */
  var DB = { places: [], byId: {}, events: [], evSrc: '', ready: false, err: null };
  function load() {
    return Promise.all([
      fetch('data/places.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }),
      fetch('data/ev.json').then(function (r) { return r.ok ? r.json() : { events: [] }; }).catch(function () { return { events: [] }; })
    ]).then(function (res) {
      DB.places = res[0].filter(function (p) { return p.lat && p.lon; });
      DB.places.forEach(function (p) { DB.byId[p.id] = p; });
      DB.events = (res[1].events || []).slice().sort(function (a, b) { return a.s < b.s ? -1 : 1; });
      DB.evChecked = res[1].checked; DB.evSrc = res[1].source;
      DB.ready = true;
    }).catch(function (e) { DB.err = e; });
  }

  /* ---------- saved & trip (trip shared with the live app) ---------- */
  function saved() { return LS.get('masar.saved', []); }
  function isSaved(id) { return saved().indexOf(id) > -1; }
  function toggleSave(id) {
    var s = saved(), i = s.indexOf(id);
    if (i > -1) s.splice(i, 1); else s.unshift(id);
    LS.set('masar.saved', s); badges();
    toast(i > -1 ? tt('أُزيل من المفضلة', 'Removed from saved') : tt('حُفظ في المفضلة', 'Saved'));
    return i === -1;
  }
  function trip() { var t = LS.get('masar.trip', null); if (!t || !Array.isArray(t.days) || !t.days.length) t = { name: '', days: [[]] }; return t; }
  function setTrip(t) { LS.set('masar.trip', t); badges(); }
  function inTrip(id) { return trip().days.some(function (d) { return d.some(function (x) { return x.type === 'place' && x.id === id; }); }); }
  function addToTrip(id, day) {
    var t = trip(); if (inTrip(id)) { toast(tt('موجود في رحلتك', 'Already in your trip')); return; }
    var d = day == null ? Math.max(0, t.days.length - 1) : day; while (t.days.length <= d) t.days.push([]);
    t.days[d].push({ type: 'place', id: id }); setTrip(t);
    toast(tt('أُضيف إلى اليوم ', 'Added to day ') + num(d + 1));
  }
  function tripCount() { return trip().days.reduce(function (n, d) { return n + d.length; }, 0); }
  function badges() {
    var n = tripCount(), b = $('[data-trip-count]'); if (b) { b.hidden = !n; b.textContent = num(n); }
    var s = $('[data-saved-count]'); if (s) s.hidden = !saved().length;
  }

  /* ---------- geo ---------- */
  function km(a, b, c, d) { var R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 2 * R * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
  var ME = null;
  function locate() {
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) return no(new Error('geo'));
      navigator.geolocation.getCurrentPosition(function (p) { ME = { lat: p.coords.latitude, lon: p.coords.longitude }; ok(ME); }, no, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    });
  }

  /* ---------- weather (Open-Meteo: free, no key, already used by the live site) ---------- */
  var WXC = {};
  var WMO = { 0: ['صحو', 'Clear', 'i-sun'], 1: ['صحو غالباً', 'Mostly clear', 'i-sun'], 2: ['غائم جزئياً', 'Partly cloudy', 'i-sun'], 3: ['غائم', 'Overcast', 'i-sun'], 45: ['ضباب', 'Fog', 'i-info'], 48: ['ضباب', 'Fog', 'i-info'], 51: ['رذاذ', 'Drizzle', 'i-info'], 61: ['مطر خفيف', 'Light rain', 'i-alert'], 63: ['مطر', 'Rain', 'i-alert'], 65: ['مطر غزير', 'Heavy rain', 'i-alert'], 80: ['زخات', 'Showers', 'i-alert'], 95: ['عواصف رعدية', 'Thunderstorm', 'i-alert'] };
  function wxText(c) { var w = WMO[c] || WMO[Math.floor(c / 10) * 10] || ['—', '—', 'i-sun']; return tt(w[0], w[1]); }
  function weather(lat, lon) {
    var k = lat.toFixed(2) + ',' + lon.toFixed(2);
    if (WXC[k]) return WXC[k];
    WXC[k] = fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=Asia%2FMuscat&forecast_days=4')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    WXC[k].catch(function () { delete WXC[k]; });
    return WXC[k];
  }

  /* ---------- toast & sheet ---------- */
  var tT = 0;
  /* toast(message, kind): kind = 'ok' (check draws itself) · 'err' (gentle shake) · undefined (info) */
  function toast(m, kind) {
    var t = $('#toast'); t.className = ''; void t.offsetWidth;
    t.innerHTML = (kind === 'ok' ? '<svg class="i i-sm tk-ok" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>' : kind === 'err' ? ic('i-alert', 'i-sm') : '') + '<span>' + esc(m) + '</span>';
    t.className = 'on' + (kind ? ' t-' + kind : '');
    if (kind === 'err' && window.MoMotion) MoMotion.shake(t);
    clearTimeout(tT); tT = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  var lastFocus = null;
  function sheet(html, label) {
    closeSheet(true); lastFocus = document.activeElement;
    var s = document.createElement('div'); s.className = 'sheet';
    s.innerHTML = '<div class="scrim" data-close></div><div class="panel" role="dialog" aria-modal="true" aria-label="' + esc(label) + '"><div class="grab" aria-hidden="true"></div>' + html + '</div>';
    $('#sheet-root').appendChild(s); document.documentElement.style.overflow = 'hidden';
    var panel = s.querySelector('.panel');
    if (window.MoMotion) MoMotion.draggable(panel, function () { setTimeout(function () { closeSheet(true); if (lastFocus) lastFocus.focus(); }, 190); });
    requestAnimationFrame(function () { s.classList.add('on'); var f = s.querySelector('button,a,input,select'); if (f) f.focus({ preventScroll: true }); });
  }
  function closeSheet(now) {
    var s = $('#sheet-root .sheet'); if (!s) return; document.documentElement.style.overflow = '';
    if (now) { s.remove(); return; } s.classList.remove('on'); s.classList.add('off'); setTimeout(function () { s.remove(); }, 220); if (lastFocus) lastFocus.focus();
  }
  function share(title, url) {
    url = url || location.href;
    if (navigator.share) navigator.share({ title: title, url: url }).then(function () { toast(tt('تمت المشاركة', 'Shared'), 'ok'); }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast(tt('تم نسخ الرابط', 'Link copied'), 'ok'); });
  }

  /* ---------- photos: cover + licensed Commons gallery ---------- */
  function photosOf(p) {
    var out = [], seen = {};
    if (p.img) { out.push({ src: p.img, cap: L(p), credit: (p.credit || '').replace(/ — ويكيميديا كومنز$/, ''), link: p.creditUrl }); var m = /FilePath\/([^?]+)/.exec(p.img); if (m) seen[decodeURIComponent(m[1]).replace(/_/g, ' ')] = 1; }
    (p.gallery || []).forEach(function (g) {
      if (!g || !g.f || seen[g.f.replace(/_/g, ' ')]) return; seen[g.f.replace(/_/g, ' ')] = 1;
      out.push({ src: 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(g.f) + '?width=1200', cap: L(g) || L(p), credit: '© ' + (g.by || '?') + ' — ' + (g.lic || ''), link: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(g.f.replace(/ /g, '_')) });
    });
    return out;
  }
  var VIEW = null;
  function openViewer(p, i, fromImg) {
    var ph = photosOf(p); if (!ph.length) return;
    closeViewer(true); lastFocus = document.activeElement;
    var v = document.createElement('div'); v.className = 'viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true'); v.setAttribute('aria-label', tt('صور ', 'Photos of ') + L(p));
    v.innerHTML = '<div class="v-top"><button type="button" class="icon-btn glass" data-v-close aria-label="' + esc(tt('إغلاق', 'Close')) + '">' + ic('i-close') + '</button><span class="v-count" aria-live="polite"></span></div>' +
      '<div class="v-track" tabindex="0">' + ph.map(function (x, k) { return '<figure class="v-slide"><img src="' + esc(img(x.src, k === i ? 1600 : 1200)) + '" alt="' + esc(x.cap) + '"' + (Math.abs(k - i) > 1 ? ' loading="lazy"' : '') + ' draggable="false"></figure>'; }).join('') + '</div>' +
      (ph.length > 1 ? '<button type="button" class="v-nav v-prev icon-btn glass" data-v-step="-1" aria-label="' + esc(tt('السابقة', 'Previous')) + '">' + ic('i-back', 'flip') + '</button><button type="button" class="v-nav v-next icon-btn glass" data-v-step="1" aria-label="' + esc(tt('التالية', 'Next')) + '">' + ic('i-back', 'flip-rtl') + '</button>' : '') +
      '<div class="v-cap"><b></b><a target="_blank" rel="noopener"></a></div>' + (ph.length > 1 ? '<div class="v-dots">' + ph.map(function () { return '<i></i>'; }).join('') + '</div>' : '');
    document.body.appendChild(v); document.documentElement.style.overflow = 'hidden';
    VIEW = { el: v, ph: ph, i: i, track: v.querySelector('.v-track'), zoom: false };
    var tr = VIEW.track; tr.scrollLeft = (lang() === 'en' ? 1 : -1) * i * tr.clientWidth;
    viewerSync(); try { history.pushState({ moViewer: 1 }, ''); } catch (e) {}
    var target = tr.children[i] && tr.children[i].querySelector('img');
    if (fromImg && window.MoMotion && !MoMotion.reduced() && target) {
      var a = fromImg.getBoundingClientRect(), b = target.getBoundingClientRect();
      var s = a.width / Math.max(1, b.width), dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
      target.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', borderRadius: '24px' }, { transform: 'none', borderRadius: '0' }], { duration: 420, easing: MoMotion.E.dune });
      v.animate([{ backgroundColor: 'rgba(8,6,7,0)' }, { backgroundColor: 'rgba(8,6,7,.96)' }], { duration: 320, easing: 'linear' });
    }
    v.querySelector('[data-v-close]').focus({ preventScroll: true });
    var raf = 0; tr.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; if (!VIEW) return; var k = Math.round(Math.abs(tr.scrollLeft) / tr.clientWidth); if (k !== VIEW.i) { VIEW.i = k; viewerSync(); } }); }, { passive: true });
    viewerGestures(v, tr);
  }
  function viewerSync() {
    if (!VIEW) return; var x = VIEW.ph[VIEW.i] || VIEW.ph[0];
    VIEW.el.querySelector('.v-count').textContent = num(VIEW.i + 1) + ' / ' + num(VIEW.ph.length);
    VIEW.el.querySelector('.v-cap b').textContent = x.cap; var a = VIEW.el.querySelector('.v-cap a'); a.textContent = x.credit; a.href = x.link || '#';
    $$('.v-dots i', VIEW.el).forEach(function (d, k) { d.classList.toggle('on', k === VIEW.i); });
  }
  function viewerStep(d) { if (!VIEW) return; var tr = VIEW.track, k = Math.max(0, Math.min(VIEW.ph.length - 1, VIEW.i + d)); tr.scrollTo({ left: (lang() === 'en' ? 1 : -1) * k * tr.clientWidth, behavior: window.MoMotion && MoMotion.reduced() ? 'auto' : 'smooth' }); }
  function viewerGestures(v, tr) {
    var sx = 0, sy = 0, dy = 0, mode = '', lastTap = 0, panX = 0, panY = 0, bx = 0, by = 0;
    v.addEventListener('pointerdown', function (e) {
      if (!VIEW || e.target.closest('button,a')) return; sx = e.clientX; sy = e.clientY; dy = 0; mode = VIEW.zoom ? 'pan' : ''; bx = panX; by = panY;
      var now = Date.now(); if (now - lastTap < 280 && e.target.tagName === 'IMG') { toggleZoom(e.target, e); lastTap = 0; return; } lastTap = now;
    });
    v.addEventListener('pointermove', function (e) {
      if (!VIEW || (!e.buttons && e.pointerType === 'mouse')) return; if (!sx && !sy) return;
      var mx = e.clientX - sx, my = e.clientY - sy;
      if (mode === 'pan') { var im = VIEW.track.children[VIEW.i].querySelector('img'); panX = bx + mx; panY = by + my; im.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(2.2)'; return; }
      if (!mode && Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx) * 1.3) mode = 'close';
      if (mode === 'close') { dy = Math.max(0, my); tr.style.transform = 'translateY(' + dy + 'px) scale(' + (1 - dy / 1800) + ')'; v.style.backgroundColor = 'rgba(8,6,7,' + Math.max(.2, .96 - dy / 500) + ')'; }
    });
    function end() {
      if (mode === 'close') { if (dy > 110) { closeViewer(false, true); } else { tr.animate([{ transform: tr.style.transform }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1.25,.36,1)' }); tr.style.transform = ''; v.style.backgroundColor = ''; } }
      sx = sy = 0; mode = '';
    }
    v.addEventListener('pointerup', end); v.addEventListener('pointercancel', end);
    function toggleZoom(im, e) {
      if (!VIEW) return;
      VIEW.zoom = !VIEW.zoom; panX = panY = 0; v.classList.toggle('is-zoom', VIEW.zoom);
      var r = im.getBoundingClientRect(); im.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
      im.style.transition = 'transform 320ms cubic-bezier(.16,1,.3,1)'; im.style.transform = VIEW.zoom ? 'scale(2.2)' : '';
      setTimeout(function () { im.style.transition = ''; }, 340);
    }
    v.addEventListener('dblclick', function (e) { if (e.target.tagName === 'IMG' && e.pointerType !== 'touch') toggleZoom(e.target, e); });
  }
  function closeViewer(now, fromGesture) {
    if (!VIEW) return; var v = VIEW.el; VIEW = null; document.documentElement.style.overflow = '';
    if (!now && history.state && history.state.moViewer) { try { history.back(); } catch (e) {} }
    if (now || !window.MoMotion || MoMotion.reduced()) { v.remove(); } else {
      v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fromGesture ? 180 : 240, easing: 'cubic-bezier(.3,0,.8,.15)', fill: 'forwards' }).finished.then(function () { v.remove(); });
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  addEventListener('popstate', function () { if (VIEW) closeViewer(true); });

  /* ---------- first visit: a short identity moment (never blocks content, shown once) ---------- */
  function intro() {
    if (LS.raw('mo-intro-v1') || (window.MoMotion && MoMotion.reduced())) { LS.set('mo-intro-v1', '1'); return; }
    LS.set('mo-intro-v1', '1');
    var o = document.createElement('div'); o.className = 'intro'; o.setAttribute('aria-hidden', 'true');
    o.innerHTML = '<svg class="intro-land" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice"><path class="ridge r1" d="M0 130 L40 96 L72 112 L118 58 L150 84 L188 40 L226 88 L262 66 L300 100 L338 74 L400 118"/><path class="ridge r2" d="M0 142 L52 120 L96 132 L140 104 L190 128 L236 110 L288 132 L340 112 L400 136"/><path class="road" d="M200 160 C 196 138, 168 132, 176 118 S 222 104, 206 92 S 184 80, 198 70"/></svg>' +
      '<div class="intro-mark"><img src="public/icons/icon-192.png" alt="" width="84" height="84"><b>مسار عُمان</b><small>MASAR OMAN</small></div>';
    document.body.appendChild(o);
    var done = false;
    function leave() { if (done) return; done = true; o.classList.add('leave'); setTimeout(function () { o.remove(); }, 650); }
    o.addEventListener('pointerdown', leave); addEventListener('keydown', leave, { once: true });
    setTimeout(leave, 2100);
  }
  /* optional three-step tour */
  var TOUR = [
    ['i-map', 'الخريطة في المنتصف', 'The map, at the centre', 'الزر الذهبي يفتح كل الوجهات على خريطة واحدة. اضغط أي علامة لترى بطاقة المكان.', 'The gold button opens every place on one map. Tap any pin to see its card.'],
    ['i-route', 'رحلتك يوماً بيوم', 'Your trip, day by day', 'أضف الأماكن إلى رحلتك، رتّبها، وشاهد مسارها يُرسم على الخريطة. تبقى محفوظة في جهازك.', 'Add places, reorder them and watch the route draw itself. It stays on your device.'],
    ['i-info', 'معلومة موثّقة فقط', 'Only verified information', 'إن لم نتحقق من معلومة نقول «غير متوفر بعد»، ويمكنك إرسال تصحيح من صفحة المكان.', 'If we have not verified something we say "not available yet", and you can send a correction.']
  ];
  function tour() {
    sheet('<h2>' + esc(tt('جولة سريعة', 'Quick tour')) + '</h2><div class="tour" dir="' + (lang() === 'en' ? 'ltr' : 'rtl') + '">' + TOUR.map(function (s, k) {
      return '<section class="tour-s"><span class="orb">' + ic(s[0]) + '</span><h3>' + esc(tt(s[1], s[2])) + '</h3><p>' + esc(tt(s[3], s[4])) + '</p><small class="muted">' + num(k + 1) + ' / ' + num(TOUR.length) + '</small></section>';
    }).join('') + '</div><div class="tour-dots">' + TOUR.map(function (_, k) { return '<i' + (k ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-primary" style="flex:1" type="button" data-tour-next>' + esc(tt('التالي', 'Next')) + '</button><button class="btn btn-ghost" type="button" data-close data-tour-done>' + esc(tt('تخطَّ', 'Skip')) + '</button></div>', tt('جولة سريعة', 'Quick tour'));
    var tr = $('.tour'); if (!tr) return;
    tr.addEventListener('scroll', function () { var k = Math.round(Math.abs(tr.scrollLeft) / tr.clientWidth); $$('.tour-dots i').forEach(function (d, j) { d.classList.toggle('on', j === k); }); var nb = $('[data-tour-next]'); if (nb) nb.textContent = k >= TOUR.length - 1 ? tt('ابدأ', 'Start') : tt('التالي', 'Next'); }, { passive: true });
  }

  /* ---------- theme & language (shared with the live site) ---------- */
  function themePref() { return LS.raw('mo-theme') || 'system'; }
  function applyTheme() {
    var p = themePref(), dark = p === 'dark' || (p === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#12161C' : '#4A2230';
  }
  function applyLang() {
    var en = lang() === 'en', h = document.documentElement;
    h.lang = lang(); h.dir = en ? 'ltr' : 'rtl';
    var nav = [['home', 'الرئيسية', 'Home'], ['explore', 'استكشف', 'Explore'], ['map', 'الخريطة', 'Map'], ['events', 'الفعاليات', 'Events'], ['trip', 'رحلتي', 'My trip'], ['saved', 'المفضلة', 'Saved']];
    nav.forEach(function (n) { $$('[data-nav="' + n[0] + '"]').forEach(function (a) { var s = a.querySelector('span'); if (s) s.textContent = tt(n[1], n[2]); else if (!a.querySelector('svg')) a.textContent = tt(n[1], n[2]); else a.setAttribute('aria-label', tt(n[1], n[2])); }); });
    $$('[data-open=sections]').forEach(function (b) { var s = b.querySelector('span'); if (s) s.textContent = tt('المزيد', 'More'); else b.setAttribute('aria-label', tt('كل الأقسام', 'All sections')); });
    footer();
    $('.skip').textContent = tt('تخطَّ إلى المحتوى', 'Skip to content');
    $('[data-open=settings]').setAttribute('aria-label', tt('الإعدادات', 'Settings'));
    $('#dock').setAttribute('aria-label', tt('التنقل السريع', 'Quick navigation'));
  }
  function settings() {
    var p = themePref();
    sheet('<h2>' + esc(tt('الإعدادات', 'Settings')) + '</h2>' +
      '<div class="field"><span>' + esc(tt('المظهر', 'Appearance')) + '</span><div class="seg" role="group">' +
      [['light', 'i-sun', 'نهاري', 'Light'], ['dark', 'i-moon', 'ليلي', 'Dark'], ['system', 'i-settings', 'تلقائي', 'Auto']].map(function (o) { return '<button type="button" data-theme-set="' + o[0] + '" aria-pressed="' + (p === o[0]) + '">' + ic(o[1], 'i-sm') + esc(tt(o[2], o[3])) + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><span>' + esc(tt('اللغة', 'Language')) + '</span><div class="seg" role="group"><button type="button" data-lang-set="ar" aria-pressed="' + (lang() === 'ar') + '">العربية</button><button type="button" data-lang-set="en" aria-pressed="' + (lang() === 'en') + '">English</button></div></div>' +
      '<div class="field"><span>' + esc(tt('الحركة والتأثيرات', 'Motion & effects')) + '</span><div class="seg" role="group">' +
      (function () { var mp = window.MoMotion ? MoMotion.pref() : 'auto'; return [['full', 'كاملة', 'Full'], ['reduce', 'مخففة', 'Reduced'], ['auto', 'حسب الجهاز', 'Device']].map(function (o) { return '<button type="button" data-motion-set="' + o[0] + '" aria-pressed="' + (mp === o[0]) + '">' + esc(tt(o[1], o[2])) + '</button>'; }).join(''); })() + '</div></div>' +
      '<div class="note">' + ic('i-info') + '<span>' + esc(tt('المظهر واللغة ورحلتك محفوظة في جهازك فقط، ومشتركة مع الواجهة الكلاسيكية.', 'Appearance, language and your trip are stored on this device only, and shared with the classic interface.')) + '</span></div>' +
      '<div style="margin-top:16px;display:grid;gap:8px"><button class="btn btn-ghost btn-block" type="button" data-tour>' + esc(tt('الجولة التعريفية', 'Quick tour')) + '</button><a class="btn btn-ghost btn-block" href="#/system" data-close>' + esc(tt('نظام التصميم «ميراث»', 'The «Mirath» design system')) + '</a><button class="btn btn-ghost btn-block" type="button" data-close>' + esc(tt('إغلاق', 'Close')) + '</button></div>', tt('الإعدادات', 'Settings'));
  }

  /* ---------- all sections (migrated ones open here, the rest in classic.html) ---------- */
  var SECTIONS = [
    ['استكشف أكثر', 'Explore more', [['#/saved', 'المفضلة', 'Saved'], ['#/events', 'الفعاليات والمهرجانات', 'Events & festivals'], ['classic.html#reserves', 'المحميات الطبيعية', 'Nature reserves'], ['classic.html#adventures', 'المغامرات', 'Adventures'], ['classic.html#trails', 'المسارات الجبلية', 'Mountain trails'], ['classic.html#map', 'خريطة المحميات والمسارات', 'Reserves & trails map'], ['classic.html#governorates', 'المحافظات', 'Governorates'], ['classic.html#heritage', 'التراث', 'Heritage'], ['classic.html#caravans', 'الكرفانات والتخييم', 'Caravans & camping']]],
    ['على الطريق', 'On the road', [['classic.html#explore', 'خريطة الخدمات', 'Services map'], ['classic.html#hotels', 'الفنادق والإقامة', 'Hotels & stays'], ['classic.html#road', 'خدمات الطريق', 'Road services'], ['classic.html#mosques', 'المساجد', 'Mosques'], ['classic.html#toilets', 'دورات المياه', 'Toilets'], ['classic.html#access', 'حالة الطرق والتنبيهات الجوية', 'Roads & weather warnings'], ['classic.html#safety', 'السلامة والطوارئ', 'Safety & emergencies']]],
    ['أدوات وخدمات', 'Tools & services', [['classic.html#tools', 'أدوات الرحلة: الوقود والميزانية', 'Trip tools: fuel & budget'], ['classic.html#operators', 'الفرق والشركات', 'Teams & operators'], ['classic.html#join', 'أضف نشاطك السياحي', 'List your business'], ['classic.html#report', 'أبلغ عن معلومة خاطئة', 'Report wrong information']]],
    ['عن المنصة', 'About', [['classic.html#about', 'عن مسار عُمان', 'About Masar Oman'], ['classic.html#credits', 'المصادر والصور', 'Sources & photos'], ['legal.html', 'الخصوصية والشروط', 'Privacy & terms'], ['places/index.html', 'دليل الأماكن (صفحات ثابتة)', 'Places directory (static pages)']]]
  ];
  function sections() {
    sheet('<h2>' + esc(tt('كل الأقسام', 'All sections')) + '</h2>' + SECTIONS.map(function (g) {
      return '<p class="eyebrow" style="margin:18px 0 10px">' + esc(tt(g[0], g[1])) + '</p><ul class="sec-links">' + g[2].map(function (l) { return '<li><a href="' + l[0] + '" data-close>' + esc(tt(l[1], l[2])) + '</a></li>'; }).join('') + '</ul>';
    }).join('') + '<button class="btn btn-ghost btn-block" type="button" data-close style="margin-top:18px">' + esc(tt('إغلاق', 'Close')) + '</button>', tt('كل الأقسام', 'All sections'));
  }
  function footer() {
    var f = $('#site-footer'); if (!f) return;
    f.innerHTML = '<div class="wrap"><div class="ft-brand"><b>' + esc(tt('مسار عُمان', 'Masar Oman')) + '</b><span>' + esc(tt('دليل مستقل للسفر والمغامرة في سلطنة عُمان. نعرض المعلومة الموثّقة أو نقول إنها غير متوفرة.', 'An independent travel and adventure guide to Oman. We show verified information, or say it is not available.')) + '</span></div>' +
      '<nav aria-label="' + esc(tt('روابط', 'Links')) + '">' + [['classic.html#about', 'عن مسار عُمان', 'About'], ['classic.html#credits', 'المصادر', 'Sources'], ['classic.html#report', 'أبلغ عن خطأ', 'Report an error'], ['legal.html', 'الخصوصية والشروط', 'Privacy & terms'], ['classic.html', 'الواجهة الكلاسيكية', 'Classic interface']].map(function (l) { return '<a href="' + l[0] + '">' + esc(tt(l[1], l[2])) + '</a>'; }).join('') + '</nav>' +
      '<small>© 2026 ' + esc(tt('مسار عُمان', 'Masar Oman')) + ' · ' + esc(tt('الإصدار ', 'Version ')) + '2.0.0 · ' + esc(tt('صور الأماكن من ويكيميديا كومنز بتراخيصها المذكورة', 'Place photos from Wikimedia Commons under the licences shown')) + '</small></div>';
  }

  /* ---------- shared pieces ---------- */
  function dcard(p, wide) {
    var c = catOf(p), fav = isSaved(p.id);
    return '<a class="dcard' + (wide ? ' wide' : '') + '" href="#/place/' + p.id + '">' +
      (p.img ? '<img src="' + esc(img(p.img, wide ? 900 : 560)) + '" alt="" loading="lazy" decoding="async">' : '<span class="noimg">' + ic(glyphOf(p)) + '</span>') +
      '<span class="type">' + esc(L(p.type)) + '</span>' +
      '<button type="button" class="fav" data-fav="' + p.id + '" aria-pressed="' + fav + '" aria-label="' + esc(tt('حفظ ', 'Save ') + L(p)) + '">' + ic('i-heart') + '</button>' +
      '<span class="meta"><h3>' + esc(L(p)) + '</h3>' + (lang() === 'ar' && p.en ? '<span class="en" lang="en">' + esc(p.en) + '</span>' : '') +
      '<span class="loc">' + ic('i-pin', 'i-xs') + esc(L(p.gov)) + (ME ? ' · ' + num(km(ME.lat, ME.lon, p.lat, p.lon)) + ' ' + tt('كم', 'km') : '') + '</span></span></a>';
  }
  function empty(icon, h, p, cta) { return '<div class="empty"><span class="orb">' + ic(icon) + '</span><h3>' + esc(h) + '</h3><p>' + esc(p) + '</p>' + (cta || '') + '</div>'; }
  function evDate(e) { var d = new Date(e.s + 'T00:00:00'); return '<span class="ev-date"><b>' + num(d.getDate()) + '</b><small>' + d.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ar-OM', { month: 'short' }) + '</small></span>'; }
  function today() { var d = new Date(); return d.toISOString().slice(0, 10); }
  function upcoming(n) { var t = today(); return DB.events.filter(function (e) { return e.e >= t; }).slice(0, n || 99); }
  function evRow(e) {
    var t = today(), now = e.s <= t && e.e >= t;
    return '<a class="ev" href="classic.html#event-' + esc(e.id) + '">' + evDate(e) + '<div><h3>' + esc(L(e)) + '</h3><p>' + (now ? '<span class="now-pill">' + esc(tt('يحدث الآن', 'Happening now')) + '</span> · ' : '') + esc(L(e.venue)) + ' · ' + esc(govName(e.gov)) + (e.t ? ' · ' + esc(e.t) : '') + '</p></div></a>';
  }
  function greeting() { var h = new Date().getHours(); return h < 12 ? tt('صباح الخير', 'Good morning') : h < 18 ? tt('مساء النور', 'Good afternoon') : tt('مساء الخير', 'Good evening'); }

  /* =========================================================
     VIEWS
     ========================================================= */
  var V = {};
  V.home = function () {
    var withImg = DB.places.filter(function (p) { return p.img; });
    var pick = ['jebel-shams-balcony-walk', 'wadi-shab', 'nizwa-fort', 'wahiba-sands', 'misfat-al-abriyeen', 'ras-al-jinz-turtle-reserve', 'bahla-fort-unesco', 'wadi-bani-khalid', 'al-hoota-cave', 'mutrah-souq-corniche']
      .map(function (id) { return DB.byId[id]; }).filter(function (p) { return p && p.img; });
    if (pick.length < 6) pick = pick.concat(withImg.filter(function (p) { return pick.indexOf(p) < 0; }).slice(0, 8 - pick.length));
    var t = trip(), n = tripCount(), ev = upcoming(4), next = ev[0];
    var h = '<div class="wrap view-in">';
    h += '<section class="hero" aria-labelledby="hero-h"><img src="public/images/hero/jebel-shams-1920.webp" srcset="public/images/hero/jebel-shams-1280.webp 1280w, public/images/hero/jebel-shams-1920.webp 1920w" sizes="100vw" alt="' + esc(tt('وادي النخر من جبل شمس', 'Wadi Nakhr from Jebel Shams')) + '" fetchpriority="high">' +
      '<span class="hero-credit">© albinfo — CC BY-SA 4.0 · <a href="https://commons.wikimedia.org/wiki/File:Jebel_Shams_Canyon_1.jpg" rel="noopener" target="_blank">Commons</a></span>' +
      '<div class="hero-in"><p class="eyebrow">' + esc(greeting()) + '</p><h1 id="hero-h">' + esc(tt('اكتشف عُمان', 'Discover Oman')) + '<span class="serif">' + esc(tt('من القمم إلى الشواطئ', 'from summits to shores')) + '</span></h1>' +
      '<p>' + esc(tt(num(DB.places.length) + ' وجهة موثّقة بالإحداثيات والصور المرخّصة، والفعاليات الرسمية، ومخطط رحلة يحفظ كل شيء على جهازك.', num(DB.places.length) + ' places with verified coordinates and licensed photos, official events, and a trip planner that keeps everything on your device.')) + '</p>' +
      '<form class="search" role="search" data-search><label class="vh" for="q">' + esc(tt('ابحث', 'Search')) + '</label>' + ic('i-search') + '<input id="q" name="q" type="search" autocomplete="off" placeholder="' + esc(tt('قلعة، وادٍ، شاطئ، محافظة…', 'Fort, wadi, beach, governorate…')) + '"><button class="icon-btn" aria-label="' + esc(tt('ابحث', 'Search')) + '">' + ic('i-back', 'flip') + '</button></form></div></section>';
    if (!LS.raw('mo-tour-v1')) h += '<div class="tour-banner card"><span class="orb">' + ic('i-compass') + '</span><div><b>' + esc(tt('جديد في مسار عُمان؟', 'New to Masar Oman?')) + '</b><span>' + esc(tt('جولة في ثلاث خطوات، أقل من دقيقة.', 'A three-step tour, under a minute.')) + '</span></div><button class="btn btn-primary btn-sm" type="button" data-tour>' + esc(tt('ابدأ الجولة', 'Take the tour')) + '</button><button class="icon-btn" type="button" data-tour-dismiss aria-label="' + esc(tt('إخفاء', 'Dismiss')) + '">' + ic('i-close', 'i-sm') + '</button></div>';
    h += '<section class="sec" aria-label="' + esc(tt('الأقسام', 'Categories')) + '"><div class="chips">' + CAT.map(function (c) { return '<a class="chip" href="#/explore?cat=' + c[0] + '">' + ic(c[1]) + esc(tt(c[4], c[5])) + '</a>'; }).join('') + '</div></section>';
    h += '<section class="sec"><div class="bento">' +
      '<a class="tile dark" href="#/trip">' + ic('i-route') + '<div><b data-count="' + n + '">' + num(n) + '</b><span>' + esc(n ? tt('محطات في رحلتك · ', 'stops in your trip · ') + num(t.days.length) + tt(' أيام', ' days') : tt('ابدأ رحلتك الأولى', 'Start your first trip')) + '</span></div></a>' +
      '<div class="tile" data-wx-home>' + ic('i-sun') + '<div><b class="wx-temp skel" style="width:70px;height:36px">&nbsp;</b><span>' + esc(tt('مسقط الآن', 'Muscat now')) + '</span></div></div>' +
      (next ? '<a class="tile" href="#/events">' + ic('i-cal') + '<div><span class="serif">' + esc(tt('الفعالية القادمة', 'Next event')) + '</span><b style="font-size:var(--fs-md);line-height:1.4;margin-top:4px">' + esc(L(next)) + '</b></div></a>' : '') +
      '<a class="tile photo" href="#/map"><img src="' + esc(img((DB.byId['misfat-al-abriyeen'] || pick[0]).img, 600)) + '" alt="" loading="lazy">' + ic('i-map') + '<div><b style="font-size:var(--fs-lg)">' + esc(tt('الخريطة', 'The map')) + '</b><span>' + esc(tt('كل الوجهات بنظرة واحدة', 'Every place at a glance')) + '</span></div></a>' +
      '</div></section>';
    h += '<section class="sec"><div class="sec-head"><div><h2>' + esc(tt('وجهات تستحق الرحلة', 'Worth the journey')) + '</h2><p>' + esc(tt('مختارات من أشهر معالم عُمان', 'A selection of Oman\'s best-known sights')) + '</p></div><a class="link" href="#/explore">' + esc(tt('عرض الكل', 'See all')) + '</a></div><div class="rail">' + pick.map(function (p) { return dcard(p); }).join('') + '</div></section>';
    h += '<section class="sec"><div class="sec-head"><div><h2>' + esc(tt('قريب منك', 'Near you')) + '</h2><p>' + esc(tt('نستخدم موقعك مرة واحدة على جهازك ولا نرسله لأي جهة', 'Your location is used once, on your device, and never sent anywhere')) + '</p></div></div><div data-near>' +
      (ME ? '' : '<button class="btn btn-ghost" type="button" data-near-btn>' + ic('i-locate') + esc(tt('اعرض الأماكن القريبة مني', 'Show places near me')) + '</button>') + '</div></section>';
    if (ev.length) h += '<section class="sec"><div class="sec-head"><div><h2>' + esc(tt('الفعاليات والمواسم', 'Events & seasons')) + '</h2><p>' + esc(tt('من التقويم الرسمي لـ Experience Oman', 'From the official Experience Oman calendar')) + '</p></div><a class="link" href="#/events">' + esc(tt('التقويم', 'Calendar')) + '</a></div><div class="ev-list">' + ev.map(evRow).join('') + '</div></section>';
    h += '<section class="sec"><div class="sec-head"><div><h2>' + esc(tt('استكشف المحافظات', 'Explore the governorates')) + '</h2></div></div><div class="gov-grid">' + GOV.map(function (g) {
      var c = DB.places.filter(function (p) { return p.gov && p.gov.ar === g[1]; }).length;
      return '<a class="gov" href="#/explore?gov=' + encodeURIComponent(g[1]) + '"><b>' + esc(tt(g[1], g[2])) + '</b><span>' + num(c) + ' ' + esc(tt('وجهة', 'places')) + '</span></a>';
    }).join('') + '</div></section>';
    h += '<section class="sec"><div class="card" style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between"><div><h2 style="margin:0">' + esc(tt('خدمات الطريق', 'Road services')) + '</h2><p class="muted" style="margin:4px 0 0">' + esc(tt('الوقود، الشواحن، المساجد، دورات المياه وحالة الطرق — خريطة الخدمات الكاملة', 'Fuel, EV chargers, mosques, toilets and road status — the full services map')) + '</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary btn-sm" href="classic.html#explore">' + esc(tt('خريطة الخدمات', 'Services map')) + '</a><a class="btn btn-ghost btn-sm" href="classic.html#access">' + esc(tt('حالة الطرق', 'Road status')) + '</a><a class="btn btn-ghost btn-sm" href="classic.html#tools">' + esc(tt('حاسبة الوقود', 'Fuel calculator')) + '</a></div></div></section>';
    return h + '</div>';
  };
  V.home.after = function () {
    weather(23.588, 58.383).then(function (w) {
      var el = $('[data-wx-home]'); if (!el) return;
      el.innerHTML = ic('i-sun') + '<div><b class="wx-temp">' + num(w.current.temperature_2m) + '°</b><span>' + esc(tt('مسقط الآن · ', 'Muscat now · ') + wxText(w.current.weather_code)) + '</span></div>';
    }).catch(function () { var el = $('[data-wx-home]'); if (el) el.innerHTML = ic('i-sun') + '<div><b style="font-size:var(--fs-md)">' + esc(tt('الطقس غير متاح الآن', 'Weather unavailable')) + '</b><span>' + esc(tt('تحقق من اتصالك', 'Check your connection')) + '</span></div>'; });
    if (ME) nearInto();
  };
  function nearInto() {
    var box = $('[data-near]'); if (!box || !ME) return;
    var list = DB.places.slice().sort(function (a, b) { return km(ME.lat, ME.lon, a.lat, a.lon) - km(ME.lat, ME.lon, b.lat, b.lon); }).slice(0, 8);
    box.innerHTML = '<div class="rail">' + list.map(function (p) { return dcard(p); }).join('') + '</div>';
  }

  V.explore = function (q) {
    var cat = q.cat || '', gov = q.gov || '', s = (q.q || '').trim(), sort = q.sort || '';
    var list = DB.places.filter(function (p) {
      if (cat && catOf(p)[0] !== cat) return false;
      if (gov && (!p.gov || p.gov.ar !== gov)) return false;
      if (q.family && p.family !== 'نعم') return false;
      if (s) { var hay = [p.ar, p.en, p.type && p.type.ar, p.type && p.type.en, p.gov && p.gov.ar, p.gov && p.gov.en].join(' ').toLowerCase(); if (hay.indexOf(s.toLowerCase()) < 0) return false; }
      return true;
    });
    if (sort === 'near' && ME) list.sort(function (a, b) { return km(ME.lat, ME.lon, a.lat, a.lon) - km(ME.lat, ME.lon, b.lat, b.lon); });
    else list.sort(function (a, b) { return (b.img ? 1 : 0) - (a.img ? 1 : 0); });
    var h = '<div class="wrap view-in"><header class="page-head"><p class="eyebrow">' + esc(tt('دليل الوجهات', 'Places guide')) + '</p><h1>' + esc(tt('استكشف عُمان', 'Explore Oman')) + '</h1><p>' + esc(tt('ابحث وصفِّ حسب النوع والمحافظة وملاءمة العائلات.', 'Search and filter by type, governorate and family suitability.')) + '</p></header>';
    h += '<div class="toolbar"><form class="search" role="search" data-search style="box-shadow:var(--sh-1)">' + ic('i-search') + '<label class="vh" for="q2">' + esc(tt('ابحث', 'Search')) + '</label><input id="q2" name="q" type="search" value="' + esc(s) + '" placeholder="' + esc(tt('ابحث بالاسم أو النوع أو المحافظة', 'Search by name, type or governorate')) + '" autocomplete="off"></form>' +
      '<div class="chips"><button class="chip" type="button" data-q="cat=" aria-pressed="' + !cat + '">' + esc(tt('الكل', 'All')) + '</button>' + CAT.map(function (c) { return '<button class="chip" type="button" data-q="cat=' + c[0] + '" aria-pressed="' + (cat === c[0]) + '">' + ic(c[1]) + esc(tt(c[4], c[5])) + '</button>'; }).join('') + '</div>' +
      '<div class="chips"><select class="select" data-gov aria-label="' + esc(tt('المحافظة', 'Governorate')) + '"><option value="">' + esc(tt('كل المحافظات', 'All governorates')) + '</option>' + GOV.map(function (g) { return '<option value="' + esc(g[1]) + '"' + (gov === g[1] ? ' selected' : '') + '>' + esc(tt(g[1], g[2])) + '</option>'; }).join('') + '</select>' +
      '<button class="chip" type="button" data-q="family=' + (q.family ? '' : '1') + '" aria-pressed="' + !!q.family + '">' + ic('i-family') + esc(tt('مناسب للعائلات', 'Family-friendly')) + '</button>' +
      '<button class="chip" type="button" data-sort-near aria-pressed="' + (sort === 'near') + '">' + ic('i-locate') + esc(tt('الأقرب إليّ', 'Nearest to me')) + '</button></div></div>';
    h += '<div class="result-line"><span>' + esc(num(list.length) + tt(' وجهة', ' places')) + '</span><a class="link" href="#/map' + (cat ? '?cat=' + cat : '') + '">' + esc(tt('عرض على الخريطة', 'Show on map')) + '</a></div>';
    h += list.length ? '<div class="grid">' + list.map(function (p) { return dcard(p); }).join('') + '</div>' : empty('i-search', tt('لا نتائج مطابقة', 'No matching places'), tt('جرّب كلمة أخرى أو أزل أحد الفلاتر.', 'Try another word or remove a filter.'), '<a class="btn btn-ghost" href="#/explore">' + esc(tt('مسح الفلاتر', 'Clear filters')) + '</a>');
    return h + '</div>';
  };

  /* ---------- map ---------- */
  var MAP = null, CL = null, MK = {}, BASE = null, SEL = null;
  var BASES = {
    light: ['Canvas/World_Light_Gray_Base', 'Esri, HERE, Garmin, © OpenStreetMap contributors'],
    dark: ['Canvas/World_Dark_Gray_Base', 'Esri, HERE, Garmin, © OpenStreetMap contributors'],
    street: ['World_Street_Map', 'Esri, HERE, Garmin, USGS, © OpenStreetMap contributors'],
    sat: ['World_Imagery', 'Esri, Maxar, Earthstar Geographics'],
    topo: ['World_Topo_Map', 'Esri, HERE, Garmin, USGS, © OpenStreetMap contributors']
  };
  function baseKey() { var b = LS.raw('mo2-map-base') || 'auto'; return b === 'auto' ? (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light') : b; }
  V.map = function (q) {
    var cat = q.cat || '';
    return '<div class="mapview view-in"><div id="pmap" role="region" aria-label="' + esc(tt('خريطة الوجهات', 'Places map')) + '"></div>' +
      '<div class="map-top"><form class="search" role="search" data-map-search>' + ic('i-search') + '<label class="vh" for="mq">' + esc(tt('ابحث في الخريطة', 'Search the map')) + '</label><input id="mq" name="q" type="search" list="mq-list" placeholder="' + esc(tt('ابحث عن وجهة…', 'Find a place…')) + '" autocomplete="off"><datalist id="mq-list">' + DB.places.map(function (p) { return '<option value="' + esc(L(p)) + '">'; }).join('') + '</datalist></form>' +
      '<button class="icon-btn" type="button" data-layers aria-label="' + esc(tt('نمط الخريطة', 'Map style')) + '" style="width:50px;height:50px;background:var(--ink);color:var(--bg);border:0">' + ic('i-layers') + '</button></div>' +
      '<div class="map-chips"><div class="chips"><button class="chip" type="button" data-mcat="" aria-pressed="' + !cat + '">' + esc(tt('الكل', 'All')) + '</button>' + CAT.map(function (c) { return '<button class="chip" type="button" data-mcat="' + c[0] + '" aria-pressed="' + (cat === c[0]) + '" style="--dot:var(' + c[2] + ')">' + ic(c[1]) + esc(tt(c[4], c[5])) + '</button>'; }).join('') + '</div></div>' +
      '<div class="map-side"><button class="icon-btn" type="button" data-locate aria-label="' + esc(tt('موقعي', 'My location')) + '">' + ic('i-locate') + '</button></div>' +
      '<div class="map-count" data-map-count></div><div data-mcard></div></div>';
  };
  function pinIcon(p, on, still) {
    var c = catOf(p), d = still ? '' : ';--pd:' + Math.round(Math.random() * 220) + 'ms';
    return L_.divIcon({ className: 'mo-pin' + (still ? ' still' : ''), iconSize: [34, 34], iconAnchor: [17, 34], html: '<span class="pin' + (on ? ' on' : '') + '" style="--c:var(' + c[2] + ')' + d + '">' + ic(glyphOf(p)) + '</span>' });
  }
  var L_ = null;
  V.map.after = function (q) {
    if (!window.L) { $('#pmap').innerHTML = '<div class="wrap" style="padding-top:140px">' + empty('i-map', tt('تعذّر تحميل الخريطة', 'The map could not load'), tt('تحقق من اتصالك بالإنترنت ثم أعد المحاولة.', 'Check your connection and try again.'), '<button class="btn btn-primary" type="button" data-reload>' + esc(tt('إعادة المحاولة', 'Try again')) + '</button>') + '</div>'; return; }
    L_ = window.L;
    MAP = L_.map('pmap', { zoomControl: false, attributionControl: true, minZoom: 5, maxBounds: [[12, 46], [30, 66]], maxBoundsViscosity: .8, zoomSnap: .25, zoomDelta: .5, wheelPxPerZoomLevel: 90, wheelDebounceTime: 30, inertia: true, inertiaDeceleration: 2600, easeLinearity: .2, bounceAtZoomLimits: false, zoomAnimation: true, markerZoomAnimation: true });
    MAP.fitBounds([[16.7, 52.5], [26.4, 59.8]], { padding: [10, 10] });
    L_.control.zoom({ position: lang() === 'en' ? 'bottomright' : 'bottomleft' }).addTo(MAP);
    setBase(baseKey());
    CL = L_.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 48, chunkedLoading: true,
      iconCreateFunction: function (cl) { return L_.divIcon({ className: 'marker-cluster mo-cl', iconSize: [40, 40], html: '<div>' + num(cl.getChildCount()) + '</div>' }); } });
    MK = {};
    DB.places.forEach(function (p) {
      var m = L_.marker([p.lat, p.lon], { icon: pinIcon(p), title: L(p), keyboard: true, riseOnHover: true });
      m.on('click', function () { select(p.id, true); }); MK[p.id] = m;
    });
    MAP.addLayer(CL); filterMap(q.cat || '');
    if (q.id && DB.byId[q.id]) setTimeout(function () { select(q.id, true, 12); }, 200);
    MAP.on('click', function () { select(null); });
  };
  function setBase(k) {
    if (!MAP) return; if (BASE) MAP.removeLayer(BASE);
    var b = BASES[k] || BASES.light, canvas = k === 'light' || k === 'dark', u = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
    var tl = L_.tileLayer(u + b[0] + '/MapServer/tile/{z}/{y}/{x}', { maxZoom: canvas ? 16 : 18, attribution: 'Tiles © ' + b[1] }), mv = $('.mapview');
    if (mv) tl.on('loading', function () { mv.classList.add('is-loading'); }).on('load', function () { mv.classList.remove('is-loading'); });
    BASE = L_.layerGroup([tl]);
    if (canvas) BASE.addLayer(L_.tileLayer(u + b[0].replace('_Base', '_Reference') + '/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, pane: 'overlayPane' }));
    BASE.addTo(MAP);
  }
  function filterMap(cat) {
    if (!CL) return; CL.clearLayers();
    var ms = DB.places.filter(function (p) { return !cat || catOf(p)[0] === cat; }).map(function (p) { return MK[p.id]; });
    CL.addLayers(ms);
    var c = $('[data-map-count]'); if (c) c.textContent = tt('تم العثور على ', 'Found ') + num(ms.length) + tt(' وجهة', ' places');
    $$('[data-mcat]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mcat') === cat); });
  }
  function select(id, fly, z) {
    if (SEL && MK[SEL]) MK[SEL].setIcon(pinIcon(DB.byId[SEL], false, true));
    SEL = id; var box = $('[data-mcard]'); if (!box) return;
    if (!id) { var old = box.querySelector('.mcard'); if (old && window.MoMotion && !MoMotion.reduced()) { old.classList.add('out'); setTimeout(function () { if (!SEL) box.innerHTML = ''; }, 200); } else box.innerHTML = ''; return; }
    var p = DB.byId[id], m = MK[id]; m.setIcon(pinIcon(p, true, true));
    if (fly) CL.zoomToShowLayer(m, function () { MAP.flyTo([p.lat, p.lon], Math.max(MAP.getZoom(), z || 10), { duration: 1.1, easeLinearity: .18 }); });
    var dist = ME ? ' · ' + num(km(ME.lat, ME.lon, p.lat, p.lon)) + ' ' + tt('كم (خط مستقيم)', 'km (straight line)') : '';
    box.innerHTML = '<article class="mcard" aria-label="' + esc(L(p)) + '"><div class="ph">' + (p.img ? '<img src="' + esc(img(p.img, 360)) + '" alt="">' : '<span class="dcard"><span class="noimg">' + ic(glyphOf(p)) + '</span></span>') +
      '<button type="button" class="fav" data-fav="' + p.id + '" aria-pressed="' + isSaved(p.id) + '" aria-label="' + esc(tt('حفظ', 'Save')) + '">' + ic('i-heart') + '</button></div>' +
      '<div class="bd"><span class="kind">' + esc(L(p.type)) + '</span><h3>' + esc(L(p)) + '</h3><span class="muted" style="font-size:var(--fs-xs)">' + esc(L(p.gov)) + dist + '</span>' +
      '<div class="row"><button class="btn btn-primary btn-sm" type="button" data-add="' + p.id + '">' + ic(inTrip(p.id) ? 'i-check' : 'i-plus', 'i-sm') + esc(inTrip(p.id) ? tt('في رحلتك', 'In trip') : tt('أضف للرحلة', 'Add to trip')) + '</button><a class="btn btn-ghost btn-sm" href="#/place/' + p.id + '">' + esc(tt('التفاصيل', 'Details')) + '</a></div></div>' +
      '<button class="x" type="button" data-unselect aria-label="' + esc(tt('إغلاق', 'Close')) + '">' + ic('i-close') + '</button></article>';
  }
  function layersSheet() {
    var cur = LS.raw('mo2-map-base') || 'auto';
    sheet('<h2>' + esc(tt('نمط الخريطة', 'Map style')) + '</h2><div class="opt">' + [['auto', 'هادئ (حسب المظهر)', 'Calm (follows theme)'], ['street', 'شوارع', 'Streets'], ['topo', 'تضاريس', 'Terrain'], ['sat', 'قمر صناعي', 'Satellite']].map(function (o) {
      return '<button class="chip" type="button" data-base="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + esc(tt(o[1], o[2])) + '</button>';
    }).join('') + '</div><p class="muted" style="font-size:var(--fs-xs);margin-top:14px">' + esc(tt('خرائط Esri المستخدمة في مسار عُمان. لا تُحفظ البلاطات على جهازك.', 'Esri maps, as used across Masar Oman. Tiles are not stored on your device.')) + '</p>', tt('نمط الخريطة', 'Map style'));
  }

  /* ---------- place ---------- */
  V.place = function (q, id) {
    var p = DB.byId[id];
    if (!p && id) { location.replace('classic.html#place-' + id); return ''; }
    if (!p) return '<div class="wrap" style="padding-top:60px">' + empty('i-pin', tt('الوجهة غير موجودة', 'Place not found'), tt('ربما تغيّر الرابط.', 'The link may have changed.'), '<a class="btn btn-primary" href="#/explore">' + esc(tt('تصفح الوجهات', 'Browse places')) + '</a>') + '</div>';
    var fam = p.family === 'نعم', near = (p.near || []).map(function (n) { return DB.byId[n[0]] ? [DB.byId[n[0]], n[1]] : null; }).filter(Boolean);
    var NA = '<dd class="na">' + esc(tt('غير متوفر بعد', 'Not available yet')) + '</dd>';
    var h = '<article class="view-in"><div class="pl-hero">' + (p.img ? '<img src="' + esc(img(p.img, 1600)) + '" srcset="' + esc(img(p.img, 800)) + ' 800w, ' + esc(img(p.img, 1600)) + ' 1600w" sizes="100vw" alt="' + esc(L(p)) + '" fetchpriority="high">' : '<span class="dcard" style="position:absolute;inset:0;border-radius:0"><span class="noimg">' + ic(glyphOf(p)) + '</span></span>') +
      '<div class="bar"><button class="icon-btn glass" type="button" data-back aria-label="' + esc(tt('رجوع', 'Back')) + '">' + ic('i-back', lang() === 'en' ? 'flip' : '') + '</button><div>' +
      '<button class="icon-btn glass" type="button" data-share-place aria-label="' + esc(tt('مشاركة', 'Share')) + '">' + ic('i-share') + '</button>' +
      '<button class="icon-btn glass fav" style="position:static" type="button" data-fav="' + p.id + '" aria-pressed="' + isSaved(p.id) + '" aria-label="' + esc(tt('حفظ', 'Save')) + '">' + ic('i-heart') + '</button></div></div>' +
      (p.credit ? '<a class="credit" href="' + esc(p.creditUrl) + '" target="_blank" rel="noopener">' + esc(p.credit.replace(/ — ويكيميديا كومنز$/, '')) + '</a>' : '') +
      (p.img ? '<button type="button" class="ph-count" data-viewer="0" aria-label="' + esc(tt('عرض الصور بملء الشاشة', 'View photos full screen')) + '">' + ic('i-grid', 'i-xs') + num(photosOf(p).length) + '</button>' : '') + '</div>';
    h += '<div class="pl-body"><div class="wrap"><div class="pl-title"><div><span class="tag">' + ic(glyphOf(p), 'i-xs') + esc(L(p.type)) + '</span><h1 style="margin-top:10px">' + esc(L(p)) + '</h1>' + (lang() === 'ar' && p.en ? '<span class="en" lang="en">' + esc(p.en) + '</span>' : '') +
      '<div class="pl-loc">' + ic('i-pin', 'i-sm') + esc(L(p.gov)) + tt('، سلطنة عُمان', ', Sultanate of Oman') + '</div></div></div>';
    h += p.desc ? '<p class="pl-lead">' + esc(L(p.desc)) + '</p>' : '<p class="pl-lead na">' + esc(tt('لم نكتب وصفاً موثّقاً لهذه الوجهة بعد. المعلومات أدناه من بيانات مسار عُمان المنشورة.', 'We have not written a verified description of this place yet. The details below come from Masar Oman\'s published data.')) + '</p>';
    h += '<div class="facts"><div>' + ic('i-car') + '<b>' + esc(L(p.access) || '—') + '</b><small>' + esc(tt('الوصول', 'Access')) + '</small></div><div>' + ic('i-family') + '<b>' + esc(p.family ? (fam ? tt('نعم', 'Yes') : tt('بحذر', 'With care')) : '—') + '</b><small>' + esc(tt('للعائلات', 'Families')) + '</small></div><div>' + ic('i-guide') + '<b>' + esc(L(p.guide) || tt('غير مطلوب', 'Not required')) + '</b><small>' + esc(tt('المرشد', 'Guide')) + '</small></div></div>';
    var ph = photosOf(p);
    if (ph.length > 1) h += '<section class="gal" aria-label="' + esc(tt('معرض الصور', 'Photo gallery')) + '"><div class="sec-head"><div><h2>' + esc(tt('الصور', 'Photos')) + '</h2><p>' + esc(num(ph.length) + tt(' صورة مرخّصة من ويكيميديا كومنز', ' licensed photos from Wikimedia Commons')) + '</p></div></div><div class="rail gal-rail">' + ph.map(function (x, k) { return '<button type="button" class="gal-t" data-viewer="' + k + '" aria-label="' + esc(x.cap + ' — ' + (k + 1) + '/' + ph.length) + '"><img src="' + esc(img(x.src, 420)) + '" alt="" loading="lazy" decoding="async"></button>'; }).join('') + '</div></section>';
    h += '<div class="pl-cols"><div style="display:grid;gap:var(--s-5)">';
    h += '<section class="card"><button class="collapse-h" type="button" data-collapse aria-expanded="true" aria-controls="visit-info"><h2>' + esc(tt('معلومات الزيارة', 'Visiting information')) + '</h2>' + ic('i-up', 'chev') + '</button><div id="visit-info" class="collapse-b"><dl class="info">' +
      '<div>' + ic('i-cal') + '<dt>' + esc(tt('ساعات العمل', 'Opening hours')) + '</dt>' + NA + '</div>' +
      '<div>' + ic('i-flag') + '<dt>' + esc(tt('رسوم الدخول', 'Entry fee')) + '</dt>' + NA + '</div>' +
      '<div>' + ic('i-sun') + '<dt>' + esc(tt('أفضل وقت للزيارة', 'Best time to visit')) + '</dt>' + NA + '</div>' +
      '<div>' + ic('i-car') + '<dt>' + esc(tt('حالة الطريق', 'Road condition')) + '</dt><dd><a class="link" href="classic.html#access">' + esc(tt('حالة الطرق الرسمية', 'Official road status')) + '</a></dd></div>' +
      '<div>' + ic('i-pin') + '<dt>' + esc(tt('الإحداثيات', 'Coordinates')) + '</dt><dd dir="ltr">' + p.lat.toFixed(3) + ', ' + p.lon.toFixed(3) + '</dd></div></dl>' +
      '<div class="note" style="margin-top:12px">' + ic('i-info') + '<span>' + esc(tt('لا نعرض معلومة لم نتحقق منها. تعرف ساعات العمل أو الرسوم؟', 'We never show unverified information. Know the hours or fees?')) + ' <a class="link" href="classic.html#report?page=' + encodeURIComponent('#place-' + p.id) + '">' + esc(tt('أرسلها لنا', 'Tell us')) + '</a></span></div></div></section>';
    h += '<section class="card" data-wx-place><h2>' + esc(tt('الطقس في الموقع', 'Weather at the site')) + '</h2><div class="skel" style="height:96px"></div></section>';
    if (near.length) h += '<section><div class="sec-head"><div><h2>' + esc(tt('قريب من هنا', 'Nearby')) + '</h2><p>' + esc(tt('المسافة تقريبية بخط مستقيم', 'Approximate straight-line distance')) + '</p></div></div><div class="rail">' + near.map(function (n) { return dcard(n[0]).replace('</span></span></a>', ' · ' + num(n[1]) + ' ' + tt('كم', 'km') + '</span></span></a>'); }).join('') + '</div></section>';
    h += '</div><aside class="pl-aside card"><div class="minimap" id="minimap" aria-label="' + esc(tt('موقع الوجهة', 'Location')) + '"></div><div class="cta-bar">' +
      '<a class="btn btn-primary btn-block" href="https://www.google.com/maps/dir/?api=1&destination=' + p.lat + ',' + p.lon + '" target="_blank" rel="noopener">' + ic('i-nav', 'i-sm') + esc(tt('الاتجاهات', 'Directions')) + '</a>' +
      '<button class="btn btn-ghost btn-block" type="button" data-add="' + p.id + '">' + ic(inTrip(p.id) ? 'i-check' : 'i-plus', 'i-sm') + esc(inTrip(p.id) ? tt('في رحلتك', 'In your trip') : tt('أضف إلى رحلتي', 'Add to my trip')) + '</button>' +
      '<a class="btn btn-ghost btn-block" href="#/map?id=' + p.id + '">' + ic('i-map', 'i-sm') + esc(tt('اعرض على الخريطة', 'Show on map')) + '</a></div>' +
      '<p class="src">' + esc(tt('المصدر: بيانات مسار عُمان المنشورة', 'Source: Masar Oman published data')) + ' · <a href="places/' + p.id + '.html">' + esc(tt('الصفحة الثابتة', 'static page')) + '</a>' + (p.credit ? '<br>' + esc(tt('الصورة: ', 'Photo: ')) + '<a href="' + esc(p.creditUrl) + '" target="_blank" rel="noopener">' + esc(p.credit.replace(/ — ويكيميديا كومنز$/, '')) + '</a>' : '') + '<br>' + esc(tt('آخر تحقق من بيانات الأماكن: ', 'Places data last checked: ')) + '2026-11-14</p></aside></div></div></div></article>';
    return h;
  };
  V.place.after = function (q, id) {
    var p = DB.byId[id]; if (!p) return;
    document.title = L(p) + ' — ' + tt('مسار عُمان', 'Masar Oman');
    /* heavy work waits until the page transition has finished, so the photo glides without a dropped frame */
    if (window.L) setTimeout(function () {
      if (!document.getElementById('minimap') || parse().arg !== id) return;
      var mm = window.L.map('minimap', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false }).setView([p.lat, p.lon], 11);
      var b = BASES[document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'];
      window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + b[0] + '/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(mm);
      L_ = window.L; window.L.marker([p.lat, p.lon], { icon: pinIcon(p, true), keyboard: false }).addTo(mm);
    }, 420);
    weather(p.lat, p.lon).then(function (w) {
      var el = $('[data-wx-place]'); if (!el) return;
      if (window.MoMotion) MoMotion.anim(el, [{ opacity: .4 }, { opacity: 1 }], { duration: 300, easing: MoMotion.E.std });
      var d = w.daily;
      el.innerHTML = '<h2>' + esc(tt('الطقس في الموقع', 'Weather at the site')) + '</h2><div class="wx">' + ic('i-sun') + '<b>' + num(w.current.temperature_2m) + '°</b><div><div style="font-weight:600">' + esc(wxText(w.current.weather_code)) + '</div><div class="muted" style="font-size:var(--fs-xs)">' + esc(tt('الرياح ', 'Wind ') + num(w.current.wind_speed_10m) + tt(' كم/س', ' km/h')) + '</div></div></div>' +
        '<div class="wx-days">' + d.time.map(function (t, i) { return '<div><span>' + new Date(t + 'T12:00:00').toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ar-OM', { weekday: 'short' }) + '</span><b>' + num(d.temperature_2m_max[i]) + '° / ' + num(d.temperature_2m_min[i]) + '°</b></div>'; }).join('') + '</div>' +
        '<p class="src">' + esc(tt('توقعات Open-Meteo. للتنبيهات الرسمية راجع ', 'Open-Meteo forecast. For official warnings see ')) + '<a href="classic.html#access">' + esc(tt('التنبيهات الجوية', 'weather warnings')) + '</a></p>';
    }).catch(function () { var el = $('[data-wx-place]'); if (el) el.innerHTML = '<h2>' + esc(tt('الطقس في الموقع', 'Weather at the site')) + '</h2><div class="note warn">' + ic('i-alert') + '<span>' + esc(tt('تعذّر جلب الطقس الآن.', 'Weather could not be loaded right now.')) + '</span></div>'; });
  };

  /* ---------- trip ---------- */
  var DAY = 0;
  V.trip = function () {
    var t = trip(); if (DAY >= t.days.length) DAY = 0;
    var n = tripCount(), places = [];
    t.days.forEach(function (d) { d.forEach(function (x) { if (x.type === 'place' && DB.byId[x.id]) places.push(DB.byId[x.id]); }); });
    var dist = 0; t.days.forEach(function (d) { var ps = d.map(function (x) { return x.type === 'place' && DB.byId[x.id]; }).filter(Boolean); for (var i = 1; i < ps.length; i++) dist += km(ps[i - 1].lat, ps[i - 1].lon, ps[i].lat, ps[i].lon); });
    var cover = places.filter(function (p) { return p.img; })[0];
    var h = '<div class="wrap view-in"><section class="trip-hero">' + (cover ? '<img src="' + esc(img(cover.img, 1200)) + '" alt="">' : '') +
      '<p class="eyebrow" style="color:var(--mo-gold-300)">' + esc(tt('رحلتي', 'My trip')) + '</p><label class="vh" for="tname">' + esc(tt('اسم الرحلة', 'Trip name')) + '</label><input id="tname" data-tname value="' + esc(t.name || '') + '" placeholder="' + esc(tt('سمِّ رحلتك…', 'Name your trip…')) + '" maxlength="60">' +
      '<p style="margin:8px 0 0;opacity:.85">' + esc(tt('محفوظة في جهازك، ومتزامنة مع مخطط الرحلة في الواجهة الكلاسيكية.', 'Saved on this device and in sync with the planner in the classic interface.')) + '</p></section>';
    h += '<div class="stats"><div class="stat">' + ic('i-pin') + '<b data-count="' + n + '">' + num(n) + '</b><small>' + esc(tt('محطات', 'Stops')) + '</small></div><div class="stat">' + ic('i-cal') + '<b data-count="' + t.days.length + '">' + num(t.days.length) + '</b><small>' + esc(tt('أيام', 'Days')) + '</small></div><div class="stat">' + ic('i-route') + '<b data-count="' + Math.round(dist) + '">' + num(dist) + '</b><small>' + esc(tt('كم بين المحطات*', 'km between stops*')) + '</small></div></div>';
    if (!n) return h + '<div class="sec">' + empty('i-route', tt('رحلتك فارغة', 'Your trip is empty'), tt('أضف وجهات من صفحة الاستكشاف أو الخريطة، وسنرتبها يوماً بيوم.', 'Add places from Explore or the map, and we\'ll lay them out day by day.'), '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><a class="btn btn-primary" href="#/explore">' + esc(tt('استكشف الوجهات', 'Explore places')) + '</a><a class="btn btn-ghost" href="#/map">' + esc(tt('افتح الخريطة', 'Open the map')) + '</a></div>') + '</div></div>';
    h += '<div class="days-tabs" role="tablist">' + t.days.map(function (d, i) { return '<button class="chip" type="button" role="tab" data-day="' + i + '" aria-selected="' + (i === DAY) + '" aria-pressed="' + (i === DAY) + '">' + esc(tt('اليوم ', 'Day ') + num(i + 1)) + ' · ' + num(d.length) + '</button>'; }).join('') +
      '<button class="chip" type="button" data-add-day>' + ic('i-plus') + esc(tt('يوم', 'Day')) + '</button></div>';
    var day = t.days[DAY] || [];
    if (day.some(function (x) { return x.type === 'place' && DB.byId[x.id]; })) h += '<div class="tripmap" id="tripmap" role="img" aria-label="' + esc(tt('مسار اليوم على الخريطة', 'The day\'s route on the map')) + '"></div>';
    h += '<div class="timeline">';
    if (!day.length) h += '<p class="muted">' + esc(tt('لا محطات في هذا اليوم بعد.', 'No stops on this day yet.')) + '</p>';
    var prev = null;
    day.forEach(function (x, i) {
      var p = x.type === 'place' ? DB.byId[x.id] : null;
      if (p && prev) h += '<div class="leg">↓ ' + esc(tt('نحو ', 'about ') + num(km(prev.lat, prev.lon, p.lat, p.lon)) + tt(' كم بخط مستقيم', ' km straight line')) + '</div>';
      h += '<div class="stop" data-n="' + num(i + 1) + '">' + (p && p.img ? '<img src="' + esc(img(p.img, 200)) + '" alt="" loading="lazy">' : '<span class="ph"></span>') +
        '<div>' + (p ? '<a href="#/place/' + p.id + '"><h3>' + esc(L(p)) + '</h3></a><p>' + esc(L(p.type) + ' · ' + L(p.gov)) + '</p>' : '<a href="classic.html#planner"><h3>' + esc(tt('عنصر من المخطط الكلاسيكي', 'Item from the classic planner')) + '</h3></a><p>' + esc(x.type + ' · ' + x.id) + '</p>') + '</div>' +
        '<div class="stop-acts">' + (i > 0 ? '<button type="button" data-mv="' + i + ',-1" aria-label="' + esc(tt('تقديم', 'Move up')) + '">' + ic('i-up') + '</button>' : '') + '<button type="button" data-rm="' + i + '" aria-label="' + esc(tt('حذف', 'Remove')) + '">' + ic('i-trash') + '</button></div></div>';
      if (p) prev = p;
    });
    h += '</div><p class="muted" style="font-size:var(--fs-xs)">' + esc(tt('* المسافة بخط مستقيم بين المحطات للتخطيط فقط؛ طريق القيادة أطول. ', '* Straight-line distance between stops, for planning only; the driving route is longer. ')) + '<a class="link" href="classic.html#tools">' + esc(tt('احسب تكلفة الوقود', 'Work out fuel cost')) + '</a></p>';
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button class="btn btn-primary" type="button" data-share-trip>' + ic('i-share', 'i-sm') + esc(tt('مشاركة الرحلة', 'Share trip')) + '</button><a class="btn btn-ghost" href="classic.html#planner">' + esc(tt('المخطط الكلاسيكي (فنادق، فعاليات، كرفانات)', 'Classic planner (hotels, events, caravans)')) + '</a></div>';
    return h + '</div>';
  };

  V.trip.after = function () {
    var el = document.getElementById('tripmap'); if (!el || !window.L) return;
    L_ = window.L; var t = trip(), ps = (t.days[DAY] || []).map(function (x) { return x.type === 'place' && DB.byId[x.id]; }).filter(Boolean);
    var mm = L_.map(el, { zoomControl: false, attributionControl: false, scrollWheelZoom: false, dragging: !L_.Browser.mobile, tap: false });
    var b = BASES[document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'];
    L_.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + b[0] + '/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(mm);
    var ll = ps.map(function (p) { return [p.lat, p.lon]; });
    if (ll.length === 1) mm.setView(ll[0], 10); else mm.fitBounds(ll, { padding: [36, 36] });
    var line = ll.length > 1 ? L_.polyline(ll, { className: 'route-line', color: '#AC7250', weight: 4, opacity: .95, lineCap: 'round', dashArray: null }).addTo(mm) : null;
    ps.forEach(function (p, i) { L_.marker([p.lat, p.lon], { keyboard: false, icon: L_.divIcon({ className: 'mo-pin still', iconSize: [30, 30], iconAnchor: [15, 15], html: '<span class="stopdot" style="--sd:' + (i * 260 + 200) + 'ms">' + num(i + 1) + '</span>' }) }).addTo(mm); });
    /* draw the route progressively, stop by stop */
    if (line && line._path && window.MoMotion && !MoMotion.reduced()) {
      var path = line._path, len = path.getTotalLength(); path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
      path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: Math.min(2200, 500 + ll.length * 260), easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards', delay: 250 });
    }
  };

  V.saved = function () {
    var s = saved().map(function (id) { return DB.byId[id]; }).filter(Boolean);
    var h = '<div class="wrap view-in"><header class="page-head"><p class="eyebrow">' + esc(tt('مفضلتي', 'My saved')) + '</p><h1>' + esc(tt('الأماكن المحفوظة', 'Saved places')) + '</h1><p>' + esc(tt('اضغط القلب على أي وجهة لحفظها هنا.', 'Tap the heart on any place to keep it here.')) + '</p></header><div class="sec" style="margin-top:20px">';
    h += s.length ? '<div class="grid">' + s.map(function (p) { return dcard(p); }).join('') + '</div>' : empty('i-heart', tt('لا أماكن محفوظة بعد', 'Nothing saved yet'), tt('احفظ الوجهات التي تلفت انتباهك لتعود إليها لاحقاً أو تضيفها إلى رحلتك.', 'Save places that catch your eye to come back to them or add them to your trip.'), '<a class="btn btn-primary" href="#/explore">' + esc(tt('ابدأ الاستكشاف', 'Start exploring')) + '</a>');
    return h + '</div></div>';
  };

  V.events = function (q) {
    var t = today(), gov = q.gov || '';
    var list = DB.events.filter(function (e) { return e.e >= t && (!gov || e.gov === gov); });
    var h = '<div class="wrap view-in"><header class="page-head"><p class="eyebrow">' + esc(tt('التقويم الرسمي', 'Official calendar')) + '</p><h1>' + esc(tt('الفعاليات والمهرجانات', 'Events & festivals')) + '</h1><p>' + esc(tt('منقولة من Experience Oman، آخر مراجعة ', 'Copied from Experience Oman, last checked ')) + esc(DB.evChecked || '') + '</p></header>';
    h += '<div class="toolbar"><div class="chips"><button class="chip" type="button" data-q="gov=" aria-pressed="' + !gov + '">' + esc(tt('كل المحافظات', 'All governorates')) + '</button>' + GOV.filter(function (g) { return DB.events.some(function (e) { return e.gov === g[0] && e.e >= t; }); }).map(function (g) { return '<button class="chip" type="button" data-q="gov=' + g[0] + '" aria-pressed="' + (gov === g[0]) + '">' + esc(tt(g[1], g[2])) + '</button>'; }).join('') + '</div></div>';
    h += list.length ? '<div class="ev-list" style="margin-top:12px">' + list.map(evRow).join('') + '</div>' : empty('i-cal', tt('لا فعاليات قادمة في التقويم', 'No upcoming events in the calendar'), tt('نحدّث التقويم من المصدر الرسمي؛ عُد لاحقاً.', 'We update the calendar from the official source; check back later.'), DB.evSrc ? '<a class="btn btn-ghost" href="' + esc(DB.evSrc) + '" target="_blank" rel="noopener">Experience Oman ↗</a>' : '');
    return h + '</div>';
  };

  V.system = function () {
    var sw = [['--mo-burgundy-800', 'عنابي عميق', 'Deep burgundy'], ['--mo-burgundy-600', 'عنابي', 'Burgundy'], ['--mo-copper-500', 'نحاسي', 'Copper'], ['--mo-gold-500', 'ذهبي شمباني', 'Champagne gold'], ['--mo-gold-300', 'ذهبي فاتح', 'Light gold'], ['--mo-sand-100', 'رملي', 'Sand'], ['--mo-ivory', 'عاجي', 'Ivory'], ['--mo-sea', 'بحر', 'Sea'], ['--mo-wadi', 'وادٍ', 'Wadi'], ['--mo-dune', 'كثيب', 'Dune'], ['--mo-mountain', 'جبل', 'Mountain'], ['--mo-reserve', 'محمية', 'Reserve']];
    var h = '<div class="wrap view-in"><header class="page-head"><p class="eyebrow">' + esc(tt('نظام التصميم', 'Design system')) + '</p><h1>«' + esc(tt('ميراث', 'Mirath')) + '» <span class="serif">' + esc(tt('هوية مسار عُمان', 'Masar Oman identity')) + '</span></h1><p>' + esc(tt('ألوان الهوية الحالية مطوّرة إلى نظام كامل: تدرّجات، خطوط، مسافات، ظلال، حركة، ومكوّنات.', 'The current brand colours grown into a full system: ramps, type, spacing, elevation, motion and components.')) + '</p></header>';
    h += '<section class="sec"><div class="sec-head"><h2>' + esc(tt('الألوان', 'Colour')) + '</h2></div><div class="ds-sw">' + sw.map(function (s) { return '<div><i style="background:var(' + s[0] + ')"></i><span><b>' + esc(tt(s[1], s[2])) + '</b><br><code>' + s[0] + '</code></span></div>'; }).join('') + '</div></section>';
    h += '<section class="sec card ds-type"><h2>' + esc(tt('الخطوط', 'Type')) + '</h2><p style="font:700 var(--fs-3xl)/1.1 var(--font-display)">Reem Kufi — ' + esc(tt('العناوين والهوية', 'Headlines & brand')) + '</p><p style="font:italic 400 var(--fs-2xl) var(--font-serif);color:var(--accent)">Amiri — ' + esc(tt('لمسات أنيقة وأسماء إنجليزية', 'Elegant accents & English names')) + '</p><p>IBM Plex Sans Arabic — ' + esc(tt('النصوص والواجهة، واضح بالعربية والإنجليزية بأوزان 400–700.', 'Body and UI, clear in Arabic and English at weights 400–700.')) + '</p></section>';
    h += '<section class="sec card"><h2>' + esc(tt('الأزرار والوسوم', 'Buttons & tags')) + '</h2><div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><button class="btn btn-primary" type="button">' + esc(tt('أساسي', 'Primary')) + '</button><button class="btn btn-gold" type="button">' + esc(tt('ذهبي', 'Gold')) + '</button><button class="btn btn-ghost" type="button">' + esc(tt('ثانوي', 'Ghost')) + '</button><button class="chip" type="button" aria-pressed="true">' + esc(tt('مُفعّل', 'Selected')) + '</button><button class="chip" type="button">' + esc(tt('فلتر', 'Filter')) + '</button><span class="tag">' + esc(tt('وسم', 'Tag')) + '</span><span class="tag ok">' + esc(tt('مفتوح', 'Open')) + '</span><span class="tag warn">' + esc(tt('بتصريح', 'Permit')) + '</span></div></section>';
    h += '<section class="sec"><div class="sec-head"><h2>' + esc(tt('علامات الخريطة', 'Map markers')) + '</h2></div><div style="display:flex;flex-wrap:wrap;gap:18px;align-items:center">' + CAT.map(function (c) { return '<span style="display:grid;justify-items:center;gap:8px;font-size:var(--fs-xs)"><span class="pin" style="--c:var(' + c[2] + ')">' + ic(c[1]) + '</span>' + esc(tt(c[4], c[5])) + '</span>'; }).join('') + '</div></section>';
    h += '<section class="sec"><div class="sec-head"><h2>' + esc(tt('الحالات', 'States')) + '</h2></div><div class="grid"><div class="skel" style="height:180px"></div>' + empty('i-search', tt('حالة فارغة', 'Empty state'), tt('رسالة واضحة وزر يقود للخطوة التالية.', 'A clear message and a button to the next step.')) + '<div class="note warn" style="align-self:start">' + ic('i-alert') + '<span>' + esc(tt('رسالة خطأ: ماذا حدث وماذا تفعل الآن.', 'Error: what happened and what to do now.')) + '</span></div></div></section>';
    h += '<section class="sec card"><h2>' + esc(tt('الحركة', 'Motion')) + '</h2><div class="ds-motion">' + [['--dur-1', '90ms', 'استجابة اللمس', 'Touch feedback'], ['--dur-2', '160ms', 'تفاعلات دقيقة', 'Micro'], ['--dur-3', '240ms', 'عناصر صغيرة', 'Small'], ['--dur-4', '340ms', 'انتقال الصفحات', 'Page'], ['--dur-5', '480ms', 'صورة مشتركة، بطاقة الخريطة', 'Shared photo, map card'], ['--dur-6', '720ms', 'محيطية', 'Ambient']].map(function (d) { return '<div class="ds-dur"><i style="animation-duration:var(' + d[0] + ')"></i><b>' + d[1] + '</b><span>' + esc(tt(d[2], d[3])) + '</span><code>' + d[0] + '</code></div>'; }).join('') + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px"><button class="btn btn-primary" type="button" data-demo="ok">' + esc(tt('نجاح', 'Success')) + '</button><button class="btn btn-ghost" type="button" data-demo="err">' + esc(tt('خطأ', 'Error')) + '</button><button class="fav" style="position:static" type="button" data-demo="heart" aria-pressed="false" aria-label="' + esc(tt('قلب', 'Heart')) + '">' + ic('i-heart') + '</button></div></section>';
    h += '<section class="sec card"><h2>' + esc(tt('المبادئ', 'Principles')) + '</h2><ul style="margin:0;padding-inline-start:20px;line-height:2"><li>' + esc(tt('معلومة موثّقة أو «غير متوفر» — لا تخمين.', 'Verified information or "not available" — never guesses.')) + '</li><li>' + esc(tt('إجراء أساسي واحد واضح في كل شاشة.', 'One clear primary action per screen.')) + '</li><li>' + esc(tt('الصورة هي البطل؛ الواجهة تتراجع خلفها.', 'The photo is the hero; the interface steps back.')) + '</li><li>' + esc(tt('لون الطبيعة لتصنيف الأماكن فقط، والعنابي للهوية والإجراءات.', 'Nature colours only classify places; burgundy is for brand and actions.')) + '</li><li>' + esc(tt('حركة قصيرة (140–380 مللي ثانية) وتتوقف عند تفضيل تقليل الحركة.', 'Short motion (140–380 ms), off when reduced motion is preferred.')) + '</li></ul></section>';
    return h + '</div>';
  };

  /* =========================================================
     ROUTER
     ========================================================= */
  /* old single-word hashes from the classic app, static pages, bookmarks and search results */
  function legacy() {
    var h = location.hash;
    if (!h || h === '#' || h.charAt(1) === '/') return false;
    var r = h.slice(1), base = r.split('?')[0], m;
    var MAPX = { home: '#/home', planner: '#/trip', search: '#/explore', find: '#/explore', places: '#/explore', calendar: '#/events' };
    if (MAPX[base]) { history.replaceState(null, '', MAPX[base]); return false; }
    if ((m = /^place-(.+)$/.exec(base))) { history.replaceState(null, '', '#/place/' + m[1]); return false; }
    location.replace('classic.html#' + r); return true;
  }
  function parse() {
    var h = location.hash.replace(/^#\/?/, '') || 'home', parts = h.split('?'), seg = parts[0].split('/'), q = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (!kv) return; var a = kv.split('='); q[decodeURIComponent(a[0])] = decodeURIComponent((a[1] || '').replace(/\+/g, ' ')); });
    return { name: V[seg[0]] ? seg[0] : 'home', arg: seg[1], q: q };
  }
  var cur = null, prevPlace = null, wasLoading = false, SCROLL = {};
  try { SCROLL = JSON.parse(sessionStorage.getItem('mo-scroll') || '{}'); } catch (e) {}
  try { history.scrollRestoration = 'manual'; } catch (e) {}
  var M = window.MoMotion || { swap: function (u) { u(); return Promise.resolve(); }, navDir: function () { return 'same'; }, afterRender: function () {}, share: function () {}, unshareAll: function () {} };
  /* render(opts): opts.quiet = re-render in place (typing, small edits) without page or reveal motion */
  function render(opts) {
    opts = opts && opts.type ? {} : (opts || {});
    if (legacy()) return;
    var r = parse(), view = $('#view');
    if (!DB.ready) {
      if (MAP) { MAP.remove(); MAP = null; CL = null; SEL = null; }
      wasLoading = true;
      view.innerHTML = DB.err ? '<div class="wrap" style="padding-top:60px">' + empty('i-alert', tt('تعذّر تحميل البيانات', 'Data could not load'), tt('تحقق من اتصالك ثم أعد المحاولة.', 'Check your connection and try again.'), '<button class="btn btn-primary" type="button" data-reload>' + esc(tt('إعادة المحاولة', 'Try again')) + '</button>') + '</div>'
        : skeleton(r.name);
      return;
    }
    var key = r.name + '/' + (r.arg || ''), changed = cur !== key;
    var dir = changed && cur !== null && !wasLoading ? M.navDir(key) : 'same';
    if (cur === null) M.navDir(key);
    var fromPlace = prevPlace;
    if (changed && cur) { SCROLL[cur] = window.scrollY; try { sessionStorage.setItem('mo-scroll', JSON.stringify(SCROLL)); } catch (e) {} }
    function update() {
      if (MAP) { MAP.remove(); MAP = null; CL = null; SEL = null; }
      draw(r, view);
      /* returning from a place: its card in the list catches the hero image */
      if (fromPlace && r.name !== 'place') { var c = view.querySelector('a.dcard[href="#/place/' + fromPlace + '"] img'); if (c) c.style.viewTransitionName = 'hero-img'; }
      if (changed) { var y = dir === 'back' && SCROLL[key] ? SCROLL[key] : 0; window.scrollTo({ top: y, left: 0, behavior: 'instant' }); if (cur !== null) view.focus({ preventScroll: true }); }
      cur = key; prevPlace = r.name === 'place' ? r.arg : null; badges();
      M.afterRender(view, opts.quiet);
    }
    var fade = wasLoading; wasLoading = false;
    M.swap(update, { dir: fade ? 'forward' : dir, kind: fade ? 'fade' : (r.name === 'map' || /^map/.test(cur || '') ? 'fade' : 'page') }).then(function () { M.unshareAll(); });
  }
  function skeleton(name) {
    var card = '<div class="skel sk-card"></div>';
    if (name === 'place') return '<div class="skel" style="height:min(62vh,520px);border-radius:0"></div><div class="wrap" style="margin-top:24px"><div class="skel sk-line" style="width:40%"></div><div class="skel sk-line" style="width:70%;height:34px"></div><div class="skel sk-line" style="width:90%"></div><div class="skel sk-line" style="width:80%"></div></div>';
    if (name === 'map') return '<div class="mapview"><div class="skel" style="position:absolute;inset:0;border-radius:0"></div><div class="mo-loader" role="progressbar" aria-label="' + esc(tt('جارٍ التحميل', 'Loading')) + '"></div></div>';
    return '<div class="wrap"><div class="skel" style="height:min(70vh,560px);margin-top:16px;border-radius:var(--r-xl)"></div><div class="grid" style="margin-top:24px">' + card + card + card + '</div></div>';
  }
  function draw(r, view) {
    document.title = ({ home: tt('مسار عُمان | MASAR OMAN — دليل السفر والمغامرة وخدمات الطريق في عُمان', 'MASAR OMAN — travel, adventure & road guide to Oman'), explore: tt('استكشف', 'Explore'), map: tt('الخريطة', 'Map'), trip: tt('رحلتي', 'My trip'), saved: tt('المفضلة', 'Saved'), events: tt('الفعاليات', 'Events'), system: tt('نظام التصميم', 'Design system') }[r.name] || '') + (r.name === 'home' ? '' : ' — ' + tt('مسار عُمان', 'Masar Oman'));
    view.innerHTML = V[r.name](r.q, r.arg);
    document.body.classList.toggle('is-map', r.name === 'map');
    var group = r.name === 'place' ? 'explore' : r.name;
    $$('[data-nav]').forEach(function (a) { if (a.getAttribute('data-nav') === group) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (V[r.name].after) V[r.name].after(r.q, r.arg);
  }
  function setQuery(kv) {
    var r = parse(), a = kv.split('='); if (a[1]) r.q[a[0]] = a[1]; else delete r.q[a[0]];
    var qs = Object.keys(r.q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(r.q[k]); }).join('&');
    location.hash = '#/' + r.name + (r.arg ? '/' + r.arg : '') + (qs ? '?' + qs : '');
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target, b;
    if ((b = t.closest('[data-fav]'))) { e.preventDefault(); e.stopPropagation(); var fid = b.getAttribute('data-fav'), on = toggleSave(fid); $$('[data-fav="' + fid + '"]').forEach(function (x) { x.setAttribute('aria-pressed', on); }); M.heart && M.heart(b, on); if (parse().name === 'saved' && !on) { var card = b.closest('.dcard'); (M.collapseOut ? M.collapseOut(card) : Promise.resolve()).then(function () { render({ quiet: true }); }); } return; }
    if ((b = t.closest('a.dcard, .mcard a[href^="#/place/"]'))) { var im = (b.closest('.mcard') || b).querySelector('img'); $$('.pl-hero > img').forEach(function (h) { h.style.viewTransitionName = 'none'; }); M.share(im, 'hero-img'); }
    if ((b = t.closest('[data-add]'))) { e.preventDefault(); var id = b.getAttribute('data-add'), was = inTrip(id); addToTrip(id); if (!was) { var src = b.closest('.mcard') ? b.closest('.mcard').querySelector('img') : $('.pl-hero > img'); M.flyToTrip && M.flyToTrip(b, src && src.currentSrc); } else M.shake && M.shake(b); b.innerHTML = ic('i-check', 'i-sm') + esc(tt('في رحلتك', 'In your trip')); b.classList.add('is-done'); return; }
    if ((b = t.closest('[data-q]'))) { setQuery(b.getAttribute('data-q')); return; }
    if ((b = t.closest('[data-mcat]'))) { filterMap(b.getAttribute('data-mcat')); select(null); return; }
    if (t.closest('[data-unselect]')) { select(null); return; }
    if (t.closest('[data-layers]')) { layersSheet(); return; }
    if ((b = t.closest('[data-base]'))) { LS.set('mo2-map-base', b.getAttribute('data-base')); setBase(baseKey()); closeSheet(); return; }
    if (t.closest('[data-locate]')) {
      locate().then(function (m) { if (!MAP) return; L_.marker([m.lat, m.lon], { icon: L_.divIcon({ className: 'mo-me', iconSize: [18, 18], html: '<i></i>' }), keyboard: false, interactive: false }).addTo(MAP); MAP.flyTo([m.lat, m.lon], 10, { duration: 1.2, easeLinearity: .2 }); })
        .catch(function () { toast(tt('لم نتمكن من تحديد موقعك', 'Could not get your location'), 'err'); }); return;
    }
    if (t.closest('[data-near-btn]')) { var nb = t.closest('[data-near-btn]'); nb.disabled = true; locate().then(nearInto).catch(function () { nb.disabled = false; toast(tt('لم نتمكن من تحديد موقعك — تحقق من إذن الموقع', 'Could not get your location — check the permission')); }); return; }
    if (t.closest('[data-sort-near]')) { if (ME) setQuery(parse().q.sort === 'near' ? 'sort=' : 'sort=near'); else locate().then(function () { setQuery('sort=near'); }).catch(function () { toast(tt('لم نتمكن من تحديد موقعك', 'Could not get your location')); }); return; }
    if (t.closest('[data-back]')) { if (history.length > 1) history.back(); else location.hash = '#/explore'; return; }
    if (t.closest('[data-share-place]')) { share(document.title); return; }
    if (t.closest('[data-share-trip]')) {
      var tr = trip(), lines = [tr.name || tt('رحلتي في عُمان', 'My Oman trip')];
      tr.days.forEach(function (d, i) { var ps = d.map(function (x) { return x.type === 'place' && DB.byId[x.id] ? L(DB.byId[x.id]) : null; }).filter(Boolean); if (ps.length) lines.push(tt('اليوم ', 'Day ') + (i + 1) + ': ' + ps.join(' ← ')); });
      var txt = lines.join('\n') + '\n— ' + tt('مسار عُمان', 'Masar Oman');
      if (navigator.share) navigator.share({ title: lines[0], text: txt }).catch(function () {}); else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(tt('تم نسخ الرحلة', 'Trip copied')); });
      return;
    }
    if ((b = t.closest('[data-day]'))) { DAY = +b.getAttribute('data-day'); render(); return; }
    if (t.closest('[data-add-day]')) { var tr2 = trip(); tr2.days.push([]); setTrip(tr2); DAY = tr2.days.length - 1; render(); return; }
    if ((b = t.closest('[data-rm]'))) { var tr3 = trip(); tr3.days[DAY].splice(+b.getAttribute('data-rm'), 1); setTrip(tr3); var st = b.closest('.stop'), lg = st && st.previousElementSibling && st.previousElementSibling.classList.contains('leg') ? st.previousElementSibling : null; if (lg && M.collapseOut) M.collapseOut(lg); (M.collapseOut ? M.collapseOut(st) : Promise.resolve()).then(function () { render({ quiet: true }); }); toast(tt('أُزيلت المحطة', 'Stop removed'), 'ok'); return; }
    if ((b = t.closest('[data-mv]'))) { var mv = b.getAttribute('data-mv').split(','), i0 = +mv[0], j = i0 + +mv[1], tr4 = trip(), d4 = tr4.days[DAY]; var x = d4[i0]; d4[i0] = d4[j]; d4[j] = x; setTrip(tr4); var stops = $$('.timeline .stop'), ra = stops[i0] && stops[i0].getBoundingClientRect(), rb = stops[j] && stops[j].getBoundingClientRect(); render({ quiet: true }); var ns = $$('.timeline .stop'); if (ra && rb && M.anim) { M.anim(ns[j], [{ transform: 'translateY(' + (ra.top - rb.top) + 'px)' }, { transform: 'none' }], { duration: 380, easing: M.E.enter }); M.anim(ns[i0], [{ transform: 'translateY(' + (rb.top - ra.top) + 'px)' }, { transform: 'none' }], { duration: 380, easing: M.E.enter }); } return; }
    if ((b = t.closest('[data-collapse]'))) { if (window.MoMotion) MoMotion.toggleCollapse(b); return; }
    if ((b = t.closest('[data-demo]'))) { var dm = b.getAttribute('data-demo'); if (dm === 'heart') { var on2 = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on2); M.heart && M.heart(b, on2); } else toast(dm === 'ok' ? tt('تم الحفظ بنجاح', 'Saved successfully') : tt('تعذّر الاتصال — حاول مجدداً', 'Connection failed — try again'), dm); return; }
    if ((b = t.closest('[data-viewer]'))) { var pid = parse().arg, pp = DB.byId[pid]; if (pp) { var k0 = +b.getAttribute('data-viewer'); openViewer(pp, k0, b.querySelector('img') || $('.pl-hero > img')); } return; }
    if (t.closest('.pl-hero > img')) { var pp2 = DB.byId[parse().arg]; if (pp2) openViewer(pp2, 0, t.closest('img')); return; }
    if (t.closest('[data-v-close]')) { closeViewer(); return; }
    if ((b = t.closest('[data-v-step]'))) { viewerStep(+b.getAttribute('data-v-step')); return; }
    if (t.closest('[data-tour]')) { closeSheet(true); tour(); return; }
    if (t.closest('[data-tour-next]')) { var tr0 = $('.tour'), k1 = Math.round(Math.abs(tr0.scrollLeft) / tr0.clientWidth); if (k1 >= TOUR.length - 1) { LS.set('mo-tour-v1', '1'); closeSheet(); var tb0 = $('.tour-banner'); if (tb0) tb0.remove(); } else tr0.scrollTo({ left: (lang() === 'en' ? 1 : -1) * (k1 + 1) * tr0.clientWidth, behavior: 'smooth' }); return; }
    if (t.closest('[data-tour-done]') || t.closest('[data-tour-dismiss]')) { LS.set('mo-tour-v1', '1'); var tb = $('.tour-banner'); if (tb) { if (M.collapseOut) M.collapseOut(tb).then(function () { tb.remove(); }); else tb.remove(); } if (t.closest('[data-tour-done]')) closeSheet(); return; }
    if (t.closest('[data-open=settings]')) { settings(); return; }
    if (t.closest('[data-open=sections]')) { sections(); return; }
    if ((b = t.closest('[data-theme-set]'))) { var tv = b.getAttribute('data-theme-set'), br = b.getBoundingClientRect(); $$('[data-theme-set]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); var doTheme = function () { if (tv === 'system') { try { localStorage.removeItem('mo-theme'); } catch (er) {} } else LS.set('mo-theme', tv); applyTheme(); }; if (M.themeReveal) M.themeReveal(br.left + br.width / 2, br.top + br.height / 2, doTheme); else doTheme(); return; }
    if ((b = t.closest('[data-motion-set]'))) { var mvv = b.getAttribute('data-motion-set'); if (M.setPref) M.setPref(mvv); $$('[data-motion-set]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); toast(mvv === 'reduce' ? tt('تم تقليل الحركة', 'Motion reduced') : mvv === 'full' ? tt('الحركة الكاملة مفعّلة', 'Full motion on') : tt('الحركة تتبع إعداد جهازك', 'Motion follows your device'), 'ok'); return; }
    if ((b = t.closest('[data-lang-set]'))) { var lv = b.getAttribute('data-lang-set'); if (lv === lang()) return; closeSheet(true); var doLang = function () { LS.set('masar-lang', lv); LS.set('mo-res-lang', lv); applyLang(); cur = null; render({ quiet: true }); }; if (M.crossfade) M.crossfade(doLang); else doLang(); return; }
    if (t.closest('[data-reload]')) { location.reload(); return; }
    if (t.closest('[data-close]')) { closeSheet(); }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (f.hasAttribute('data-search')) { e.preventDefault(); location.hash = '#/explore?q=' + encodeURIComponent(f.q.value.trim()); }
    if (f.hasAttribute('data-map-search')) {
      e.preventDefault(); var v = f.q.value.trim().toLowerCase(); if (!v) return;
      var p = DB.places.filter(function (x) { return [x.ar, x.en].join(' ').toLowerCase().indexOf(v) > -1; })[0];
      if (p) { filterMap(''); select(p.id, true, 12); f.q.blur(); } else toast(tt('لا توجد وجهة بهذا الاسم', 'No place with that name'));
    }
  });
  var liveT = 0;
  document.addEventListener('input', function (e) {
    if (e.target.id === 'q2') { clearTimeout(liveT); var v = e.target.value; liveT = setTimeout(function () { var r = parse(); r.q.q = v; if (!v) delete r.q.q; history.replaceState(null, '', '#/explore' + (Object.keys(r.q).length ? '?' + Object.keys(r.q).map(function (k) { return k + '=' + encodeURIComponent(r.q[k]); }).join('&') : '')); render({ quiet: true }); var i = $('#q2'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } }, 220); }
    if (e.target.hasAttribute('data-tname')) { var t = trip(); t.name = e.target.value; LS.set('masar.trip', t); }
  });
  document.addEventListener('change', function (e) { if (e.target.hasAttribute('data-gov')) setQuery('gov=' + e.target.value); });
  document.addEventListener('keydown', function (e) {
    if (VIEW) { if (e.key === 'Escape') { closeViewer(); return; } if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { var fwd = (e.key === 'ArrowLeft') === (lang() !== 'en'); viewerStep(fwd ? 1 : -1); return; } if (e.key === 'Tab') { var fv = $$('button,a', VIEW.el); if (fv.length) { var a0 = fv[0], z0 = fv[fv.length - 1]; if (e.shiftKey && document.activeElement === a0) { e.preventDefault(); z0.focus(); } else if (!e.shiftKey && document.activeElement === z0) { e.preventDefault(); a0.focus(); } } } return; }
    var s = $('#sheet-root .sheet'); if (!s) return;
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Tab') { var f = $$('button,a,input,select', s); var a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  addEventListener('hashchange', render);
  addEventListener('storage', function (e) { if (e.key === 'masar.trip' || e.key === 'masar.saved') { badges(); var n = parse().name; if (n === 'trip' || n === 'saved') render(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (themePref() === 'system') { applyTheme(); render(); } });

  applyTheme(); applyLang(); badges(); intro(); render();
  load().then(render);
  addEventListener('offline', function () { toast(tt('أنت غير متصل — تعرض الصفحات المحفوظة فقط', 'You are offline — showing saved pages only')); });
  addEventListener('online', function () { toast(tt('عاد الاتصال', 'Back online')); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
