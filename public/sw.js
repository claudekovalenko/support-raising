// Service worker for the partner community app.
// Caches only the public page shells, styles, scripts and icons so the app opens fast and
// shows a friendly page offline. Partner data (/api/*) and sign-in (/auth/*) are NEVER
// cached: they always go to the network, so nothing private is stored on the device.
const CACHE = "ikm-shell-v2";
const SHELL = [
  "/community",
  "/offline", // Cloudflare Pages serves offline.html at /offline (no redirect to cache)
  "/app.css",
  "/app.js",
  "/community.js",
  "/icon.svg",
  "/icon-192.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return; // never cached

  if (req.mode === "navigate") {
    // Pages: always try the network first so updates show at once; fall back offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          // Never cache a redirect: browsers refuse to show a cached redirect as a page.
          if (res.ok && res.type === "basic" && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(url.pathname)) || (await caches.match("/offline"))),
    );
    return;
  }

  // Styles, scripts and icons: serve from cache, refresh in the background.
  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic" && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    }),
  );
});
