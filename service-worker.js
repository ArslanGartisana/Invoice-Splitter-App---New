/* Offline shell for this edition and installation scope. */
const prefix = 'invoice-splitter-pdf:' + self.registration.scope + ':';
const cacheName = prefix + 'v1';
const assets = [
  './', './index.html', './app.js', './styles.css', './manifest.webmanifest',
  './icon-192.svg', './icon-512.svg', './icon-maskable-512.svg',
  './pdf-export.js', './pdf-template.js', './assets/template.js', './assets/Syne.ttf',
  './assets/david.js', './assets/arimo.js', './assets/dejavu.js',
  './vendor/jspdf.min.js', './vendor/pdf-lib.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(request);
    if (hit) return hit;
    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode === 'navigate') {
        const shell = await cache.match(new URL('index.html', self.registration.scope).href);
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
