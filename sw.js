const F = [
  "index.html",
  "app.js",
  "style.css",
  "manifest.json",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open("mg30-v20")
      .then(async (c) => {
        await c.addAll(F);
        // Your samples, saved for offline use. A missing one is skipped.
        await Promise.allSettled(
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((i) => [
            c.add(`sample${i}.mp3`),
            c.add(`sample${i}.wav`),
          ]),
        );
      })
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
            .filter((n) => n.startsWith("mg30-") && n != "mg30-v20")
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