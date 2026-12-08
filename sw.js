/* Masar Oman — service worker.
   Pages: network first, cached copy when offline. Scripts, styles and data: network first. Images: served from cache, refreshed in the background.
   Map libraries + fonts (versioned URLs): cache first. Map tiles, weather, routing and Overpass are never cached
   (live data and the tile providers' terms). Bump VERSION on each deploy to drop old caches. */
var VERSION = 'masar-v2.0.0';
var CORE = VERSION + '-core', RUN = VERSION + '-run', LIB = VERSION + '-lib';
var PRECACHE = ['./', 'index.html', 'classic.html', 'legal.html', 'manifest.webmanifest', 'app/app.css', 'app/motion.js', 'app/app.js', 'data/places.json', 'data/ev.json',
  'assets/tokens.css', 'assets/masar-plus.css', 'assets/masar-plus.js', 'public/images/hero/jebel-shams-1280.webp',
  'public/icons/icon-192.png', 'public/icons/icon-512.png', 'public/images/bg/topo-light.svg', 'public/images/bg/topo-dark.svg'];
var LIB_HOSTS = ['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
var MAX_RUN = 180;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CORE).then(function (c) { return c.addAll(PRECACHE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf(VERSION) !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function trim(name) {
  caches.open(name).then(function (c) { c.keys().then(function (ks) { if (ks.length > MAX_RUN) ks.slice(0, ks.length - MAX_RUN).forEach(function (k) { c.delete(k); }); }); });
}
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET') return;
  var u = new URL(r.url);
  if (r.mode === 'navigate' && u.origin === location.origin) {
    e.respondWith(fetch(r).then(function (res) {
      if (res.ok) { var cp = res.clone(); caches.open(CORE).then(function (c) { c.put(u.pathname.endsWith('/') ? 'index.html' : r, cp); }); }
      return res;
    }).catch(function () {
      return caches.match(r, { ignoreSearch: true }).then(function (m) { return m || caches.match('index.html'); });
    }));
    return;
  }
  if (u.origin === location.origin) {
    if (u.pathname.indexOf('/__') !== -1) return;
    if (/\.(js|css|json|webmanifest|html)$/.test(u.pathname)) {
      /* code & data: always fresh when online, cached copy offline */
      e.respondWith(fetch(r).then(function (res) {
        if (res.ok) { var cp = res.clone(); caches.open(CORE).then(function (c) { c.put(r, cp); }); }
        return res;
      }).catch(function () { return caches.match(r, { ignoreSearch: true }); }));
      return;
    }
    e.respondWith(caches.match(r).then(function (m) {
      var net = fetch(r).then(function (res) {
        if (res.ok && res.type === 'basic') { var cp = res.clone(); caches.open(RUN).then(function (c) { c.put(r, cp); trim(RUN); }); }
        return res;
      }).catch(function () { return m; });
      return m || net;
    }));
    return;
  }
  if (LIB_HOSTS.indexOf(u.hostname) !== -1) {
    e.respondWith(caches.match(r).then(function (m) {
      return m || fetch(r).then(function (res) { if (res.ok || res.type === 'opaque') { var cp = res.clone(); caches.open(LIB).then(function (c) { c.put(r, cp); }); } return res; });
    }));
  }
});
