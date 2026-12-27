// Network first (so updates arrive), falling back to the saved copy after 2.5 s or when offline.
const CACHE = 'flip7-v1';
const SHELL = ['', 'style.css', 'app.js', 'rules.js', 'store.js', 'lilita.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-180.png'].map(p => new URL(p, self.registration.scope).href);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('flip7-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? self.registration.scope : u.origin + u.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(key);
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => saved), new Promise(r => setTimeout(r, 2500, saved))]);
  })());
});
