const CACHE_NAME = 'seprator-static-v1';
const STATIC_EXTENSION = /\.(?:js|css|svg|png|webp|woff2?)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('seprator-static-') && name !== CACHE_NAME).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /\/(?:api|auth|server)\//.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Offline</title><main style="font:16px system-ui;max-width:38rem;margin:12vh auto;padding:2rem;color:#e5e7eb;background:#111827;border-radius:1rem"><h1>You are offline</h1><p>Reconnect to your panel to load live server data. Seprator does not store private server data for offline use.</p></main>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    )));
    return;
  }

  if (!STATIC_EXTENSION.test(url.pathname) || !/(?:\/assets\/|\/brand\/)/.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && !response.headers.has('Set-Cookie')) await cache.put(request, response.clone());
    return response;
  })());
});
