/* Masar Oman — app shell extras (vanilla, external file so the CSP needs no new hash).
   1) Mobile bottom tab bar + "More" sheet (links are read from the existing header, nothing duplicated by hand)
   2) #tools: fuel-cost and trip-budget calculators (all prices are user inputs; fuel defaults are sourced + dated)
   3) Share current page (Web Share API, falls back to copying the link)
   4) PWA: service-worker registration, install prompt, offline notice */
(function () {
  'use strict';
  function lang() { try { return localStorage.getItem('masar-lang') === 'en' ? 'en' : 'ar'; } catch (e) { return 'ar'; } }
  function tt(a, b) { return lang() === 'en' ? b : a; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function route() { return (location.hash || '').replace(/^#/, '').split('?')[0] || 'home'; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  /* ---------- icons (one consistent 24px stroke set) ---------- */
  var IC = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
    map: '<path d="m9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    trip: '<path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
    install: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    tools: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 7h8M8 11h2M12 11h0M16 11h0M8 15h2M12 15h0M16 15v2"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16"/><path d="M3 21h12M6 9h6"/><path d="M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><circle cx="16.5" cy="15" r="1.2"/><path d="M6 6 15 3l1.5 3"/>'
  };
  function ic(n, cls) { return '<svg class="mp-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || '') + '</svg>'; }

  /* ---------- toast ---------- */
  var toastT = 0;
  function toast(msg) {
    var t = document.getElementById('mp-toast');
    if (!t) { t = document.createElement('div'); t.id = 'mp-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  /* ---------- share ---------- */
  function shareCurrent() {
    var url = location.href, title = document.title;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); return; }
    var done = function () { toast(tt('تم نسخ رابط الصفحة', 'Page link copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { prompt(tt('انسخ الرابط:', 'Copy the link:'), url); });
    else prompt(tt('انسخ الرابط:', 'Copy the link:'), url);
  }

  /* ---------- install (PWA) ---------- */
  var deferred = null;
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; });
  addEventListener('appinstalled', function () { deferred = null; toast(tt('تم تثبيت مسار عُمان', 'Masar Oman installed')); });
  function standalone() { return (matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
  function install() {
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; }); return; }
    if (isIOS()) toast(tt('في Safari: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»', 'In Safari: tap Share, then "Add to Home Screen"'));
    else toast(tt('استخدم قائمة المتصفح ← «تثبيت التطبيق»', 'Use the browser menu → "Install app"'));
  }

  /* ---------- bottom tab bar ---------- */
  var TABS = [
    ['home', './#/home', 'home', 'الرئيسية', 'Home'],
    ['search', './#/explore', 'search', 'استكشف', 'Explore'],
    ['map', './#/map', 'map', 'الخريطة', 'Map'],
    ['planner', './#/trip', 'trip', 'رحلتي', 'My trip'],
    ['more', '', 'more', 'المزيد', 'More']
  ];
  var GROUP = { home: 'home', welcome: 'home', map: 'map', explore: 'map', search: 'search', find: 'search', planner: 'planner' };
  function tripCount() {
    var a = document.querySelector('header a[href="#planner"]'); if (!a) return 0;
    var m = /(\d+)/.exec(a.getAttribute('aria-label') || a.textContent || ''); return m ? +m[1] : 0;
  }
  function buildBar() {
    var bar = document.getElementById('mp-bar');
    if (!bar) {
      bar = document.createElement('nav'); bar.id = 'mp-bar'; bar.setAttribute('data-no-i18n', '');
      document.body.appendChild(bar); document.documentElement.classList.add('mp-has-bar');
    }
    var cur = GROUP[route()] || '', n = tripCount(), key = lang() + cur + n;
    if (bar.getAttribute('data-k') === key) return;
    bar.setAttribute('data-k', key); bar.setAttribute('aria-label', tt('التنقل السريع', 'Quick navigation'));
    bar.setAttribute('dir', lang() === 'en' ? 'ltr' : 'rtl');
    bar.innerHTML = TABS.map(function (t) {
      var label = tt(t[3], t[4]), on = cur === t[0];
      var badge = t[0] === 'planner' && n ? '<span class="mp-badge" aria-hidden="true">' + n + '</span>' : '';
      var aria = t[0] === 'planner' ? ' aria-label="' + esc(label + (n ? ' — ' + n : '')) + '"' : '';
      if (!t[1]) return '<button type="button" class="mp-tab" data-mp-more aria-haspopup="dialog">' + ic(t[2]) + '<span>' + esc(label) + '</span></button>';
      if (t[0] === 'map') return '<a class="mp-tab mp-orb' + (on ? ' on' : '') + '" href="' + t[1] + '"' + (on ? ' aria-current="page"' : '') + ' aria-label="' + esc(label) + '">' + ic(t[2]) + '</a>';
      return '<a class="mp-tab' + (on ? ' on' : '') + '" href="' + t[1] + '"' + (on ? ' aria-current="page"' : '') + aria + '>' + ic(t[2]) + badge + '<span>' + esc(label) + '</span></a>';
    }).join('');
  }

  /* ---------- "More" sheet: links read live from the header menus ---------- */
  function headerLinks() {
    var seen = {}, out = [];
    document.querySelectorAll('header nav a[href^="#"], header details a[href^="#"]').forEach(function (a) {
      var h = a.getAttribute('href'); if (!h || h === '#' || seen[h] || /^#(home|map|search|planner|tools)$/.test(h)) return;
      var label = (a.textContent || '').replace(/\s+/g, ' ').trim(); if (!label) return;
      seen[h] = 1; out.push([h, label]);
    });
    return out;
  }
  var lastFocus = null;
  function openSheet() {
    closeSheet(true); lastFocus = document.activeElement;
    var s = document.createElement('div'); s.id = 'mp-sheet'; s.setAttribute('data-no-i18n', ''); s.setAttribute('dir', lang() === 'en' ? 'ltr' : 'rtl'); s.setAttribute('lang', lang());
    var canInstall = !standalone();
    s.innerHTML = '<div class="mp-scrim" data-mp-close></div><div class="mp-panel" role="dialog" aria-modal="true" aria-labelledby="mp-sheet-h">' +
      '<div class="mp-grab" aria-hidden="true"></div><div class="mp-sheet-head"><h2 id="mp-sheet-h">' + esc(tt('كل الأقسام', 'All sections')) + '</h2><button type="button" class="mp-x" data-mp-close aria-label="' + esc(tt('إغلاق', 'Close')) + '">' + ic('close') + '</button></div>' +
      '<div class="mp-acts"><button type="button" data-mp-share>' + ic('share') + '<span>' + esc(tt('مشاركة الصفحة', 'Share page')) + '</span></button>' +
      '<a href="#tools" data-mp-close>' + ic('tools') + '<span>' + esc(tt('أدوات الرحلة', 'Trip tools')) + '</span></a>' +
      (canInstall ? '<button type="button" data-mp-install>' + ic('install') + '<span>' + esc(tt('تثبيت التطبيق', 'Install app')) + '</span></button>' : '') + '</div>' +
      '<ul class="mp-links">' + headerLinks().map(function (l) { return '<li><a href="' + esc(l[0]) + '" data-mp-close>' + esc(l[1]) + '</a></li>'; }).join('') + '</ul></div>';
    document.body.appendChild(s); document.documentElement.classList.add('mp-lock');
    requestAnimationFrame(function () { s.classList.add('on'); var f = s.querySelector('.mp-x'); if (f) f.focus(); });
  }
  function closeSheet(instant) {
    var s = document.getElementById('mp-sheet'); if (!s) return;
    document.documentElement.classList.remove('mp-lock');
    if (instant) { s.remove(); return; }
    s.classList.remove('on'); setTimeout(function () { s.remove(); }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- #tools page ---------- */
  /* Oman fixed retail prices effective 1 Dec 2026 (OMR / litre). Sources: Times of Oman & Muscat Daily, 1 Dec 2026.
     Subsidised diesel (258 bz) is only for vehicles registered in the National Subsidy System. Prices are editable. */
  var FUEL = { checked: '2026-12-01', src: 'https://www.muscatdaily.com/2026/12/01/oman-sets-diesel-price-at-444-baisa-per-liter/',
    types: [['m91', 'بنزين M91', 'Petrol M91', 0.229], ['m95', 'بنزين M95', 'Petrol M95', 0.239], ['diesel', 'ديزل (السعر العام)', 'Diesel (standard)', 0.444], ['diesel-sub', 'ديزل مدعوم (بطاقة الدعم الوطني)', 'Diesel, subsidised (national subsidy card)', 0.258]] };
  var DEF = { km: '', l100: '', fuel: 'm91', price: '', round: true,
    people: 2, days: 3, nights: 2, rooms: 1, room: '', food: '', car: '', act: '', fuelCost: '', misc: 10 };
  var S = Object.assign({}, DEF, store('mp-tools') || {});
  function num(v) { var n = parseFloat(String(v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(',', '.')); return isFinite(n) && n >= 0 ? n : 0; }
  function omr(v) { return v.toLocaleString(lang() === 'en' ? 'en-GB' : 'ar-OM', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' ' + tt('ر.ع.', 'OMR'); }
  function n1(v) { return v.toLocaleString(lang() === 'en' ? 'en-GB' : 'ar-OM', { maximumFractionDigits: 1 }); }
  function fuelPrice() { if (S.price !== '' && num(S.price) > 0) return num(S.price); var f = FUEL.types.filter(function (x) { return x[0] === S.fuel; })[0]; return f ? f[3] : 0; }
  function calcFuel() { var km = num(S.km) * (S.round ? 2 : 1), L = km * num(S.l100) / 100; return { km: km, L: L, cost: L * fuelPrice() }; }
  function calcBudget() {
    var p = Math.max(1, Math.round(num(S.people))), d = Math.max(1, Math.round(num(S.days))), nt = Math.round(num(S.nights));
    var stay = num(S.room) * Math.max(1, Math.round(num(S.rooms))) * nt, food = num(S.food) * p * d, car = num(S.car) * d, act = num(S.act) * p, fuel = num(S.fuelCost);
    var sub = stay + food + car + act + fuel, misc = sub * Math.min(50, num(S.misc)) / 100, total = sub + misc;
    return { rows: [[tt('الإقامة', 'Accommodation'), stay], [tt('الطعام', 'Food'), food], [tt('تأجير السيارة', 'Car rental'), car], [tt('الأنشطة والتذاكر', 'Activities & tickets'), act], [tt('الوقود', 'Fuel'), fuel], [tt('احتياطي', 'Buffer'), misc]], total: total, pp: total / p };
  }
  function fld(name, label, attrs, hint) {
    return '<label class="mp-f"><span>' + esc(label) + '</span><input class="mo-input" name="' + name + '" value="' + esc(S[name]) + '" inputmode="decimal" ' + (attrs || '') + '>' + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>';
  }
  function toolsPage() {
    var f = calcFuel(), b = calcBudget(), h = '<div class="ev-wrap mp-tools">';
    h += '<header class="ev-head"><p class="ev-kicker">' + esc(tt('خطّط بالأرقام', 'Plan with numbers')) + '</p><h1 class="ev-h1">' + esc(tt('أدوات الرحلة', 'Trip tools')) + '</h1>' +
      '<p class="ev-lead">' + esc(tt('احسب تكلفة الوقود وميزانية رحلتك. كل الأسعار تُدخلها أنت أو قابلة للتعديل، وتُحفظ في جهازك فقط.', 'Work out fuel cost and your trip budget. Every price is yours to enter or edit, and is saved on this device only.')) + '</p></header>';
    /* fuel */
    h += '<section class="mp-card" aria-labelledby="mp-fuel-h"><h2 class="ev-h2" id="mp-fuel-h">' + ic('fuel') + esc(tt('حاسبة تكلفة الوقود', 'Fuel cost calculator')) + '</h2><form class="mp-grid" data-mp-form>' +
      fld('km', tt('المسافة (كم) — اتجاه واحد', 'Distance (km) — one way'), 'placeholder="' + esc(tt('مثال: 170', 'e.g. 170')) + '"') +
      fld('l100', tt('استهلاك سيارتك (لتر لكل 100 كم)', 'Your car\'s consumption (L/100 km)'), 'placeholder="' + esc(tt('من دليل سيارتك', 'from your car manual')) + '"', tt('تجده في دليل السيارة أو شاشة الاستهلاك.', 'Found in your car manual or trip computer.')) +
      '<label class="mp-f"><span>' + esc(tt('نوع الوقود', 'Fuel type')) + '</span><select class="mo-input" name="fuel">' + FUEL.types.map(function (x) { return '<option value="' + x[0] + '"' + (S.fuel === x[0] ? ' selected' : '') + '>' + esc(tt(x[1], x[2])) + ' — ' + x[3].toFixed(3) + '</option>'; }).join('') + '</select></label>' +
      fld('price', tt('سعر اللتر (ر.ع.) — اتركه فارغاً للسعر الرسمي', 'Price per litre (OMR) — blank = official price'), 'placeholder="' + fuelPrice().toFixed(3) + '"') +
      '<label class="mp-chk"><input type="checkbox" name="round"' + (S.round ? ' checked' : '') + '> ' + esc(tt('ذهاب وعودة', 'Round trip')) + '</label></form>' +
      '<div class="mp-out" aria-live="polite">' + (num(S.km) && num(S.l100) ?
        '<div><small>' + esc(tt('المسافة الكلية', 'Total distance')) + '</small><b>' + n1(f.km) + ' ' + tt('كم', 'km') + '</b></div><div><small>' + esc(tt('الوقود', 'Fuel')) + '</small><b>' + n1(f.L) + ' ' + tt('لتر', 'L') + '</b></div><div class="mp-big"><small>' + esc(tt('التكلفة التقديرية', 'Estimated cost')) + '</small><b>' + omr(f.cost) + '</b></div>' +
        '<button type="button" class="mo-btn mo-btn-soft mp-use" data-mp-usefuel>' + esc(tt('أضفها إلى الميزانية ↓', 'Add to the budget ↓')) + '</button>'
        : '<p class="ev-note">' + esc(tt('أدخل المسافة واستهلاك سيارتك لعرض النتيجة.', 'Enter the distance and your car\'s consumption to see the result.')) + '</p>') + '</div>' +
      '<p class="ev-note">' + esc(tt('الأسعار الرسمية سارية من ', 'Official prices effective ')) + FUEL.checked + ' — <a href="' + FUEL.src + '" target="_blank" rel="noopener">' + esc(tt('المصدر', 'source')) + '</a>. ' + esc(tt('تُراجع الأسعار شهرياً؛ تحقّق منها قبل السفر.', 'Prices are reviewed monthly; check them before you travel.')) + '</p></section>';
    /* budget */
    h += '<section class="mp-card" aria-labelledby="mp-bud-h"><h2 class="ev-h2" id="mp-bud-h">' + ic('wallet') + esc(tt('حاسبة ميزانية الرحلة', 'Trip budget calculator')) + '</h2><form class="mp-grid" data-mp-form>' +
      fld('people', tt('عدد المسافرين', 'Travellers'), 'inputmode="numeric"') + fld('days', tt('عدد الأيام', 'Days'), 'inputmode="numeric"') + fld('nights', tt('عدد الليالي', 'Nights'), 'inputmode="numeric"') + fld('rooms', tt('عدد الغرف', 'Rooms'), 'inputmode="numeric"') +
      fld('room', tt('سعر الغرفة لليلة (ر.ع.)', 'Room price per night (OMR)')) + fld('food', tt('الطعام للشخص يومياً (ر.ع.)', 'Food per person per day (OMR)')) +
      fld('car', tt('تأجير السيارة يومياً (ر.ع.)', 'Car rental per day (OMR)')) + fld('act', tt('الأنشطة والتذاكر للشخص (ر.ع.)', 'Activities & tickets per person (OMR)')) +
      fld('fuelCost', tt('الوقود (ر.ع.)', 'Fuel (OMR)')) + fld('misc', tt('احتياطي للطوارئ (%)', 'Emergency buffer (%)'), 'inputmode="numeric"') + '</form>';
    h += '<div class="mp-out mp-bud" aria-live="polite"><ul>' + b.rows.map(function (r) { return '<li><span>' + esc(r[0]) + '</span><b>' + omr(r[1]) + '</b></li>'; }).join('') + '</ul>' +
      '<div class="mp-big"><small>' + esc(tt('الإجمالي', 'Total')) + '</small><b>' + omr(b.total) + '</b></div><div><small>' + esc(tt('للشخص', 'Per person')) + '</small><b>' + omr(b.pp) + '</b></div>' +
      '<div class="mp-row"><button type="button" class="mo-btn mo-btn-primary" data-mp-sharebud>' + ic('share') + esc(tt('مشاركة الميزانية', 'Share budget')) + '</button><button type="button" class="mo-btn mo-btn-ghost" data-mp-reset>' + esc(tt('مسح الحقول', 'Clear fields')) + '</button></div></div>' +
      '<p class="ev-note">' + esc(tt('لا نعرض أسعاراً افتراضية للفنادق أو الطعام أو الأنشطة لأنها تتغير؛ أدخل الأسعار التي تجدها عند الحجز.', 'We show no default hotel, food or activity prices because they change; enter the prices you find when booking.')) + '</p></section>';
    return h + '</div>';
  }
  function budgetText() {
    var b = calcBudget();
    return tt('ميزانية رحلتي — مسار عُمان', 'My trip budget — Masar Oman') + '\n' + b.rows.filter(function (r) { return r[1] > 0; }).map(function (r) { return '• ' + r[0] + ': ' + omr(r[1]); }).join('\n') +
      '\n' + tt('الإجمالي: ', 'Total: ') + omr(b.total) + '\n' + tt('للشخص: ', 'Per person: ') + omr(b.pp);
  }
  var renderedKey = '';
  function renderTools(force) {
    var main = document.getElementById('main'), root = document.getElementById('mp-root');
    if (route() !== 'tools') { if (root) root.remove(); renderedKey = ''; document.documentElement.classList.remove('mp-on-tools'); return; }
    if (!main) return;
    document.documentElement.classList.add('mp-on-tools');
    var key = lang();
    if (root && root.parentNode === main && !force && renderedKey === key) return;
    if (!root || root.parentNode !== main) { if (root) root.remove(); root = document.createElement('div'); root.id = 'mp-root'; root.className = 'ev'; root.setAttribute('data-no-i18n', ''); main.appendChild(root); }
    root.setAttribute('dir', lang() === 'en' ? 'ltr' : 'rtl'); root.setAttribute('lang', lang());
    var act = document.activeElement, an = act && act.name, pos = act && act.selectionStart;
    root.innerHTML = toolsPage(); renderedKey = key;
    if (an) { var el = root.querySelector('[name="' + an + '"]'); if (el) { el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch (e) {} } }
    var t = tt('أدوات الرحلة', 'Trip tools') + ' — ' + tt('مسار عُمان | MASAR OMAN', 'MASAR OMAN'); if (document.title !== t) document.title = t;
  }
  window.moMpTitle = function () { return 'أدوات الرحلة'; };

  /* ---------- links in the desktop "More" menu and the mobile drawer ---------- */
  function navLinks() {
    var header = document.querySelector('header'); if (!header) return;
    var dd = header.querySelector('details > div');
    if (dd && !dd.querySelector('a[data-mp-nav]') && dd.querySelector('a[data-masar-nav]')) { var b = document.createElement('a'); b.href = '#tools'; b.className = 'block rounded-lg px-3 py-2 text-sm hover:bg-[var(--sand)]'; b.setAttribute('data-mp-nav', ''); b.setAttribute('data-no-i18n', ''); dd.appendChild(b); }
    var dr = header.querySelector('#mnav nav');
    if (dr && !dr.querySelector('a[data-mp-nav]') && dr.querySelector('a[data-masar-nav]')) { var c = document.createElement('a'); c.href = '#tools'; c.className = 'rounded-xl px-3 py-3 text-[15px] font-semibold text-[var(--ink)] active:bg-white'; c.setAttribute('data-mp-nav', ''); c.setAttribute('data-no-i18n', ''); dr.appendChild(c); }
    document.querySelectorAll('a[data-mp-nav]').forEach(function (a) { var t = tt('أدوات الرحلة 🧮', 'Trip tools 🧮'); if (a.textContent !== t) a.textContent = t; });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : e.target.parentNode;
    if (t.closest('[data-mp-more]')) { openSheet(); return; }
    if (t.closest('[data-mp-share]')) { closeSheet(); shareCurrent(); return; }
    if (t.closest('[data-mp-install]')) { closeSheet(); install(); return; }
    if (t.closest('[data-mp-close]')) { closeSheet(); return; }
    if (t.closest('[data-mp-usefuel]')) { S.fuelCost = calcFuel().cost.toFixed(3); store('mp-tools', S); renderTools(true); var el = document.querySelector('[name="fuelCost"]'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (t.closest('[data-mp-reset]')) { S = Object.assign({}, DEF); store('mp-tools', S); renderTools(true); return; }
    if (t.closest('[data-mp-sharebud]')) {
      var txt = budgetText();
      if (navigator.share) navigator.share({ title: tt('ميزانية رحلتي', 'My trip budget'), text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast(tt('تم نسخ الميزانية', 'Budget copied')); });
      return;
    }
    if (t.closest('[data-masar-lang-btn]')) setTimeout(function () { renderTools(true); buildBar(); navLinks(); }, 90);
  });
  function onInput(e) {
    var el = e.target; if (!el.closest || !el.closest('[data-mp-form]')) return;
    S[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    if (el.name === 'fuel') S.price = '';
    store('mp-tools', S); renderTools(true);
  }
  document.addEventListener('submit', function (e) { if (e.target.hasAttribute && e.target.hasAttribute('data-mp-form')) e.preventDefault(); });
  document.addEventListener('input', onInput); document.addEventListener('change', function (e) { if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') onInput(e); });
  document.addEventListener('keydown', function (e) {
    var s = document.getElementById('mp-sheet'); if (!s) return;
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key === 'Tab') { var f = s.querySelectorAll('a,button'); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  addEventListener('hashchange', function () { toNewApp(); closeSheet(true); setTimeout(function () { renderTools(false); buildBar(); }, 0); });
  addEventListener('offline', function () { document.documentElement.classList.add('mp-offline'); toast(tt('أنت غير متصل — تعرض الصفحات المحفوظة فقط', 'You are offline — showing saved pages only')); });
  addEventListener('online', function () { document.documentElement.classList.remove('mp-offline'); toast(tt('عاد الاتصال', 'Back online')); });
  var obsT = 0;
  /* stage B: the new interface lives at the site root; classic.html keeps every other section */
  function toNewApp() {
    if (!/classic\.html$/.test(location.pathname)) return;
    if (location.hash === '#home') { location.replace('./#/home'); return; }
    var b = document.querySelector('header a[href="#home"]');
    if (b) { b.setAttribute('href', './#/home'); b.setAttribute('data-mp-home', ''); }
  }
  function tick() { toNewApp(); renderTools(false); buildBar(); navLinks(); }
  new MutationObserver(function () { if (!obsT) obsT = setTimeout(function () { obsT = 0; tick(); }, 120); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick); else tick();

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
