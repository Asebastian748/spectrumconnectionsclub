const CACHE = "scc-staging-v16";
const PRECACHE = [
  "/",
  "/index.html",
  "/how-it-works.html",
  "/safety.html",
  "/about.html",
  "/faq.html",
  "/apply.html",
  "/privacy.html",
  "/terms.html",
  "/404.html",
  "/not-found.html",
  "/offline.html",
  "/styles.css",
  "/fonts/plus-jakarta-sans.woff2",
  "/fonts/barlow-condensed-800.woff2",
  "/fonts/barlow-condensed-800-italic.woff2",
  "/club.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/club-mark-light.svg",
  "/img/joy-hero.jpg",
  "/img/joy-hero-mobile.jpg",
  "/img/joy-how.jpg",
  "/img/joy-planner-coffee.jpg",
  "/img/joy-planner-coastal.jpg",
  "/img/joy-planner-bookstore.jpg",
  "/img/lauren-sebastian.webp",
  "/img/tracy-turner.webp"
];

const CLEAN_PATHS = {
  "/how-it-works": "/how-it-works.html",
  "/safety": "/safety.html",
  "/about": "/about.html",
  "/faq": "/faq.html",
  "/apply": "/apply.html",
  "/privacy": "/privacy.html",
  "/terms": "/terms.html"
};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    const cleanTarget = CLEAN_PATHS[url.pathname.replace(/\/$/, "")];
    if (cleanTarget) {
      event.respondWith(Response.redirect(cleanTarget + url.search, 302));
      return;
    }
    event.respondWith(
      fetch(req).then((resp) => {
        if (resp.status === 404) {
          return caches.match("/not-found.html").then((nf) =>
            nf ? nf.text().then((html) => new Response(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } })) : resp
          );
        }
        return resp;
      }).catch(() =>
        caches.match(url.pathname === "/" ? "/index.html" : url.pathname).then((r) => r || caches.match("/offline.html"))
      )
    );
    return;
  }

  // Prefer current files online; use stored copies only when the network fails.
  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then(async function (resp) {
      var type = resp.headers.get('content-type') || '';
      var isImage = url.pathname.indexOf('/img/') === 0;
      var cache = await caches.open(CACHE);
      if (resp.ok && (!isImage || type.indexOf('image/') === 0)) {
        try { await cache.put(req, resp.clone()); } catch (_) {}
        return resp;
      }
      if (isImage) return (await cache.match(req)) || resp;
      return resp;
    }).catch(async function () {
      var cache = await caches.open(CACHE);
      return (await cache.match(req)) || Response.error();
    })
  );
});
