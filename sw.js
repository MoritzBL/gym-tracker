// Offline-Speicher für den Gym Tracker
const CACHE = 'gym-7f050d8c';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Seite: erst Netz (für Updates, max. 3 s), sonst aus dem Speicher. Rest: aus dem Speicher.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        // no-store: immer die neueste Version von GitHub holen, nicht die zwischengespeicherte
        const net = await Promise.race([fetch(req.url, { cache: 'no-store' }), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 5000))]);
        const c = await caches.open(CACHE); c.put('./index.html', net.clone());
        return net;
      } catch (_) {
        return (await caches.match('./index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});

// Tipp auf die Mitteilung: App öffnen bzw. nach vorne holen (das Training öffnet sich von selbst)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { c.postMessage({ type: 'open-workout' }); return c.focus(); } }
    return self.clients.openWindow('./');
  })());
});

// Test aus der App: Mitteilungen vom Hintergrund-Teil aus löschen
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'diag-clear') return;
  e.waitUntil((async () => {
    let before = 'Fehler', after = 'Fehler';
    try {
      const ns = await self.registration.getNotifications();
      before = ns.length; ns.forEach(n => n.close());
      await new Promise(r => setTimeout(r, 1000));
      after = (await self.registration.getNotifications()).length;
    } catch (err) {}
    if (e.source) e.source.postMessage({ type: 'diag-result', before, after });
  })());
});
