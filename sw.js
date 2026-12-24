const F = [
  "index.html",
  "style.css",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open("mg30-v7")
      .then((c) => c.addAll(F))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) =>
        Promise.all(
          k
            .filter((n) => n.startsWith("mg30-") && n != "mg30-v7")
            .map((n) => caches.delete(n)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) =>
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true })),
  ),
);