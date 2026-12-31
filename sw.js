/**
 * ARI-GASTOS - SERVICE WORKER
 * Progressive Web App Offline & Asset Caching Engine
 */

const CACHE_NAME = 'ari-control-v4.0.1-mesa';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './prestamos.html',
  './gastos.html',
  './conversor.html',
  './manifest.json',
  './css/main.css',
  './css/components.css',
  './css/mesa-theme.css',
  './js/utils.js',
  './js/storage.js',
  './js/expenses.js',
  './js/loans.js',
  './js/converter.js',
  './js/reports.js',
  './js/app.js',
  './js/splash.js',
  './js/pwa.js',
  './js/ota.js',
  './js/notifications.js',
  './icons/logo-a-mark.png',
  './icons/logo-a-mark.svg',
  './icons/bcp-logo.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './icons/favicon.svg',
  './icons/icon.ico',
  'https://cdn.jsdelivr.net/npm/chart.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@300;400;500;600;700&display=swap'
];

// 1. Install Event: Pre-cache core shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Use addAll with individual error resilience
      return Promise.allSettled(
        PRECACHE_ASSETS.map((url) =>
          cache.add(new Request(url, { mode: url.startsWith('http') && !url.includes(self.location.hostname) ? 'cors' : 'same-origin' }))
            .catch((err) => console.warn('[PWA-SW] Cache skip for:', url, err))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// 2. Activate Event: Clean up outdated asset caches (NEVER delete user data vault cache!)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME && cacheName !== 'ari-user-data-vault-v1') {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Fetch Event: Stale-While-Revalidate for local assets, Network-First for APIs
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Ignore non-GET requests
  if (request.method !== 'GET') return;

  // Ignore browser extensions or devtools schemes
  if (!url.protocol.startsWith('http')) return;

  // Strategy A0: Cloudflare D1 Sync API & OTA Manifest -> Pure Network Only (never cache stale responses)
  if (url.pathname.includes('/api/sync') || url.pathname.includes('ota-manifest.json')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).catch(() => new Response(JSON.stringify({ success: false, offline: true }), {
        headers: { 'Content-Type': 'application/json' }
      }))
    );
    return;
  }

  // Strategy A: Live exchange rate APIs (Banco de Crédito BCP & Global Rates) -> Network first, fallback to cache
  if (url.hostname.includes('er-api') || url.hostname.includes('exchangerate') || url.hostname.includes('currency-api') || url.pathname.includes('/api/bcp-rates')) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Strategy B1: HTML Navigations -> Network-First (never serve redirected cached responses, preventing Chrome ERR_FAILED on /index.html -> /)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match('./index.html').then((cached) => {
            if (cached && !cached.redirected) return cached;
            return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
          });
        })
    );
    return;
  }

  // Strategy B2: Static Assets (CSS, JS, SVG, PNG, Fonts) -> Stale-While-Revalidate (instant 0ms from cache + background refresh)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const validCached = (cachedResponse && !cachedResponse.redirected) ? cachedResponse : null;
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => validCached || new Response('', { status: 504 }));

      return validCached || networkFetch;
    })
  );
});

// 5. OTA Skip Waiting message handler
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// 4. Push & Mobile/Desktop Notification Handlers
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Ari-Control',
    body: 'Tienes cobros o pagos programados para hoy.',
    url: './index.html?tab=loans'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (e) {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [200, 100, 200],
      data: { url: payload.url }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && typeof event.notification.data.url === 'string') ? event.notification.data.url : './index.html?tab=loans';
  const targetUrl = rawUrl.startsWith('./') || rawUrl.startsWith('/') ? rawUrl : './index.html?tab=loans';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
