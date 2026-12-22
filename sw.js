// Service Worker: hält die App-Dateien auf dem Handy, damit sie ohne Netz startet.
const CACHE = 'logbuch-v18';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
// GitHub Pages liefert bis zu zehn Minuten lang alte Kopien aus. Der Zusatz an der Adresse holt immer den neuesten Stand.
const fresh = url => { const u = new URL(url, self.registration.scope); u.searchParams.set('neu', Date.now()); return fetch(u.href, { cache: 'no-store' }); };
const store = async (url, r) => { const c = await caches.open(CACHE); await c.put(url, r); };

self.addEventListener('install', e => {
  e.waitUntil(Promise.all(FILES.map(async f => {
    const r = await fresh(f);
    if (!r.ok) throw new Error(f + ' ' + r.status);
    await store(new URL(f, self.registration.scope).href, r);
  })).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('logbuch-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst Netz versuchen (für Updates). Bei Funkloch oder nach fünf Sekunden Warten aus dem Speicher.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname;
  const net = fresh(key).then(async r => {
    if (!r.ok) throw new Error('Status ' + r.status);
    await store(key, r.clone()).catch(() => {});
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const saved = async () => {
      const c = await caches.open(CACHE);
      return (await c.match(key)) || (e.request.mode === 'navigate' ? await c.match(new URL('./index.html', self.registration.scope).href) : undefined);
    };
    const slow = new Promise(res => setTimeout(async () => { const s = await saved(); if (s) res(s); }, 5000));
    try { return await Promise.race([net, slow]); }
    catch (err) { return (await saved()) || Response.error(); }
  })());
});
