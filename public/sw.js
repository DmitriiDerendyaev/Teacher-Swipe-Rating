/* Teacher Swipe Rating - Service Worker
   Caches only the app shell (HTML/JS/CSS/fonts/icons).
   Does NOT cache API responses or teacher images.
*/

const SHELL_CACHE = "tsr-shell-v1";
const SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(SHELL_URLS);
      self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

function shouldBypassCache(request) {
  if (request.method !== "GET") return true;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return true; // no cross-origin caching

  // Never cache API
  if (url.pathname.startsWith("/api/")) return true;

  // Never cache images (teacher photos, etc.)
  if (request.destination === "image") return true;

  return false;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (shouldBypassCache(request)) return;

  // Navigation: network-first with offline fallback to cached shell
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(SHELL_CACHE);
          cache.put("/", fresh.clone());
          return fresh;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match("/")) || (await cache.match("/index.html"));
        }
      })()
    );
    return;
  }

  // Static assets: cache-first
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;

      const fresh = await fetch(request);
      if (fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    })()
  );
});


