/* Generated for production by scripts/build-pwa.mjs. */
const VERSION = "__PWA_VERSION__";
const PREFIX = "jethu-pwa-";
const SHELL = `${PREFIX}${VERSION}-shell`;
const ASSETS = `${PREFIX}${VERSION}-assets`;
const IMAGES = `${PREFIX}${VERSION}-images`;
const OFFLINE = "/offline.html";
const PRECACHE = [OFFLINE, "/offline.js", "/offline.css", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  // A failed precache leaves the previous working version in place.
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const current = new Set([SHELL, ASSETS, IMAGES]);
    await Promise.all((await caches.keys()).filter(key => key.startsWith(PREFIX) && !current.has(key)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  // Activation is user initiated so an update never interrupts a checkout/form.
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

async function remember(cacheName, request, response, limit) {
  // Opaque third-party responses and failed/redirected responses are never stored.
  if (!response.ok || response.type === "opaque" || response.redirected) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map(key => cache.delete(key)));
  } catch {
    // Storage pressure/private browsing must not break a successful network load.
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("authorization") || request.headers.has("range")) return;
  if (request.mode === "navigate") {
    // HTML and API/RSC data stay network-only; avoid stale prices and private data.
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
    return;
  }
  const shellFile = PRECACHE.includes(url.pathname) && !url.search;
  const asset = url.pathname.startsWith("/_next/static/");
  const image = url.pathname === "/_next/image";
  if (!shellFile && !asset && !image) return;
  const cacheName = shellFile ? SHELL : image ? IMAGES : ASSETS;
  // Keep writes alive after the response is delivered, including on cache misses.
  let finish;
  event.waitUntil(new Promise(resolve => { finish = resolve; }));
  event.respondWith((async () => {
    let writing = Promise.resolve();
    try {
      let cached;
      try { cached = await (await caches.open(cacheName)).match(request); } catch { /* Network still works when cache storage is unavailable. */ }
      if (cached) return cached;
      const response = await fetch(request);
      writing = remember(cacheName, request, response.clone(), image ? 60 : 120);
      return response;
    } finally {
      // Stream the network response immediately while the cache write completes.
      writing.finally(finish);
    }
  })());
});
