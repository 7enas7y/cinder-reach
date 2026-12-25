// Offline play. Code comes from the network first so updates arrive; art and libraries come from the cache first.
// GitHub Pages lets browsers reuse files for ten minutes, so code is always checked with the server (no-cache).
// Raise the number whenever anything in m/ changes.
const CACHE = 'cinder-reach-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('cinder-reach-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !/^https?:$/.test(u.protocol)) return;
  const fixed = u.pathname.includes('/m/') || u.origin !== location.origin;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(e.request); if (fixed && hit) return hit;
    try { const r = await (fixed ? fetch(e.request) : fetch(e.request.url, { cache: 'no-cache' })); if (r.ok) c.put(e.request, r.clone()); return r; } catch (err) { if (hit) return hit; throw err; }
  })());
});
