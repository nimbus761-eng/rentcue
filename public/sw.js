const CACHE_NAME = "rentcue-shell-v1";
const OFFLINE_URL = "/offline";
const PRECACHE_ASSETS = [
  OFFLINE_URL,
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo.png" ||
    /\.(?:woff2?|ttf|otf|png|svg|ico|css|js)$/i.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Strictly bypass all non-GET requests (Server Actions, forms, sign-out, payments)
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Strictly bypass cross-origin & Supabase API/Auth/Storage requests
  if (url.origin !== self.location.origin || url.hostname.endsWith(".supabase.co")) {
    return;
  }

  // Strictly bypass API routes
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // Navigation requests: always network-first, fall back to /offline when offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedOffline = await caches.match(OFFLINE_URL);
        return (
          cachedOffline ||
          new Response("You are currently offline.", {
            status: 503,
            headers: { "Content-Type": "text/plain" },
          })
        );
      })
    );
    return;
  }

  // Never cache dynamic data responses for authenticated workspaces
  if (
    url.pathname.startsWith("/portal") ||
    url.pathname.startsWith("/owner") ||
    url.pathname.startsWith("/admin")
  ) {
    return;
  }

  // Static assets: cache-first / stale-while-revalidate
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === "basic") {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkPromise;
      })
    );
  }
});
