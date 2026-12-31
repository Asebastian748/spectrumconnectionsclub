/* Spectrum Connections Club - Offline-ready Service Worker (staging) */
const CACHE_NAME = "scc-staging-v5";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/how-it-works.html",
  "/safety.html",
  "/about.html",
  "/faq.html",
  "/apply.html",
  "/privacy.html",
  "/offline.html",
  "/styles.css",
  "/club.js",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/fonts/zodiak-400.woff2",
  "/fonts/zodiak-400-italic.woff2",
  "/fonts/zodiak-700.woff2",
  "/fonts/switzer-400.woff2",
  "/fonts/switzer-500.woff2",
  "/fonts/switzer-600.woff2",
  "/fonts/switzer-700.woff2",
  "/img/club-hero-adults.webp",
  "/img/coastal-bluffs-light.webp",
  "/img/partners-coastal-table.webp",
  "/img/studio-conversation-room.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match("/offline.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
