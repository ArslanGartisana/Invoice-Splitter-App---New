/**
 * Invoice Splitter Pro — service-worker.js
 *
 * Strategy: Cache-first for app shell assets.
 * On install: pre-cache all shell files.
 * On fetch: serve from cache first; fall back to network.
 * On activate: remove stale caches from previous versions.
 *
 * Bump CACHE_VERSION whenever you deploy new assets.
 */

const CACHE_VERSION  = 'v1';
const CACHE_NAME     = `invoice-splitter-${CACHE_VERSION}`;

/** Core app shell — everything needed to run offline */
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './icons/icon-maskable-512.svg'
];

/** Google Fonts cache (separate, stale-while-revalidate) */
const FONT_CACHE = `invoice-splitter-fonts-${CACHE_VERSION}`;

/* ---------- Install: pre-cache the app shell ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()) // Activate immediately
  );
});

/* ---------- Activate: clean up old caches ---------- */
self.addEventListener('activate', (event) => {
  const keepCaches = new Set([CACHE_NAME, FONT_CACHE]);

  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !keepCaches.has(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim()) // Take control immediately
  );
});

/* ---------- Fetch: serve from cache, fall back to network ---------- */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests and chrome-extension requests
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // Google Fonts: stale-while-revalidate
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE));
    return;
  }

  // App shell and all same-origin assets: cache-first
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Everything else: network only (no cross-origin caching)
});

/* ---------- Cache strategy helpers ---------- */

/**
 * Cache-first: try cache, fall back to network and update cache.
 */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Offline and not in cache — return a fallback
    const fallback = await caches.match('./index.html');
    return fallback || new Response('Offline', { status: 503 });
  }
}

/**
 * Stale-while-revalidate: serve from cache immediately, update in background.
 */
async function staleWhileRevalidate(request, cacheName) {
  const cache  = await caches.open(cacheName);
  const cached = await cache.match(request);

  // Kick off a network fetch (don't await it)
  const networkFetch = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || await networkFetch;
}
