/* Shoot service worker: makes the game installable and lets it open offline.
   The page itself is fetched fresh whenever there's a connection (so updates show up
   straight away) and falls back to the saved copy offline. Fonts, icons, flags and the
   PeerJS library are served from the cache and refreshed in the background. */
const CACHE = 'shoot-v3';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];
const CACHE_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'flagcdn.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin && url.pathname.includes('/api/')) return;   // server functions: never cache

  // The game page: network first, saved copy when offline (other pages like admin.html aren't cached)
  if (req.mode === 'navigate') {
    const isGame = /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(
      fetch(req)
        .then(res => { if (isGame && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); } return res; })
        .catch(() => caches.match(isGame ? './index.html' : req))
    );
    return;
  }

  // Our own files and a few trusted CDNs: cached copy first, refreshed in the background
  if (url.origin === location.origin || CACHE_HOSTS.includes(url.hostname)) {
    e.respondWith(
      caches.open(CACHE).then(async c => {
        const hit = await c.match(req);
        const fresh = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || fresh;
      })
    );
  }
  // Everything else (matchmaking, leaderboard) always goes to the network.
});

// Push notifications (friend challenges), sent by api/notify.js
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Shoot', {
    body: d.body || '',
    icon: './icons/icon-192.png',
    badge: './icons/favicon-32.png',
    tag: d.tag || 'shoot',
    renotify: true,
    vibrate: [80, 40, 80],
    data: { url: new URL(d.url || './', self.registration.scope).href },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find(w => w.url.startsWith(self.registration.scope));
    if (open) { await open.focus(); return open.navigate(url); }   // reuse the open game
    return self.clients.openWindow(url);
  })());
});
