/* Shoot service worker: makes the game installable and lets it open offline.
   The page itself is fetched fresh whenever there's a connection (so updates show up
   straight away) and falls back to the saved copy offline. Fonts, icons, flags and the
   PeerJS library are served from the cache and refreshed in the background. */
const CACHE = 'shoot-v2';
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

  // The game page: network first, saved copy when offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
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
