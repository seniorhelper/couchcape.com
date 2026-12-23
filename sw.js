// CouchCape service worker: offline-friendly app shell.
// Network-first for pages and JS modules (so a new release is never mixed with old modules),
// cache-first for static assets. Only complete, same-origin 200 responses are cached.
const VERSION = 'couchcape-v1.0';
const PRECACHE = ['/', '/index.html', '/site/site.css', '/site/nav.js', '/src/ui.css', '/src/main.js', '/src/pass-lock.js', '/manifest.webmanifest', '/assets/favicon.svg', '/assets/logo.svg', '/privacy/', '/hand-signs/', '/404.html'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(async c => {
    const failed = [];
    await Promise.all(PRECACHE.map(u => c.add(u).catch(err => { failed.push(u); })));
    if (failed.length) console.warn('CouchCape SW: could not precache', failed.join(', '));
  }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function store(cache, req, res) {
  if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
}
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.headers.has('range')) return;
  const networkFirst = req.mode === 'navigate' || /\.(js|html|css|json|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  const key = new Request(url.origin + url.pathname); // ignore ?qa / ?fps variants
  e.respondWith(caches.open(VERSION).then(async cache => {
    if (networkFirst) {
      try { const res = await fetch(req); store(cache, key, res); return res; }
      catch (err) { const hit = await cache.match(key); if (hit) return hit; if (req.mode === 'navigate') { const nf = await cache.match('/404.html'); if (nf) return nf; } throw err; }
    }
    const hit = await cache.match(key); if (hit) return hit;
    const res = await fetch(req); store(cache, key, res); return res;
  }));
});
